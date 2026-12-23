import { ENGINE_WASM_BASE64 } from "./_generated/wasm";

const INITIAL_RESPONSE_BYTES = 64 * 1024;

type EngineExports = {
  memory: WebAssembly.Memory;
  allocate: (bytes: number) => number;
  release: (pointer: number, bytes: number) => void;
  respond: (request: number, requestBytes: number, response: number, capacity: number) => number;
};

function decodeBase64(encoded: string) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function requireFunction(exports: WebAssembly.Exports, name: string) {
  const exported = exports[name];
  if (typeof exported !== "function") {
    throw new Error(`Flip-x engine does not export ${name}`);
  }
  return (...args: number[]) => Number(Reflect.apply(exported, undefined, args));
}

function instantiate(): EngineExports {
  const module = new WebAssembly.Module(decodeBase64(ENGINE_WASM_BASE64));
  const { exports } = new WebAssembly.Instance(module);
  if (!(exports.memory instanceof WebAssembly.Memory)) {
    throw new Error("Flip-x engine does not export memory");
  }
  requireFunction(exports, "__wasm_call_ctors")();
  const allocate = requireFunction(exports, "blood_alloc");
  const release = requireFunction(exports, "blood_free");
  return {
    memory: exports.memory,
    allocate: (bytes) => {
      const pointer = allocate(bytes, 16) >>> 0;
      if (pointer === 0) throw new Error(`Flip-x engine could not allocate ${bytes} bytes`);
      return pointer;
    },
    release,
    respond: requireFunction(exports, "flipx_engine"),
  };
}

function exchange(engine: EngineExports, request: Uint8Array) {
  const requestPointer = engine.allocate(request.length);
  let capacity = INITIAL_RESPONSE_BYTES;
  for (;;) {
    const responsePointer = engine.allocate(capacity);
    new Uint8Array(engine.memory.buffer).set(request, requestPointer);
    const length = engine.respond(requestPointer, request.length, responsePointer, capacity);
    if (length <= capacity) {
      const response = new Uint8Array(engine.memory.buffer).slice(
        responsePointer,
        responsePointer + length,
      );
      engine.release(responsePointer, capacity);
      engine.release(requestPointer, request.length);
      return response;
    }
    engine.release(responsePointer, capacity);
    capacity = length;
  }
}

let loaded: EngineExports | null = null;

export function callEngine(request: unknown): unknown {
  const engine = loaded ?? instantiate();
  loaded = null;
  const response = exchange(engine, new TextEncoder().encode(JSON.stringify(request)));
  loaded = engine;
  return JSON.parse(new TextDecoder().decode(response));
}
