"use client";

import { motion } from "framer-motion";
import { User, Shield, Bell, CreditCard } from "lucide-react";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export default function SettingsPage() {
  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="max-w-2xl mx-auto space-y-8"
    >
      <motion.div variants={fadeInUp}>
        <h1 className="text-2xl font-bold text-text-primary mb-1">Settings</h1>
        <p className="text-sm text-text-secondary">
          Manage your account, privacy, and notification preferences
        </p>
      </motion.div>

      {/* Profile */}
      <motion.div variants={staggerItem} className="glass rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <User className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-semibold text-text-primary">Profile</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Name" placeholder="Your name" defaultValue="Maya Arazi" />
          <Input label="Email" placeholder="Email" defaultValue="maya@example.com" type="email" />
        </div>
        <Button size="sm">Save Changes</Button>
      </motion.div>

      {/* Tier */}
      <motion.div variants={staggerItem} className="glass rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <CreditCard className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-semibold text-text-primary">Plan</h2>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="tier" value="free" />
          <span className="text-sm text-text-secondary">
            Free tier &mdash; all core features included
          </span>
        </div>
      </motion.div>

      {/* Data & Privacy */}
      <motion.div variants={staggerItem} className="glass rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-semibold text-text-primary">Data & Privacy</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="sm">Export All Data</Button>
          <Button variant="danger" size="sm">Delete Account</Button>
        </div>
      </motion.div>

      {/* Notifications */}
      <motion.div variants={staggerItem} className="glass rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="w-4 h-4 text-text-muted" />
          <h2 className="text-sm font-semibold text-text-primary">Notifications</h2>
        </div>
        <div className="space-y-3">
          {["Sync events", "Migration completion", "Anomaly alerts"].map((item) => (
            <label key={item} className="flex items-center justify-between">
              <span className="text-sm text-text-secondary">{item}</span>
              <input type="checkbox" defaultChecked className="rounded border-white/20 bg-white/[0.04]" />
            </label>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
