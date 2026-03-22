"use client";

import { useState, useEffect, createContext, useContext, useCallback } from "react";
import { motion } from "framer-motion";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { MobileNav } from "@/components/layout/MobileNav";
import { PersonaSwitcher } from "@/components/layout/PersonaSwitcher";

/* ------------------------------------------------------------------ */
/*  Sidebar collapse context (shared between layout + sidebar)         */
/* ------------------------------------------------------------------ */

const SIDEBAR_KEY = "continuum:sidebar-collapsed";

interface SidebarCtx {
  collapsed: boolean;
  toggle: () => void;
}

export const SidebarContext = createContext<SidebarCtx>({
  collapsed: false,
  toggle: () => {},
});

export function useSidebar() {
  return useContext(SidebarContext);
}

/* ------------------------------------------------------------------ */
/*  Dashboard Layout                                                   */
/* ------------------------------------------------------------------ */

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_KEY);
    if (stored === "true") setCollapsed(true);
    setHydrated(true);
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_KEY, String(next));
      return next;
    });
  }, []);

  const sidebarWidth = collapsed ? 72 : 260;

  return (
    <SidebarContext.Provider value={{ collapsed, toggle }}>
      <div className="min-h-screen bg-navy-950">
        {/* Sidebar */}
        <Sidebar />

        {/* Main content area — shifts right to accommodate sidebar */}
        <motion.div
          animate={{ marginLeft: hydrated ? sidebarWidth : 260 }}
          transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
          className="hidden md:flex flex-col min-h-screen"
        >
          <TopNav />
          <main className="flex-1 overflow-y-auto p-6 lg:p-8">
            {children}
          </main>
        </motion.div>

        {/* Mobile main content (no sidebar offset) */}
        <div className="md:hidden flex flex-col min-h-screen">
          <TopNav />
          <main className="flex-1 overflow-y-auto p-5 pb-20">
            {children}
          </main>
        </div>

        {/* Floating persona switcher */}
        <PersonaSwitcher />

        {/* Mobile bottom nav */}
        <MobileNav />
      </div>
    </SidebarContext.Provider>
  );
}
