/* eslint-disable @typescript-eslint/no-explicit-any */
let cached: Promise<any> | undefined;

async function load(): Promise<any> {
  let m: any;
  // a web worker has no window either, but takes the browser path
  if (typeof window === 'undefined' && !('WorkerGlobalScope' in globalThis)) {
    // Node: the module namespace is itself thenable and breaks import(); require() avoids that.
    const { createRequire } = await import('node:module');
    m = createRequire(import.meta.url)('@techstark/opencv-js');
  } else {
    m = (await import('./opencv-module')).default;
  }
  // m is an emscripten thenable that resolves to the ready runtime (resolved object itself has no `then`)
  return new Promise((resolve, reject) => {
    if (typeof m.then === 'function') m.then((cv: any) => resolve(cv), reject);
    else if (m.Mat) resolve(m);
    else m.onRuntimeInitialized = () => resolve(m);
  });
}

export function loadOpenCV(): Promise<any> {
  return (cached ??= load());
}
