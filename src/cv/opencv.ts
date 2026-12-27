/* eslint-disable @typescript-eslint/no-explicit-any */
let cached: Promise<any> | undefined;

async function load(): Promise<any> {
  let m: any;
  if (typeof window === 'undefined') {
    // Node: the module namespace is itself thenable and breaks import(); require() avoids that.
    const { createRequire } = await import('node:module');
    m = createRequire(import.meta.url)('@techstark/opencv-js');
  } else {
    const ns: any = await import('@techstark/opencv-js');
    m = ns.default ?? ns;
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
