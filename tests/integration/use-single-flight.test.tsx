import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { useSingleFlight } from "@/shared/lib/use-single-flight";

function CommandButton({ send }: { send: () => Promise<unknown> }) {
  const { isPending, run } = useSingleFlight();
  return <button onClick={() => run(send)}>{isPending ? "Sending" : "Send"}</button>;
}

function renderCommandButton() {
  const sent: Array<PromiseWithResolvers<void>> = [];
  render(
    <CommandButton
      send={() => {
        const command = Promise.withResolvers<void>();
        sent.push(command);
        return command.promise;
      }}
    />,
  );
  return { sent, button: screen.getByRole("button") };
}

describe("useSingleFlight", () => {
  it("sends one command when a button is clicked twice before the reply", async () => {
    const { sent, button } = renderCommandButton();

    await act(async () => {
      button.click();
      button.click();
    });
    await act(async () => button.click());

    expect(sent).toHaveLength(1);
    expect(button).toHaveTextContent("Sending");
  });

  it("accepts the next command once the reply arrives", async () => {
    const { sent, button } = renderCommandButton();

    await act(async () => button.click());
    await act(async () => sent[0]!.resolve());
    expect(button).toHaveTextContent("Send");
    await act(async () => button.click());

    expect(sent).toHaveLength(2);
  });
});
