// A static import executes before the candidate's dependencies initialize.
Object.defineProperty(globalThis, "WebAssembly", { value: undefined });
