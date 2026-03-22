"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Plug,
  Shield,
  Users,
  MoreHorizontal,
  ArrowLeftRight,
  Settings,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

/* ------------------------------------------------------------------ */
/*  Types & Data                                                       */
/* ------------------------------------------------------------------ */

interface TabItem {
  label: string;
  href: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Models", href: "/models", icon: Plug },
  { label: "Context", href: "/context", icon: Shield },
  { label: "Personas", href: "/personas", icon: Users },
];

const MORE_ITEMS: TabItem[] = [
  { label: "BridgeAI / Migrate", href: "/migrate", icon: ArrowLeftRight },
  { label: "EnterpriseShield", href: "/admin", icon: Shield },
  { label: "Settings", href: "/settings", icon: Settings },
];

/* ------------------------------------------------------------------ */
/*  MobileNav                                                          */
/* ------------------------------------------------------------------ */

export function MobileNav() {
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      {/* Fixed bottom tab bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 h-16 bg-navy-900 border-t border-glass-border flex items-center justify-around px-2">
        {TABS.map((tab) => {
          const active =
            pathname === tab.href || pathname.startsWith(tab.href + "/");
          const Icon = tab.icon;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "flex flex-col items-center gap-0.5 py-1.5 px-3 rounded-lg transition-colors",
                active
                  ? "text-accent-blue"
                  : "text-text-muted",
              )}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{tab.label}</span>
            </Link>
          );
        })}

        {/* More tab */}
        <button
          onClick={() => setSheetOpen(true)}
          className={cn(
            "flex flex-col items-center gap-0.5 py-1.5 px-3 rounded-lg transition-colors cursor-pointer",
            sheetOpen ? "text-accent-blue" : "text-text-muted",
          )}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>

      {/* Slide-up sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSheetOpen(false)}
              className="md:hidden fixed inset-0 z-50 bg-black/60"
            />

            {/* Sheet */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="md:hidden fixed bottom-0 left-0 right-0 z-50 rounded-t-2xl bg-navy-800 border-t border-glass-border pb-8"
            >
              {/* Handle */}
              <div className="flex justify-center pt-3 pb-1">
                <span className="w-10 h-1 rounded-full bg-white/10" />
              </div>

              <div className="flex items-center justify-between px-5 py-3">
                <h3 className="text-sm font-semibold text-text-primary">
                  More
                </h3>
                <button
                  onClick={() => setSheetOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3 pb-4">
                {MORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    pathname.startsWith(item.href + "/");

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSheetOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                        active
                          ? "text-accent-blue bg-white/[0.06]"
                          : "text-text-secondary hover:bg-white/[0.04]",
                      )}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
