'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';

interface MobileTopBarProps {
  title: string;
  showBack?: boolean;
  backHref?: string;
  actions?: React.ReactNode;
}

export function MobileTopBar({
  title,
  showBack = false,
  backHref,
  actions,
}: MobileTopBarProps): JSX.Element {
  const router = useRouter();

  const handleBack = () => {
    if (backHref) {
      router.push(backHref);
    } else {
      router.back();
    }
  };

  return (
    <header
      className="
        md:hidden
        fixed top-0 left-0 right-0
        z-40
        bg-white dark:bg-gray-900
        border-b border-gray-200 dark:border-gray-700
        mobile-top-bar
      "
      style={{ height: '56px' }}
    >
      <div className="flex items-center justify-between h-full px-2">
        {/* Left: back button or spacer */}
        <div className="flex items-center" style={{ minWidth: '44px' }}>
          {showBack ? (
            backHref ? (
              <Link
                href={backHref}
                className="
                  touch-target
                  rounded-full
                  text-gray-700 dark:text-gray-200
                  hover:bg-gray-100 dark:hover:bg-gray-800
                  active:bg-gray-200 dark:active:bg-gray-700
                  transition-colors
                "
                aria-label="Go back"
              >
                <ChevronLeftIcon className="w-6 h-6" />
              </Link>
            ) : (
              <button
                onClick={handleBack}
                className="
                  touch-target
                  rounded-full
                  text-gray-700 dark:text-gray-200
                  hover:bg-gray-100 dark:hover:bg-gray-800
                  active:bg-gray-200 dark:active:bg-gray-700
                  transition-colors
                "
                aria-label="Go back"
                type="button"
              >
                <ChevronLeftIcon className="w-6 h-6" />
              </button>
            )
          ) : (
            <span className="inline-block" style={{ minWidth: '44px' }} />
          )}
        </div>

        {/* Center: title */}
        <div className="flex-1 flex items-center justify-center px-2 min-w-0">
          <h1
            className="
              text-base font-semibold
              text-gray-900 dark:text-white
              truncate
              leading-tight
            "
            style={{ maxWidth: '100%' }}
          >
            {title}
          </h1>
        </div>

        {/* Right: action slot or spacer */}
        <div
          className="flex items-center justify-end gap-1"
          style={{ minWidth: '44px' }}
        >
          {actions ?? <span className="inline-block" style={{ minWidth: '44px' }} />}
        </div>
      </div>
    </header>
  );
}

export default MobileTopBar;