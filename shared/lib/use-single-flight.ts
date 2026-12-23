import { useRef, useTransition } from "react";

/** Runs one async command at a time and ignores requests made while one is in flight. */
export function useSingleFlight() {
  const [isPending, startTransition] = useTransition();
  const inFlight = useRef(false);

  function run(command: () => Promise<unknown>) {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    const settled = command().finally(() => {
      inFlight.current = false;
    });

    startTransition(async () => {
      await settled;
    });
  }

  return { isPending, run };
}
