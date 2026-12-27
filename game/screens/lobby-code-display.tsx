"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { toast } from "@/shared/ui/toast-queue";

import { View } from "@/game/ui/view";

export interface LobbyCodeDisplayProps {
  code: string;
}

export function LobbyCodeDisplay({ code }: LobbyCodeDisplayProps) {
  const [copied, setCopied] = useState(false);
  const t = useExtracted("LobbyCodeDisplay");

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(t("Lobby code copied!"));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("Could not copy the code."));
    }
  }

  return (
    <View
      request={{ code: { code, copied } }}
      bindings={{ click: { copy: () => void copyCode() } }}
    />
  );
}
