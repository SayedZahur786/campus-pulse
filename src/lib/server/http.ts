// FROZEN (lead). Response helpers for route handlers.
import 'server-only';
import { NextResponse } from 'next/server';
import { AppError, statusFor } from '@/lib/contracts/api';
import type { ErrorCode } from '@/lib/contracts/types';

export function ok<T extends object>(body: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(body, { ...init, headers: { 'cache-control': 'no-store', ...init?.headers } });
}

export function fail(code: ErrorCode, message: string = code, status: number = statusFor(code)): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status, headers: { 'cache-control': 'no-store' } });
}

/** Wrap a route handler body: AppError → typed JSON error, anything else → logged 500. */
export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AppError) return fail(e.code, e.message, e.status);
    console.error('[api] unhandled', e);
    return fail('INTERNAL', 'Something went wrong');
  }
}
