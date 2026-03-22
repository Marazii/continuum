"use client";

import { motion } from "framer-motion";
import { Shield, Users, HardDrive, AlertTriangle, ArrowRight } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

const QUICK_LINKS = [
  { label: "Employee Inventory", description: "View and manage employee context data", href: "/admin/employees", icon: Users },
  { label: "Backup Management", description: "Schedule and restore backups", href: "/admin/backups", icon: HardDrive },
  { label: "Anomaly Detection", description: "Review and investigate alerts", href: "/admin/anomalies", icon: AlertTriangle },
];

export default function AdminDashboardPage() {
  // TODO: wire to real admin stats API
  const stats = [
    { label: "Total Employees", value: "0", icon: Users, color: "text-accent-blue" },
    { label: "Context Elements", value: "0", icon: Shield, color: "text-accent-violet" },
    { label: "Backups", value: "0", icon: HardDrive, color: "text-success" },
    { label: "Open Anomalies", value: "0", icon: AlertTriangle, color: "text-warning" },
  ];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-4xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-5 h-5 text-accent-violet" />
          <h1 className="text-2xl font-bold text-text-primary">EnterpriseShield</h1>
        </div>
        <p className="text-sm text-text-secondary">
          Admin console for managing employee AI context, backups, and security
        </p>
      </motion.div>

      {/* Stats row */}
      <motion.div variants={staggerItem} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="glass rounded-xl p-4"
            >
              <Icon className={cn("w-5 h-5 mb-2", stat.color)} />
              <p className="text-2xl font-bold text-text-primary">{stat.value}</p>
              <p className="text-xs text-text-muted">{stat.label}</p>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Quick links */}
      <motion.div variants={staggerItem} className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">Quick Access</h2>
        {QUICK_LINKS.map((link, i) => {
          const Icon = link.icon;
          return (
            <motion.div
              key={link.href}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <Link
                href={link.href}
                className="glass rounded-xl p-5 flex items-center gap-4 group hover:border-white/[0.12] transition-all"
              >
                <span className="w-10 h-10 rounded-xl bg-white/[0.04] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-text-muted" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-text-primary">{link.label}</p>
                  <p className="text-xs text-text-muted">{link.description}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-text-muted group-hover:translate-x-1 transition-transform" />
              </Link>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Recent activity */}
      <motion.div variants={staggerItem} className="glass rounded-xl p-6">
        <h2 className="text-sm font-semibold text-text-primary mb-4">Recent Activity</h2>
        <p className="text-sm text-text-muted text-center py-4">No recent activity</p>
      </motion.div>
    </motion.div>
  );
}
