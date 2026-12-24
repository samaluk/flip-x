import { JSDOM } from "jsdom";

const waitingFrames: Array<() => void> = [];
const animationFrames = new Map<number, FrameRequestCallback>();
let lastAnimationFrame = 0;

function installDom() {
  if (typeof window !== "undefined") {
    return;
  }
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
  const replaced = new Set([
    "navigator",
    "Event",
    "EventTarget",
    "CustomEvent",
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

installDom();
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
