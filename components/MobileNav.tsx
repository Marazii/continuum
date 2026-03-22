'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  HomeIcon,
  ArrowsRightLeftIcon,
  UserGroupIcon,
  ShieldCheckIcon,
  Bars3Icon,
} from '@heroicons/react/24/outline';
import {
  HomeIcon as HomeIconSolid,
  ArrowsRightLeftIcon as ArrowsRightLeftIconSolid,
  UserGroupIcon as UserGroupIconSolid,
  ShieldCheckIcon as ShieldCheckIconSolid,
  Bars3Icon as Bars3IconSolid,
} from '@heroicons/react/24/solid';
import { MobileNavSheet } from './MobileNavSheet';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconActive: React.ComponentType<{ className?: string }>;
  primary: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: HomeIcon,
    iconActive: HomeIconSolid,
    primary: true,
  },
  {
    label: 'Migration',
    href: '/migration',
    icon: ArrowsRightLeftIcon,
    iconActive: ArrowsRightLeftIconSolid,
    primary: true,
  },
  {
    label: 'Personas',
    href: '/personas',
    icon: UserGroupIcon,
    iconActive: UserGroupIconSolid,
    primary: true,
  },
  {
    label: 'Privacy',
    href: '/privacy',
    icon: ShieldCheckIcon,
    iconActive: ShieldCheckIconSolid,
    primary: true,
  },
];

interface MobileNavProps {
  currentPath: string;
}

export function MobileNav({ currentPath }: MobileNavProps): JSX.Element {
  const [sheetOpen, setSheetOpen] = useState(false);

  const isActive = (href: string): boolean => {
    if (href === '/dashboard') {
      return currentPath === '/dashboard' || currentPath === '/';
    }
    return currentPath.startsWith(href);
  };

  return (
    <>
      {/* Fixed bottom tab bar — mobile only */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-white border-t border-gray-200 mobile-bottom-nav"
        aria-label="Mobile navigation"
        role="navigation"
      >
        <div className="flex items-stretch justify-around w-full">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const IconComponent = active ? item.iconActive : item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  'flex flex-col items-center justify-center flex-1 min-h-[56px] min-w-[44px] py-1 px-0.5',
                  'touch-target select-none transition-colors duration-150',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset',
                  active
                    ? 'text-indigo-600'
                    : 'text-gray-500 hover:text-indigo-500 active:text-indigo-600',
                ].join(' ')}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
              >
                <IconComponent
                  className={[
                    'w-6 h-6 flex-shrink-0',
                    active ? 'text-indigo-600' : 'text-gray-500',
                  ].join(' ')}
                  aria-hidden="true"
                />
                <span
                  className={[
                    'text-[10px] font-medium leading-tight mt-0.5 truncate max-w-full',
                    active ? 'text-indigo-600' : 'text-gray-500',
                  ].join(' ')}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}

          {/* Menu tab — opens sheet */}
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={[
              'flex flex-col items-center justify-center flex-1 min-h-[56px] min-w-[44px] py-1 px-0.5',
              'touch-target select-none transition-colors duration-150',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset',
              sheetOpen
                ? 'text-indigo-600'
                : 'text-gray-500 hover:text-indigo-500 active:text-indigo-600',
            ].join(' ')}
            aria-label="Open menu"
            aria-expanded={sheetOpen}
            aria-haspopup="dialog"
          >
            {sheetOpen ? (
              <Bars3IconSolid className="w-6 h-6 flex-shrink-0 text-indigo-600" aria-hidden="true" />
            ) : (
              <Bars3Icon className="w-6 h-6 flex-shrink-0 text-gray-500" aria-hidden="true" />
            )}
            <span
              className={[
                'text-[10px] font-medium leading-tight mt-0.5 truncate max-w-full',
                sheetOpen ? 'text-indigo-600' : 'text-gray-500',
              ].join(' ')}
            >
              Menu
            </span>
          </button>
        </div>
      </nav>

      {/* Slide-up sheet for overflow nav items */}
      <MobileNavSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        currentPath={currentPath}
      />
    </>
  );
}