// The payment-ledger page's compute thread. It owns the world state: the SEM-10 bytes returned by
// the Hirsel-compiled compute.wasm. Every action and every read below is a call into that module.
// Running it here keeps the page's animation thread free while the module decodes the state.
import {load} from './wasm/index.js';

const LIMITS = {bytes: 4194304n, steps: 10000000n};
const MUTATIONS = new Set(['submit_transfer', 'drop_reply_and_retry', 'move_shard', 'send_stale_write',
  'kill_host', 'spill_cold_tier', 'burst_transfers', 'step_tick']);
const REPLIES = new Set(['submit_transfer', 'drop_reply_and_retry', 'send_stale_write', 'burst_transfers']);

let browser = null;
let state = null;
// A mirror of the module's packet list: only packets the module has not yet reported are read.
let packets = [];
let stats = {ms: 0, calls: 0};

function call(name, ...args) {
  const started = performance.now();
  const outcome = browser[name](...args, LIMITS);
  stats.ms += performance.now() - started;
  stats.calls += 1;
  if (outcome.tag !== 'Returned') throw new Error(`${name}: ${outcome.tag} ${JSON.stringify(outcome, (_, v) => typeof v === 'bigint' ? String(v) : v)}`);
  return outcome.value;
}

// After a mutation, read the packets it appended. Only step_tick drops packets: those three ticks old.
function freshPackets(stepped) {
  const view = call('overview', state);
  let base = packets.length;
  if (stepped) {
    packets = packets.filter(p => view.tick - p.born < 3n);
    base = packets.length;
  }
  if (view.packets < base) {
    packets = [];
    base = 0;
  }
  const fresh = [];
  for (let i = base; i < view.packets; i++) {
    const p = call('packet_at', state, i);
    packets.push(p);
    fresh.push(p);
  }
  return {view, fresh};
}

function snapshot(view) {
  const merchants = [];
  for (let i = 0; i < view.merchants; i++) merchants.push(call('merchant', state, i));
  return {
    overview: view,
    merchants,
    conservation: call('conservation', state),
    reply: call('last_reply', state),
    bytes: state.byteLength,
  };
}

function run(ops) {
  stats = {ms: 0, calls: 0};
  const steps = [];
  let view = null;
  for (const [name, ...args] of ops) {
    if (name === 'init_world') {
      state = call('init_world', ...args);
      packets = [];
      steps.push({name, args, fresh: [], reply: {tag: 'NoReply'}});
      view = null;
      continue;
    }
    if (!MUTATIONS.has(name)) throw new Error(`unknown action ${name}`);
    state = call(name, state, ...args);
    const read = freshPackets(name === 'step_tick');
    view = read.view;
    const reply = REPLIES.has(name) ? call('last_reply', state) : null;
    steps.push({name, args, fresh: read.fresh, reply});
  }
  if (view === null) view = call('overview', state);
  return {steps, ...snapshot(view), wasm: stats};
}

self.onmessage = ({data}) => {
  if (data.kind !== 'run') return;
  try {
    self.postMessage({kind: 'state', id: data.id, ...run(data.ops)});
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
    self.postMessage({
      kind: 'ready',
      size: bytes.byteLength,
      imports: WebAssembly.Module.imports(module).length,
      exports: Object.keys(browser).length,
      loadMs: performance.now() - started,
    });
  } catch (error) {
    self.postMessage({kind: 'fatal', message: String(error && error.message || error)});
  }
})();
