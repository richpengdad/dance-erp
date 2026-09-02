import { NextResponse } from 'next/server';
import type { ApiResponse, PaginatedData } from './types';

// Success response helpers
export function ok<T>(data: T, message?: string): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ success: true, data, message });
}

export function paginate<T>(items: T[], total: number, page: number, pageSize: number): NextResponse<ApiResponse<PaginatedData<T>>> {
  return NextResponse.json({ success: true, data: { items, total, page, pageSize } });
}

export function fail(error: string, status = 400): NextResponse<ApiResponse<never>> {
  return NextResponse.json({ success: false, error }, { status });
}

// Parse query params
export function getQueryParams(request: Request) {
  const url = new URL(request.url);
  const search = url.searchParams;
  return {
    page: parseInt(search.get('page') || '1', 10),
    pageSize: Math.min(parseInt(search.get('pageSize') || '20', 10), 200),
    search: search.get('search') || '',
    companyId: search.get('companyId') || '',
    brandId: search.get('brandId') || '',
    platformId: search.get('platformId') || '',
    status: search.get('status') || '',
    type: search.get('type') || '',
    ruleType: search.get('ruleType') || '',
    fromCurrency: search.get('fromCurrency') || '',
    toCurrency: search.get('toCurrency') || '',
    sortBy: search.get('sortBy') || 'created_at',
    sortOrder: (search.get('sortOrder') || 'desc') as 'asc' | 'desc',
  };
}

// Parse JSON body safely
export async function parseBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('Invalid JSON body');
  }
}

// UUID validation
export function isUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) || value.startsWith('c-') || value.startsWith('b-') || value.startsWith('r-') || value.startsWith('u-') || value.startsWith('m-');
}
