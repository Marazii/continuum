"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Bell,
  ChevronRight,
  Home,
  LogOut,
  Settings,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { fadeInScale } from "@/lib/utils/animations";
import { useAuth } from "@/lib/providers/AuthProvider";

/* ------------------------------------------------------------------ */
/*  Route label map                                                    */
/* ------------------------------------------------------------------ */

const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  models: "Connected Models",
  migrate: "BridgeAI / Migrate",
  context: "ContextGuard",
  personas: "PersonaVault",
  settings: "Settings",
};

/* ------------------------------------------------------------------ */
/*  TopNav                                                             */
/* ------------------------------------------------------------------ */

export function TopNav() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  // Build breadcrumbs from pathname
  const crumbs = useMemo(() => {
    const segments = pathname.split("/").filter(Boolean);
    return segments.map((seg, i) => ({
      label: ROUTE_LABELS[seg] ?? seg.charAt(0).toUpperCase() + seg.slice(1),
      href: "/" + segments.slice(0, i + 1).join("/"),
    }));
  }, [pathname]);

  return (
    <header className="h-14 shrink-0 flex items-center justify-between px-5 bg-navy-900 border-b border-glass-border">
      {/* ---- Breadcrumbs ---- */}
      <nav className="flex items-center gap-1.5 text-sm min-w-0">
        <Link
          href="/dashboard"
          className="text-text-muted hover:text-text-secondary transition-colors"
        >
          <Home className="w-4 h-4" />
        </Link>
        {crumbs.map((crumb, i) => (
          <span key={crumb.href} className="flex items-center gap-1.5 min-w-0">
            <ChevronRight className="w-3.5 h-3.5 text-text-muted shrink-0" />
            {i === crumbs.length - 1 ? (
              <span className="text-text-primary font-medium truncate">
                {crumb.label}
              </span>
            ) : (
              <Link
                href={crumb.href}
                className="text-text-secondary hover:text-text-primary transition-colors truncate"
              >
                {crumb.label}
              </Link>
            )}
          </span>
        ))}
      </nav>

      {/* ---- Right section ---- */}
      <div className="flex items-center gap-3">
        {/* Search */}
        <div className="hidden sm:flex items-center gap-2 h-8 px-3 rounded-lg bg-white/[0.04] border border-glass-border text-text-muted text-sm focus-within:border-accent-blue/40 transition-colors">
          <Search className="w-3.5 h-3.5 shrink-0" />
          <input
            type="text"
            placeholder="Search context, personas..."
            className="bg-transparent outline-none placeholder:text-text-muted w-44 lg:w-56 text-text-primary text-sm"
          />
        </div>

        {/* Active persona chip */}
        <span className="hidden lg:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-accent-violet/10 border border-accent-violet/30 text-accent-violet text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-violet" />
          Work
        </span>

        {/* Notification bell */}
        <button className="relative p-1.5 rounded-lg text-text-muted hover:text-text-secondary hover:bg-white/[0.04] transition-colors cursor-pointer">
          <Bell className="w-[18px] h-[18px]" />
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-error ring-2 ring-navy-900" />
        </button>

        {/* User avatar dropdown */}
        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="w-8 h-8 rounded-full bg-gradient-to-br from-accent-blue to-accent-violet flex items-center justify-center text-xs font-bold text-white cursor-pointer hover:ring-2 hover:ring-accent-blue/40 transition-shadow"
          >
            {user?.display_name
              ? user.display_name.slice(0, 2).toUpperCase()
              : user?.email
                ? user.email.slice(0, 2).toUpperCase()
                : "??"}
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                variants={fadeInScale}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute right-0 top-full mt-2 w-48 rounded-xl bg-navy-800 border border-glass-border shadow-2xl overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-glass-border">
                  <p className="text-sm font-medium text-text-primary">
                    {user?.display_name || user?.email || "User"}
                  </p>
                  <p className="text-xs text-text-muted">{user?.email || ""}</p>
                </div>
                <div className="py-1">
                  {[
                    { label: "Profile", icon: User, href: "/settings/profile" },
                    { label: "Settings", icon: Settings, href: "/settings" },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-text-secondary hover:text-text-primary hover:bg-white/[0.04] transition-colors"
                    >
                      <item.icon className="w-4 h-4" />
                      {item.label}
                    </Link>
                  ))}
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-error/80 hover:text-error hover:bg-error/[0.04] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
