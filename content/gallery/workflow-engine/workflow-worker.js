// The workflow-engine page's compute thread. It owns the world: the opaque state bytes returned by
// the Hirsel-compiled compute.wasm. Every action and every read is a call into that module; this
// file only serializes the calls and keeps the last state the module returned.
import {load} from './wasm/index.js';

const LIMITS = {bytes: 8388608n, steps: 100000000n};
const FAULTS = new Set(['crash_psp', 'poison_analytics', 'deliver_stale_webhook', 'burst_six', 'change_payload_on_replay']);

let browser = null;
let state = null;
let stats = {ms: 0, calls: 0};

function call(name, ...args) {
  const started = performance.now();
  const outcome = browser[name](...args, LIMITS);
  stats.ms += performance.now() - started;
  stats.calls += 1;
  if (outcome.tag !== 'Returned') {
    throw new Error(`${name}: ${outcome.tag} ${JSON.stringify(outcome, (_, v) => typeof v === 'bigint' ? String(v) : v)}`);
  }
  return outcome.value;
}

function read() {
  return {view: call('stage_view', state), audit: call('audit', state), bytes: state.byteLength};
}

// One action, then one read. A failed call keeps the last state the module returned.
function act(kind, name) {
  stats = {ms: 0, calls: 0};
  const before = state;
  try {
    if (kind === 'reset') state = call('init_world');
    else if (kind === 'step') state = call('step_tick', state);
    else if (kind === 'fault' && FAULTS.has(name)) state = call(name, state);
    else if (kind === 'redrive') {
      // The expected generation comes from the analytics row the module reports now.
      const job = call('stage_view', state).jobs.find(j => j.job.targets.some(t => t.name === 'analytics'));
      const row = job && job.job.targets.find(t => t.name === 'analytics');
      if (!row) throw new Error('redrive_analytics: no analytics row in the current view');
      state = call('redrive_analytics', state, row.generation);
    } else if (kind !== 'read') throw new Error(`unknown action ${kind}`);
    return {...read(), wasm: stats};
  } catch (error) {
    state = before;
    throw error;
  }
}

self.onmessage = ({data}) => {
  if (data.kind !== 'act') return;
  try {
    self.postMessage({kind: 'state', id: data.id, ...act(data.action, data.name)});
  } catch (error) {
    self.postMessage({kind: 'error', id: data.id, message: String(error && error.message || error)});
  }
};

(async () => {
  try {
    const started = performance.now();
    const response = await fetch(new URL('./wasm/compute.wasm', import.meta.url));
    if (!response.ok) throw new Error(`compute.wasm: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    // load() checks the SDK's pinned SHA-256, the export set and that the module imports nothing.
    browser = (await load(bytes)).call.browser;
    const module = await WebAssembly.compile(bytes);
    state = call('init_world');
    self.postMessage({
      kind: 'ready',
      size: bytes.byteLength,
      imports: WebAssembly.Module.imports(module).length,
      exports: Object.keys(browser).length,
      loadMs: performance.now() - started,
      ...read(),
    });
  } catch (error) {
    self.postMessage({kind: 'fatal', message: String(error && error.message || error)});
  }
})();
