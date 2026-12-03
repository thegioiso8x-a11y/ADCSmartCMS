import { NextResponse, type NextRequest } from 'next/server';

/**
 * SEO redirect middleware
 * -----------------------
 * Tra bảng cms_seo_redirects qua Backend cho các route public,
 * trả 301/302 tương ứng và tăng hits_count server-side. Không áp dụng cho Admin/API/asset.
 */

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5088').replace(/\/+$/, '');
const SITE_ID = process.env.NEXT_PUBLIC_SITE_ID || '2FD0078F-0043-4083-B34F-4BDF7BF6A604';
const RESOLVE_TIMEOUT_MS = 400;

interface RedirectMatch {
  newPath?: string;
  statusCode?: number;
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return NextResponse.next();

  const pathname = request.nextUrl.pathname;
  if (
    pathname.startsWith('/_next/') ||
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    /\.[a-z0-9]+$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  try {
    const url =
      `${API_BASE}/api/seo/redirects/resolve` +
      `?siteId=${encodeURIComponent(SITE_ID)}&path=${encodeURIComponent(pathname)}`;

    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
    });
    if (!res.ok) return NextResponse.next();

    const match = (await res.json()) as RedirectMatch;
    const newPath = match.newPath?.trim();
    if (!newPath) return NextResponse.next();

    const target = /^https?:\/\//i.test(newPath)
      ? new URL(newPath)
      : new URL(newPath.startsWith('/') ? newPath : `/${newPath}`, request.url);

    // Tránh vòng lặp redirect khi đích trùng path hiện tại.
    if (target.pathname === pathname) return NextResponse.next();

    return NextResponse.redirect(target, match.statusCode === 302 ? 302 : 301);
  } catch {
    // Backend không phản hồi: bỏ qua redirect, không chặn trang public.
    return NextResponse.next();
  }
}

export const config = {
  // Bỏ qua Next internals, API, Admin dashboard, login và file tĩnh.
  matcher: ['/((?!_next|api(?:/|$)|dashboard(?:/|$)|login(?:/|$)|.*\\.[^/]+$).*)'],
};
