import { JSDOM } from "jsdom";

const waitingFrames: Array<() => void> = [];
const animationFrames = new Map<number, FrameRequestCallback>();
let lastAnimationFrame = 0;

async function installDom() {
  const { window: page } = new JSDOM("<!doctype html><body></body>", {
    url: "http://localhost/",
    beforeParse(page) {
      page.requestAnimationFrame = (frame: FrameRequestCallback) => {
        lastAnimationFrame += 1;
        animationFrames.set(lastAnimationFrame, frame);
        return lastAnimationFrame;
      };
      page.cancelAnimationFrame = (handle: number) => animationFrames.delete(handle);
    },
  });
  // why: sockets dispatch the runtime's own events, so jsdom's Event classes must not replace them.
  const replaced = new Set([
    "navigator",
    "AbortController",
    "AbortSignal",
    "localStorage",
    "sessionStorage",
  ]);
  for (const name of Object.getOwnPropertyNames(page)) {
    if (!(name in globalThis) || replaced.has(name)) {
      Object.defineProperty(globalThis, name, {
        configurable: true,
        writable: true,
        value: Reflect.get(page, name),
      });
    }
  }
  Object.defineProperty(globalThis, "window", { configurable: true, value: page });
  // why: jsdom finishes loading in tasks of its own. They must not mix with React's below.
  await new Promise((resolve) => page.addEventListener("load", resolve, { once: true }));
}

async function loadReactWithHeldRendering() {
  const { setImmediate: runSoon } = globalThis;
  Object.assign(globalThis, {
    setImmediate: (frame: () => void) => {
      waitingFrames.push(frame);
    },
  });
  await import("react-dom/client");
  Object.assign(globalThis, { setImmediate: runSoon });
}

await installDom();
Element.prototype.getAnimations ??= () => [];
await loadReactWithHeldRendering();
const { MotionGlobalConfig } = await import("motion/react");
MotionGlobalConfig.skipAnimations = true;

export const heldRendering = {
  isWaiting: () => waitingFrames.length > 0,
  runNext: () => waitingFrames.shift()?.(),
  runAnimationFrames: () => {
    const frames = [...animationFrames.values()];
    animationFrames.clear();
    frames.forEach((frame) => frame(performance.now()));
  },
};
