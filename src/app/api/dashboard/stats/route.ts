import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ok, fail } from '@/lib/api';

export async function GET() {
  try {
    const client = getSupabaseClient();

    const [companies, brands, stores, products] = await Promise.all([
      client.from('companies').select('*', { count: 'exact', head: true }),
      client.from('brands').select('*', { count: 'exact', head: true }),
      client.from('stores').select('*', { count: 'exact', head: true }),
      client.from('products').select('*', { count: 'exact', head: true }),
    ]);

    if (companies.error) throw new Error(companies.error.message);
    if (brands.error) throw new Error(brands.error.message);
    if (stores.error) throw new Error(stores.error.message);
    if (products.error) throw new Error(products.error.message);

    return ok({
      companies: companies.count || 0,
      brands: brands.count || 0,
      stores: stores.count || 0,
      products: products.count || 0,
    });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}
