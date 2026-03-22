"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { staggerContainer, staggerItem } from "@/lib/utils/animations";
import { MODEL_META, type AIModel, type ConnectedModel } from "@/lib/types/models";
import { api } from "@/lib/api-client";
import { ModelCard } from "./ModelCard";
import { ConnectModelDialog } from "./ConnectModelDialog";

const ALL_MODELS = Object.keys(MODEL_META) as AIModel[];

export function ModelGrid() {
  const [connections, setConnections] = useState<ConnectedModel[]>([]);
  const [connectModel, setConnectModel] = useState<AIModel | null>(null);

  // Load existing connections from backend on mount
  const loadConnections = useCallback(async () => {
    try {
      const data = await api.get<{ connections: ConnectedModel[] }>("/api/models");
      setConnections(data.connections);
    } catch {
      // Silently fail — user may not have any connections yet
    }
  }, []);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  function handleConnected(connection: ConnectedModel) {
    setConnections((prev) => {
      const filtered = prev.filter((c) => c.model !== connection.model);
      return [...filtered, connection];
    });
    setConnectModel(null);
  }

  async function handleDisconnect(model: AIModel) {
    const conn = connections.find((c) => c.model === model);
    if (conn) {
      try {
        await api.del(`/api/models/${conn.id}`);
      } catch {
        // Still remove locally even if backend fails
      }
    }
    setConnections((prev) => prev.filter((c) => c.model !== model));
  }

  return (
    <>
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        {ALL_MODELS.map((model) => {
          const connection = connections.find((c) => c.model === model);
          return (
            <motion.div key={model} variants={staggerItem}>
              <ModelCard
                model={model}
                connection={connection}
                onConnect={() => setConnectModel(model)}
                onDisconnect={() => handleDisconnect(model)}
              />
            </motion.div>
          );
        })}
      </motion.div>

      {connectModel && (
        <ConnectModelDialog
          model={connectModel}
          open={!!connectModel}
          onClose={() => setConnectModel(null)}
          onConnected={handleConnected}
        />
      )}
    </>
  );
}
