"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Plug,
  ArrowLeftRight,
  Shield,
  Users,
  Settings,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useSidebar } from "@/app/(dashboard)/layout";

/* ------------------------------------------------------------------ */
/*  Types & Data                                                       */
/* ------------------------------------------------------------------ */

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  indicator?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Connected Models", href: "/models", icon: Plug, indicator: true },
  { label: "BridgeAI / Migrate", href: "/migrate", icon: ArrowLeftRight },
  { label: "ContextGuard", href: "/context", icon: Shield },
  { label: "PersonaVault", href: "/personas", icon: Users },
  { label: "EnterpriseShield", href: "/admin", icon: Shield },
  { label: "Settings", href: "/settings", icon: Settings },
];

/* ------------------------------------------------------------------ */
/*  Sidebar                                                            */
/* ------------------------------------------------------------------ */

export function Sidebar() {
  const pathname = usePathname();
  const { collapsed, toggle } = useSidebar();

  return (
    <motion.aside
      animate={{ width: collapsed ? 72 : 260 }}
      transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
      className={cn(
        "hidden md:flex flex-col fixed left-0 top-0 bottom-0 z-40",
        "bg-navy-900 border-r border-glass-border",
      )}
    >
      {/* ----- Logo ----- */}
      <div className="flex items-center gap-2.5 h-14 px-5 shrink-0">
        <img src="/logo.png" alt="Continuum" className="w-7 h-7 shrink-0 object-contain" />
        <AnimatePresence>
          {!collapsed && (
            <motion.span
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.2 }}
              className="gradient-text font-semibold text-lg whitespace-nowrap overflow-hidden"
            >
              Continuum
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* ----- Navigation ----- */}
      <nav className="flex-1 flex flex-col gap-0.5 px-3 mt-2 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                "hover:bg-white/[0.05]",
                active
                  ? "bg-white/[0.08] text-text-primary"
                  : "text-text-secondary",
                collapsed && "justify-center px-0",
              )}
            >
              {/* Active left bar */}
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-accent-blue"
                  transition={{ type: "spring", stiffness: 350, damping: 30 }}
                />
              )}

              <span className="relative shrink-0">
                <Icon className="w-[18px] h-[18px]" />
                {item.indicator && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-success ring-2 ring-navy-900" />
                )}
              </span>

              <AnimatePresence>
                {!collapsed && (
                  <motion.span
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: "auto" }}
                    exit={{ opacity: 0, width: 0 }}
                    transition={{ duration: 0.15 }}
                    className="whitespace-nowrap overflow-hidden"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          );
        })}
      </nav>

      {/* ----- Active persona indicator ----- */}
      <div
        className={cn(
          "mx-3 mb-2 flex items-center gap-2.5 rounded-lg px-3 py-2.5 bg-white/[0.03] border border-glass-border",
          collapsed && "justify-center px-2",
        )}
      >
        <span className="relative shrink-0 w-7 h-7 rounded-full bg-accent-violet/20 flex items-center justify-center text-xs font-bold text-accent-violet">
          W
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-success ring-2 ring-navy-900" />
        </span>
        <AnimatePresence>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden whitespace-nowrap"
            >
              <p className="text-xs font-medium text-text-primary leading-tight">
                Work Persona
              </p>
              <p className="text-[10px] text-text-muted leading-tight">
                Active
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ----- Collapse toggle ----- */}
      <button
        onClick={toggle}
        className={cn(
          "flex items-center justify-center gap-2 h-10 mx-3 mb-3 rounded-lg",
          "text-text-muted hover:text-text-secondary hover:bg-white/[0.04] transition-colors cursor-pointer",
        )}
      >
        {collapsed ? (
          <ChevronsRight className="w-4 h-4" />
        ) : (
          <>
            <ChevronsLeft className="w-4 h-4" />
            <span className="text-xs">Collapse</span>
          </>
        )}
      </button>
    </motion.aside>
  );
}
