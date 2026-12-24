// Workers refuse to compile WebAssembly at run time, so the bundler ships the module compiled.
import engine from "./_generated/flipx.wasm";

export function compiledEngine() {
  return engine;
}
