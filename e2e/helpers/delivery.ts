import type { Page } from "@playwright/test";

type Frame = string | Buffer;

/** Holds, releases or loses what the backend sends to one page. The page and backend are real. */
export async function controlReplies(page: Page) {
  const held: Array<() => void> = [];
  const connection = { isHolding: false, disconnect: async () => {} };

  await page.routeWebSocket(/\/matches\/[^/]+\/socket$/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((frame: Frame) => {
      if (connection.isHolding) {
        held.push(() => socket.send(frame));
      } else {
        socket.send(frame);
      }
    });
    connection.disconnect = async () => {
      await server.close();
      await socket.close({ code: 4000, reason: "test disconnect" });
    };
  });

  return {
    hold: () => {
      connection.isHolding = true;
    },
    heldCount: () => held.length,
    release: () => {
      connection.isHolding = false;
      for (const deliver of held.splice(0)) {
        deliver();
      }
    },
    loseHeldAndDisconnect: async () => {
      connection.isHolding = false;
      held.length = 0;
      await connection.disconnect();
    },
  };
}
