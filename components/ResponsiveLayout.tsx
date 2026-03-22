import React from 'react';
import { MobileTopBar } from './MobileTopBar';
import { MobileNav } from './MobileNav';
import { usePathname } from 'next/navigation';

interface ResponsiveLayoutProps {
  children: React.ReactNode;
  pageTitle: string;
  showBack?: boolean;
  backHref?: string;
  topBarActions?: React.ReactNode;
}

export function ResponsiveLayout({
  children,
  pageTitle,
  showBack,
  backHref,
  topBarActions,
}: ResponsiveLayoutProps): JSX.Element {
  const pathname = usePathname();

  return (
    <>
      <MobileTopBar
        title={pageTitle}
        showBack={showBack}
        backHref={backHref}
        actions={topBarActions}
      />
      <div className="mobile-page-body md:pt-0 md:pb-0">
        {children}
      </div>
      <MobileNav currentPath={pathname ?? '/'} />
    </>
  );
}