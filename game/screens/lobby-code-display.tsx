"use client";

import type { useLobbyClipboard } from "@/game/hooks/use-lobby-clipboard";
import { View } from "@/game/ui/view";

export function LobbyCodeDisplay({
  code,
  clipboard,
}: {
  code: string;
  clipboard: ReturnType<typeof useLobbyClipboard>;
}) {
  return (
    <View
      request={{ code: { code, feedback: clipboard.feedback } }}
      bindings={{ click: { copy: clipboard.copy } }}
    />
  );
}
