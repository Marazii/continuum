'use client';

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ResponsiveLayout } from '@/components/ResponsiveLayout';
import { usePathname } from 'next/navigation';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Continuum',
  description: 'AI Context Management Platform',
};

function getPageMeta(pathname: string): {
  title: string;
  showBack: boolean;
  backHref?: string;
} {
  if (!pathname) return { title: 'Continuum', showBack: false };

  if (pathname === '/dashboard' || pathname === '/') {
    return { title: 'ContextGuard', showBack: false };
  }
  if (pathname.startsWith('/migration')) {
    return { title: 'Migration', showBack: true, backHref: '/dashboard' };
  }
  if (pathname.startsWith('/personas')) {
    return { title: 'PersonaVault', showBack: true, backHref: '/dashboard' };
  }
  if (pathname.startsWith('/enterprise')) {
    return { title: 'Enterprise Shield', showBack: true, backHref: '/dashboard' };
  }
  if (pathname.startsWith('/privacy')) {
    return { title: 'Privacy Score', showBack: true, backHref: '/dashboard' };
  }
  if (pathname.startsWith('/referral')) {
    return { title: 'Referral & Upgrade', showBack: true, backHref: '/dashboard' };
  }
  if (pathname.startsWith('/settings')) {
    return { title: 'Settings', showBack: true, backHref: '/dashboard' };
  }
  if (
    pathname.startsWith('/sign-in') ||
    pathname.startsWith('/sign-up') ||
    pathname.startsWith('/onboarding') ||
    pathname === '/'
  ) {
    return { title: 'Continuum', showBack: false };
  }

  return { title: 'Continuum', showBack: false };
}

// Auth paths that should not show mobile nav chrome
const AUTH_PATHS = ['/sign-in', '/sign-up', '/onboarding', '/forgot-password', '/reset-password'];

function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.some((p) => pathname.startsWith(p));
}

// Inner client component that uses usePathname
function RootLayoutInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { title, showBack, backHref } = getPageMeta(pathname);
  const isAuth = isAuthPath(pathname);

  if (isAuth) {
    return <>{children}</>;
  }

  return (
    <ResponsiveLayout
      pageTitle={title}
      showBack={showBack}
      backHref={backHref}
    >
      {children}
    </ResponsiveLayout>
  );
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="theme-color" content="#6366f1" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Continuum" />
      </head>
      <body
        className={`${inter.className} h-full bg-gray-950 text-white antialiased`}
        style={{ touchAction: 'manipulation' }}
      >
        <RootLayoutInner>{children}</RootLayoutInner>
      </body>
    </html>
  );
}