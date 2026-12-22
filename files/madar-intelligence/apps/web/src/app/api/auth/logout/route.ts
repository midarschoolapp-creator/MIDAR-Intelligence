import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@madar/core';

export async function POST(request: Request): Promise<NextResponse> {
  const response = NextResponse.redirect(new URL('/login', request.url), 303);
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return response;
}
