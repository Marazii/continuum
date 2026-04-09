"use client";

import { motion } from "framer-motion";
import { Pause, RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils/cn";
import { MODEL_META, type AIModel, type ConnectedModel } from "@/lib/types/models";
import { SyncIndicator } from "./SyncIndicator";
import { SyncLog } from "./SyncLog";

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

interface Props {
  model: AIModel;
  connection?: ConnectedModel;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function ModelCard({ model, connection, onConnect, onDisconnect }: Props) {
  const meta = MODEL_META[model];
  const isConnected = !!connection && connection.status !== "disconnected";

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "glass rounded-xl p-6 transition-all duration-300",
        isConnected && "border-white/[0.12]",
      )}
      style={
        isConnected
          ? { boxShadow: `0 0 24px ${meta.color}15, 0 0 48px ${meta.color}08` }
          : undefined
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-lg",
              !isConnected && "opacity-40",
            )}
            style={{ backgroundColor: meta.color }}
          >
            {meta.name[0]}
          </span>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">
              {meta.name}
            </h3>
            {isConnected && connection && (
              <SyncIndicator status={connection.status} color={meta.color} />
            )}
          </div>
        </div>

        {isConnected && connection && (
          <Badge variant="status" value="completed">
            {connection.connection_method === "oauth" ? "OAuth" : `Key ...${connection.api_key_last4}`}
          </Badge>
        )}
      </div>

      {isConnected && connection ? (
        <div className="space-y-4">
          {/* Stats row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-white/[0.02] px-3 py-2">
              <p className="text-lg font-bold text-text-primary">
                {connection.elements_synced}
              </p>
              <p className="text-xs text-text-muted">Elements synced</p>
            </div>
            <div className="rounded-lg bg-white/[0.02] px-3 py-2">
              <p className="text-sm font-medium text-text-primary">{connection.last_sync_at ? timeAgo(connection.last_sync_at) : 'Never'}</p>
              <p className="text-xs text-text-muted">Last synced</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" leftIcon={<Pause className="w-3.5 h-3.5" />}>
              Pause
            </Button>
            <Button variant="ghost" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
              Re-sync
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Unplug className="w-3.5 h-3.5" />}
              onClick={onDisconnect}
              className="text-error/70 hover:text-error"
            >
              Disconnect
            </Button>
          </div>

          {/* Sync log */}
          <SyncLog modelId={connection.id} />
        </div>
      ) : (
        <div>
          <p className="text-xs text-text-muted mb-4 leading-relaxed">
            Connect {meta.name} to sync your conversations, preferences, and context
            automatically.
          </p>
          <Button size="sm" onClick={onConnect}>
            Connect
          </Button>
        </div>
      )}
    </motion.div>
  );
}
