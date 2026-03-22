"use client";

import { useState } from "react";
import { ShieldOff } from "lucide-react";
import { Dialog, DialogHeader, DialogBody, DialogFooter } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";

interface Props {
  open: boolean;
  onClose: () => void;
  elementKey: string;
  onConfirm: () => void;
}

export function RedactDialog({ open, onClose, elementKey, onConfirm }: Props) {
  const [loading, setLoading] = useState(false);

  async function handleConfirm() {
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 800));
      onConfirm();
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogHeader>
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center">
            <ShieldOff className="w-5 h-5 text-warning" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-text-primary">Redact Element</h2>
            <p className="text-xs text-text-secondary">This action is irreversible</p>
          </div>
        </div>
      </DialogHeader>

      <DialogBody>
        <p className="text-sm text-text-secondary leading-relaxed">
          Redacting <strong className="text-text-primary">{elementKey}</strong> will
          replace its value with <code className="px-1.5 py-0.5 rounded bg-white/[0.06] text-xs">[REDACTED]</code> while
          preserving the key. This change will propagate to all connected models.
        </p>
        <div className="mt-4 rounded-lg bg-warning/5 border border-warning/15 px-4 py-3">
          <p className="text-xs text-warning">
            This cannot be undone. The original value will be permanently removed.
          </p>
        </div>
      </DialogBody>

      <DialogFooter>
        <Button variant="ghost" onClick={onClose} size="sm">
          Cancel
        </Button>
        <Button variant="danger" onClick={handleConfirm} loading={loading} size="sm">
          Redact
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
