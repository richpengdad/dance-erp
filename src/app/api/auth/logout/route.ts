import { NextResponse } from 'next/server';

export async function POST() {
  const res = NextResponse.json({ success: true, data: null, message: '已登出' });
  res.cookies.delete('erp_user_id');
  return res;
}
