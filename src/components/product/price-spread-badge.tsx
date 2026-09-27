'use client';

import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface PriceSpreadBadgeProps {
  spreadPct: number | null;
}

export function PriceSpreadBadge({ spreadPct }: PriceSpreadBadgeProps) {
  if (spreadPct === null || spreadPct <= 20) return null;

  const isHigh = spreadPct > 50;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${
        isHigh ? 'bg-red-50 text-red-600' : 'bg-yellow-50 text-yellow-600'
      }`}
      title={`最高价比最低价高 ${spreadPct.toFixed(1)}%，存在跨渠道价差`}
    >
      <TrendingUp className="h-3 w-3" />
      价差 {spreadPct.toFixed(0)}%
    </span>
  );
}

interface TrendArrowProps {
  trend: 'up' | 'down' | 'flat';
  size?: 'sm' | 'md';
}

export function TrendArrow({ trend, size = 'sm' }: TrendArrowProps) {
  const cls = size === 'sm' ? 'h-3 w-3' : 'h-4 w-4';
  if (trend === 'up') return <TrendingUp className={`${cls} text-red-500`} />;
  if (trend === 'down') return <TrendingDown className={`${cls} text-green-500`} />;
  return <Minus className={`${cls} text-gray-400`} />;
}
