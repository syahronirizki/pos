import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export default withAuth(
  function middleware(req) {
    const { nextUrl } = req;
    const token = req.nextauth.token;
    const isLoggedIn = !!token;
    const isPublicRoute = nextUrl.pathname.startsWith('/login') || nextUrl.pathname.startsWith('/api/auth');
    const isPosRoute = nextUrl.pathname.startsWith('/pos');

    // "/" has no page of its own — send signed-in users straight to the dashboard.
    if (nextUrl.pathname === '/' && isLoggedIn) {
      return NextResponse.redirect(new URL('/dashboard', nextUrl.origin));
    }

    // Allow public routes
    if (isPublicRoute) {
      return NextResponse.next();
    }

    // API routes: ensure tenant context
    if (nextUrl.pathname.startsWith('/api/') && !nextUrl.pathname.startsWith('/api/auth')) {
      if (!token?.tenantId) {
        return NextResponse.json({ error: 'TENANT_REQUIRED' }, { status: 400 });
      }
      
      const response = NextResponse.next();
      response.headers.set('x-tenant-id', token.tenantId as string);
      return response;
    }

    // POS routes: only cashiers and above with branch assignment
    if (isPosRoute) {
      const role = token?.role;
      const branchId = token?.branchId;
      
      if (!['CASHIER', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role ?? '')) {
        return NextResponse.redirect(new URL('/unauthorized', nextUrl.origin));
      }
      
      if (!branchId && !['OWNER', 'SUPER_ADMIN'].includes(role ?? '')) {
        return NextResponse.redirect(new URL('/select-branch', nextUrl.origin));
      }
    }

    return NextResponse.next();
  },
  {
    pages: {
      signIn: '/login',
    },
    callbacks: {
      authorized: ({ token, req }) => {
        const { nextUrl } = req;
        const isPublicRoute = nextUrl.pathname.startsWith('/login') || nextUrl.pathname.startsWith('/api/auth');
        
        if (isPublicRoute) return true;
        return !!token;
      },
    },
  }
);

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
};
