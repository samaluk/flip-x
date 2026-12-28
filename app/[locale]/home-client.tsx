"use client";

import { View } from "@/game/ui/view";
import { isPlayerColorId } from "@/shared/lib/player-colors";
import { useHomeMatchSetup } from "./use-home-match-setup";

export function HomeClient() {
  const setup = useHomeMatchSetup();
  return (
    <View
      request={{
        homePage: {
          view: setup.view,
          name: setup.name,
          code: setup.joinCode ?? "",
          ready: !!setup.sessionId,
          blocked: setup.blocked,
        },
      }}
      bindings={{
        change: {
          name: setup.setName,
          code: (code) => void setup.setJoinCode(code),
          color: (id) => {
            if (isPlayerColorId(id)) setup.setColorId(id);
          },
        },
        click: { retry: setup.retry, open: setup.openJoin, cancel: setup.cancelJoin },
        submit: { submit: setup.submit },
      }}
    />
  );
}
