'use client';

import React, { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BuildingOffice2Icon,
  GiftIcon,
  Cog6ToothIcon,
  ArrowRightOnRectangleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

export interface MobileNavSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentPath: string;
}

interface SheetNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isSignOut?: boolean;
}

const SHEET_NAV_ITEMS: SheetNavItem[] = [
  {
    label: 'Enterprise',
    href: '/enterprise',
    icon: BuildingOffice2Icon,
  },
  {
    label: 'Referral & Upgrade',
    href: '/referral',
    icon: GiftIcon,
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: Cog6ToothIcon,
  },
  {
    label: 'Sign Out',
    href: '/signout',
    icon: ArrowRightOnRectangleIcon,
    isSignOut: true,
  },
];

export function MobileNavSheet({
  isOpen,
  onClose,
  currentPath,
}: MobileNavSheetProps): JSX.Element {
  // Touch gesture tracking for swipe-down-to-close
  const touchStartYRef = useRef<number | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [translateY, setTranslateY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Reset translate when sheet opens/closes
  useEffect(() => {
    if (isOpen) {
      setTranslateY(0);
      setIsDragging(false);
      touchStartYRef.current = null;
    }
  }, [isOpen]);

  // Prevent body scroll when sheet is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Handle keyboard ESC to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      // Only allow dragging downward
      setTranslateY(delta);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) {
      setIsDragging(false);
      return;
    }
    const delta = e.changedTouches[0].clientY - touchStartYRef.current;
    setIsDragging(false);
    if (delta > 80) {
      // Swipe down threshold met — close the sheet
      setTranslateY(0);
      onClose();
    } else {
      // Snap back
      setTranslateY(0);
    }
    touchStartYRef.current = null;
  };

  const isActive = (href: string) => {
    if (href === '#') return false;
    return currentPath === href || currentPath.startsWith(href + '/');
  };

  const handleSignOut = (e: React.MouseEvent) => {
    e.preventDefault();
    onClose();
    // Sign out logic — in a real app, call signOut() from auth provider here
    // then redirect to home/login
    window.location.href = '/';
  };

  return (
    <>
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={[
          'fixed inset-0 z-40 bg-black transition-opacity duration-300 md:hidden',
          isOpen ? 'opacity-50 pointer-events-auto' : 'opacity-0 pointer-events-none',
        ].join(' ')}
      />

      {/* Sheet */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: isOpen
            ? `translateY(${translateY}px)`
            : 'translateY(100%)',
          transition: isDragging ? 'none' : 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
        }}
        className={[
          'fixed bottom-0 left-0 right-0 z-50',
          'bg-white dark:bg-gray-900',
          'rounded-t-2xl shadow-2xl',
          'md:hidden',
          'flex flex-col',
          'max-h-[80vh]',
        ].join(' ')}
      >
        {/* Drag handle */}
        <div className="flex items-center justify-center pt-3 pb-1 flex-shrink-0">
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-600" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            More
          </h2>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="touch-target flex items-center justify-center w-11 h-11 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 active:bg-gray-200 dark:active:bg-gray-700 transition-colors"
          >
            <XMarkIcon className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Nav items */}
        <nav aria-label="Overflow navigation" className="flex-1 overflow-y-auto py-2">
          <ul className="flex flex-col" role="list">
            {SHEET_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = !item.isSignOut && isActive(item.href);

              if (item.isSignOut) {
                return (
                  <li key={item.label} role="listitem">
                    <button
                      onClick={handleSignOut}
                      className={[
                        'w-full flex items-center gap-4 px-5',
                        'min-h-[52px] text-left',
                        'text-red-600 dark:text-red-400',
                        'hover:bg-red-50 dark:hover:bg-red-950',
                        'active:bg-red-100 dark:active:bg-red-900',
                        'transition-colors duration-150',
                        'focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-inset',
                      ].join(' ')}
                    >
                      <span
                        className="flex items-center justify-center w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950 flex-shrink-0"
                        aria-hidden="true"
                      >
                        <Icon className="w-5 h-5 text-red-600 dark:text-red-400" />
                      </span>
                      <span className="text-base font-medium">{item.label}</span>
                    </button>
                  </li>
                );
              }

              return (
                <li key={item.label} role="listitem">
                  <Link
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? 'page' : undefined}
                    className={[
                      'flex items-center gap-4 px-5',
                      'min-h-[52px]',
                      'transition-colors duration-150',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset',
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                        : 'text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 active:bg-gray-100 dark:active:bg-gray-700',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'flex items-center justify-center w-10 h-10 rounded-xl flex-shrink-0',
                        active
                          ? 'bg-indigo-100 dark:bg-indigo-900'
                          : 'bg-gray-100 dark:bg-gray-800',
                      ].join(' ')}
                      aria-hidden="true"
                    >
                      <Icon
                        className={[
                          'w-5 h-5',
                          active
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : 'text-gray-600 dark:text-gray-400',
                        ].join(' ')}
                      />
                    </span>
                    <span
                      className={[
                        'text-base',
                        active ? 'font-semibold' : 'font-medium',
                      ].join(' ')}
                    >
                      {item.label}
                    </span>
                    {active && (
                      <span className="ml-auto w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400 flex-shrink-0" aria-hidden="true" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer app info */}
        <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 flex-shrink-0">
          <p className="text-xs text-gray-400 dark:text-gray-600 text-center">
            Continuum &mdash; AI Context Management
          </p>
        </div>
      </div>
    </>
  );
}

export default MobileNavSheet;