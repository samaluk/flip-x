import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { planCopy } from "@/game/client/clipboard";
import { useViewMessages, type Lookup } from "@/game/ui/_generated/messages";
import { toast } from "@/shared/ui/toast-queue";

// Keep the latest Blood state synchronously even for two clicks in one task.
// The browser requires writeText to run inside the activating gesture.
function createClipboard() {
  let state: Parameters<typeof planCopy>[0] = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let notice: string | undefined;
  const listeners = new Set<() => void>();

  function dispatch(event: Parameters<typeof planCopy>[1]) {
    const plan = planCopy(state, event);
    state = plan.state;
    if (plan.clear) {
      clearTimeout(timer);
      if (notice !== undefined) toast.dismiss(notice);
      notice = undefined;
    }
    for (const refresh of listeners) refresh();
    return plan;
  }

  async function copy(kind: "code" | "invite", data: string, messages: Lookup) {
    const { origin, href } = window.location;
    const {
      write,
      state: { attempt },
    } = dispatch({ kind, data, origin, href });
    if (write === null) return;
    try {
      await navigator.clipboard.writeText(write);
    } catch {
      dispatch({ kind: "failure", attempt });
      return;
    }
    const { success, expire } = dispatch({ kind: "success", attempt });
    if (success) notice = toast.success(messages[success]({}), { duration: Infinity });
    if (expire !== null) timer = setTimeout(() => dispatch({ kind: "expire", attempt }), expire);
  }

  return {
    copy,
    snapshot: () => state,
    subscribe: (refresh: () => void) => {
      listeners.add(refresh);
      return () => {
        listeners.delete(refresh);
      };
    },
    reset: () => {
      dispatch({ kind: "reset" });
    },
  };
}

export function useLobbyClipboard() {
  const [clipboard] = useState(createClipboard);
  const messages = useViewMessages();
  const feedback = useSyncExternalStore(
    clipboard.subscribe,
    clipboard.snapshot,
    clipboard.snapshot,
  );
  useLayoutEffect(() => clipboard.reset, [clipboard]);
  return {
    feedback,
    copy: (code: string) => void clipboard.copy("code", code, messages),
    invite: (path: string) => void clipboard.copy("invite", path, messages),
  };
}
