"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  HomeIcon,
  UserCircleIcon,
  Cog6ToothIcon,
  ArrowsRightLeftIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  {
    label: "Home",
    href: "/",
    icon: HomeIcon,
  },
  {
    label: "Profile",
    href: "/profile",
    icon: UserCircleIcon,
  },
  {
    label: "Migrate",
    href: "/migrate/select-target",
    icon: ArrowsRightLeftIcon,
  },
  {
    label: "History",
    href: "/migrate/migration-history",
    icon: ClockIcon,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Cog6ToothIcon,
  },
];

export function Sidebar(): JSX.Element {
  const pathname = usePathname();

  function isActive(href: string): boolean {
    if (href === "/") {
      return pathname === "/";
    }
    return pathname.startsWith(href);
  }

  return (
    <aside className="flex flex-col w-64 min-h-screen bg-white border-r border-gray-200 shadow-sm">
      {/* Logo / Brand */}
      <div className="flex items-center h-16 px-6 border-b border-gray-200">
        <span className="text-xl font-bold text-blue-600 tracking-tight">
          BridgeAI
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-6 space-y-1">
        {navItems.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={[
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150",
                active
                  ? "bg-blue-50 text-blue-700"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
              ].join(" ")}
              aria-current={active ? "page" : undefined}
            >
              <Icon
                className={[
                  "w-5 h-5 flex-shrink-0",
                  active ? "text-blue-600" : "text-gray-400",
                ].join(" ")}
              />
              <span>{item.label}</span>

              {/* Active indicator dot */}
              {active && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-600" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-gray-200">
        <p className="text-xs text-gray-400">© {new Date().getFullYear()} BridgeAI</p>
      </div>
    </aside>
  );
}

export default Sidebar;