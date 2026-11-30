// The JS playground's compute thread. It loads compute.wasm, the hirsel-lang/js VM compiled to
// wasm32 by `hirsel sdk ts`, and runs call.js.evaluate for each request. A run is one synchronous
// call into the module, so it lives here and never blocks the page; the page can terminate this
// worker at any time. Rebuild the module and SDK with tools/js_playground_sdk.sh.
import {load} from './wasm/index.js';

// Bounds the VM itself enforces (js.hirsel, valid_limits); the page never asks for more.
const FIXED = {
  source_bytes: 8192n, calls: 0, wire_bytes: 16384n, result_bytes: 16384n,
  log_bytes: 8192n, log_count: 64, diagnostic_bytes: 4096n, diagnostic_frames: 12,
};

let js = null;
const text = new TextDecoder();
const plain = v => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? String(x) : x)));
const some = o => (o && o.tag === 'Some' ? o.value : null);

function run({source, cell, invocation}) {
  const limits = {
    ...FIXED,
    steps: BigInt(cell.steps),
    charged_bytes: BigInt(cell.charged_bytes),
    depth: cell.depth,
    diagnostic_frames: Math.min(12, cell.depth),
  };
  const host = {steps: BigInt(invocation.steps), bytes: BigInt(invocation.bytes)};
  const started = performance.now();
  const outcome = js.evaluate(source, limits, host);
  const ms = performance.now() - started;
  if (outcome.tag !== 'Returned') return {ms, host: plain(outcome)};
  const cellOutcome = outcome.value;
  const json = some(cellOutcome.value_json);
  const error = some(cellOutcome.error);
  return {
    ms,
    value: json ? text.decode(json) : null,
    logs: cellOutcome.logs,
    error: error && {
      kind: error.kind.tag, name: error.name, message: error.message,
      limit: some(error.limit) && some(error.limit).tag,
      site: plain(some(error.site)), stack: plain(error.stack),
    },
    usage: plain(cellOutcome.usage),
    truncation: cellOutcome.truncation,
  };
}

self.onmessage = ({data}) => {
  if (data.kind !== 'run' || !js) return;
  try {
    self.postMessage({kind: 'result', id: data.id, ...run(data)});
  } catch (error) {
    self.postMessage({kind: 'fault', id: data.id, message: String(error && error.message || error)});
  }
};

(async () => {
  try {
    const started = performance.now();
    const response = await fetch(new URL('./wasm/compute.wasm', import.meta.url));
    if (!response.ok) throw new Error(`compute.wasm: HTTP ${response.status}`);
    // Stream the body so the page can show progress against the module's known size.
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0, lastPost = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (received - lastPost > 262144) { lastPost = received; self.postMessage({kind: 'progress', received}); }
    }
    const bytes = new Uint8Array(received);
    let at = 0;
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
    self.postMessage({kind: 'progress', received, compiling: true});
    // load() checks the SDK's pinned SHA-256 and the compute ABI exports, and refuses a module
    // that imports anything, so a loaded module has no host capability at all.
    js = (await load(bytes)).call.js;
    self.postMessage({kind: 'ready', size: received, imports: 0, loadMs: performance.now() - started});
  } catch (error) {
    self.postMessage({kind: 'fatal', message: String(error && error.message || error)});
  }
})();
