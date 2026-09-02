import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';
import type { PricingRuleConfig } from '@/lib/types';

// Simulate pricing for products based on a pricing rule
export async function POST(request: Request) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const ruleId: string = body.pricing_rule_id;
    const productIds: string[] = body.product_ids || [];
    const storeId: string | null = body.store_id || null;

    if (!ruleId || !productIds.length) return fail('定价规则和产品为必填项');

    // Get rule
    const { data: rule, error: ruleError } = await client.from('pricing_rules').select('*').eq('id', ruleId).maybeSingle();
    if (ruleError) throw new Error(ruleError.message);
    if (!rule) return fail('定价规则不存在', 404);

    const config = rule.config as PricingRuleConfig;
    const targetCurrency: string = rule.target_currency;

    // Get products
    const { data: products, error: prodError } = await client.from('products').select('*').in('id', productIds);
    if (prodError) throw new Error(prodError.message);
    if (!products?.length) return fail('产品不存在');

    // Get latest exchange rate
    let exchangeRate = 1;
    if (products[0].cost_currency !== targetCurrency) {
      const { data: rate } = await client.from('exchange_rates')
        .select('rate')
        .eq('from_currency', products[0].cost_currency)
        .eq('to_currency', targetCurrency)
        .order('effective_date', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (rate) exchangeRate = parseFloat(rate.rate);
    }

    // Calculate prices for each product
    const simulations = products.map((product) => {
      const costPrice = parseFloat(product.cost_price || '0');
      let calculatedPrice = 0;
      const breakdown: Record<string, unknown> = {
        cost_price: costPrice,
        cost_currency: product.cost_currency,
        exchange_rate: exchangeRate,
        target_currency: targetCurrency,
      };

      const convertedCost = costPrice * exchangeRate;
      breakdown.converted_cost = convertedCost;

      switch (rule.rule_type) {
        case 'cost_plus': {
          const markup = config.markup_percent || 30;
          calculatedPrice = convertedCost * (1 + markup / 100);
          breakdown.markup_percent = markup;
          breakdown.markup_amount = convertedCost * (markup / 100);
          break;
        }
        case 'fixed_margin': {
          const margin = config.fixed_margin || 10;
          calculatedPrice = convertedCost + margin;
          breakdown.fixed_margin = margin;
          break;
        }
        case 'tiered': {
          const tiers = config.tiers || [];
          const tier = tiers.find((t) => convertedCost >= t.min_qty) || tiers[tiers.length - 1];
          const rate = tier?.rate || 1.3;
          calculatedPrice = convertedCost * rate;
          breakdown.tier_rate = rate;
          break;
        }
        case 'competitor': {
          // Simple competitor-based: cost * 1.5 + shipping
          calculatedPrice = convertedCost * 1.5 + (config.shipping_cost || 0);
          breakdown.base_multiplier = 1.5;
          break;
        }
        default:
          calculatedPrice = convertedCost * 1.3;
      }

      // Add shipping cost
      if (config.shipping_cost) {
        calculatedPrice += config.shipping_cost;
        breakdown.shipping_cost = config.shipping_cost;
      }

      // Apply platform fee
      if (config.platform_fee_percent) {
        const fee = calculatedPrice * (config.platform_fee_percent / 100);
        calculatedPrice += fee;
        breakdown.platform_fee = fee;
      }

      // Rounding
      if (config.rounding) {
        calculatedPrice = Math.ceil(calculatedPrice / config.rounding) * config.rounding;
        breakdown.rounding = config.rounding;
      }

      breakdown.final_price = calculatedPrice;

      return {
        pricing_rule_id: ruleId,
        product_id: product.id,
        store_id: storeId,
        cost_price: costPrice.toString(),
        cost_currency: product.cost_currency,
        calculated_price: calculatedPrice.toFixed(2),
        target_currency: targetCurrency,
        exchange_rate: exchangeRate.toString(),
        breakdown,
        is_applied: false,
      };
    });

    // Save simulations
    const { data: saved, error: saveError } = await client.from('price_simulations').insert(simulations).select('id, product_id, calculated_price, target_currency, breakdown');
    if (saveError) throw new Error(saveError.message);

    return ok({ simulations: saved, count: saved?.length || 0 }, `模拟完成，共 ${saved?.length || 0} 个产品`);
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
