import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  HomeIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  Cog6ToothIcon,
  ChartBarIcon,
  DocumentTextIcon,
  BellIcon,
  KeyIcon,
} from '@heroicons/react/24/outline';
import {
  HomeIcon as HomeIconSolid,
  ShieldCheckIcon as ShieldCheckIconSolid,
  UserCircleIcon as UserCircleIconSolid,
  Cog6ToothIcon as Cog6ToothIconSolid,
  ChartBarIcon as ChartBarIconSolid,
  DocumentTextIcon as DocumentTextIconSolid,
  BellIcon as BellIconSolid,
  KeyIcon as KeyIconSolid,
} from '@heroicons/react/24/solid';
import { FingerPrintIcon } from '@heroicons/react/24/outline';
import { FingerPrintIcon as FingerPrintIconSolid } from '@heroicons/react/24/solid';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  iconActive: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  badge?: string | number;
}

const navItems: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/',
    icon: HomeIcon,
    iconActive: HomeIconSolid,
  },
  {
    label: 'ContextGuard',
    href: '/context-guard',
    icon: ShieldCheckIcon,
    iconActive: ShieldCheckIconSolid,
  },
  {
    label: 'PersonaVault',
    href: '/persona-vault',
    icon: FingerPrintIcon,
    iconActive: FingerPrintIconSolid,
  },
  {
    label: 'Analytics',
    href: '/analytics',
    icon: ChartBarIcon,
    iconActive: ChartBarIconSolid,
  },
  {
    label: 'Reports',
    href: '/reports',
    icon: DocumentTextIcon,
    iconActive: DocumentTextIconSolid,
  },
  {
    label: 'Alerts',
    href: '/alerts',
    icon: BellIcon,
    iconActive: BellIconSolid,
  },
  {
    label: 'API Keys',
    href: '/api-keys',
    icon: KeyIcon,
    iconActive: KeyIconSolid,
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: Cog6ToothIcon,
    iconActive: Cog6ToothIconSolid,
  },
];

interface SidebarProps {
  className?: string;
  collapsed?: boolean;
}

function NavItemComponent({
  item,
  isActive,
  collapsed,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
}) {
  const Icon = isActive ? item.iconActive : item.icon;

  return (
    <Link
      href={item.href}
      className={cn(
        'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150',
        isActive
          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100',
        collapsed ? 'justify-center px-2' : ''
      )}
      title={collapsed ? item.label : undefined}
    >
      <Icon
        className={cn(
          'h-5 w-5 flex-shrink-0 transition-colors',
          isActive
            ? 'text-indigo-600 dark:text-indigo-400'
            : 'text-gray-400 group-hover:text-gray-600 dark:text-gray-500 dark:group-hover:text-gray-300'
        )}
      />
      {!collapsed && (
        <span className="flex-1 truncate">{item.label}</span>
      )}
      {!collapsed && item.badge !== undefined && (
        <span
          className={cn(
            'ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-xs font-semibold',
            isActive
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
          )}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );
}

export function Sidebar({ className, collapsed = false }: SidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === '/') {
      return pathname === '/';
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside
      className={cn(
        'flex flex-col border-r border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900',
        collapsed ? 'w-16' : 'w-64',
        'transition-all duration-200 ease-in-out',
        className
      )}
    >
      {/* Logo / Brand */}
      <div
        className={cn(
          'flex h-16 flex-shrink-0 items-center border-b border-gray-200 dark:border-gray-800',
          collapsed ? 'justify-center px-2' : 'px-6'
        )}
      >
        {collapsed ? (
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
            <span className="text-sm font-bold text-white">C</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
              <span className="text-sm font-bold text-white">C</span>
            </div>
            <span className="text-lg font-semibold text-gray-900 dark:text-white">
              Continuum
            </span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.href}>
              <NavItemComponent
                item={item}
                isActive={isActive(item.href)}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>

        {/* PersonaVault section label */}
        {!collapsed && (
          <div className="mt-6">
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-600">
              Identity
            </p>
            <ul className="mt-2 space-y-1">
              <li>
                <Link
                  href="/persona-vault"
                  className={cn(
                    'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150',
                    isActive('/persona-vault')
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100'
                  )}
                >
                  <FingerPrintIcon
                    className={cn(
                      'h-5 w-5 flex-shrink-0',
                      isActive('/persona-vault')
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-gray-400 group-hover:text-gray-600 dark:text-gray-500 dark:group-hover:text-gray-300'
                    )}
                  />
                  <span className="flex-1 truncate">PersonaVault</span>
                  <span className="ml-auto inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                    New
                  </span>
                </Link>
              </li>
            </ul>
          </div>
        )}
      </nav>

      {/* User Profile / Footer */}
      <div
        className={cn(
          'flex-shrink-0 border-t border-gray-200 p-4 dark:border-gray-800',
          collapsed ? 'flex justify-center' : ''
        )}
      >
        {collapsed ? (
          <Link
            href="/settings/profile"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
            title="Profile"
          >
            <UserCircleIcon className="h-5 w-5" />
          </Link>
        ) : (
          <Link
            href="/settings/profile"
            className="group flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/40">
              <UserCircleIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                My Account
              </p>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                View profile
              </p>
            </div>
          </Link>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;