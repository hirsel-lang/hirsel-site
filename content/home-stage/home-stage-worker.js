// The homepage stage worker: the examples/home-stage SDK and compute.wasm, served from
// /home-stage/ by tools/site_data.py. Message protocol (one live machine per worker; a cut
// replaces it, fence attacks and queries keep it):
//   -> {id, kind: 'cut_power', seed, mode: 'hirsel' | 'naive'}   <- cut report
//   -> {id, kind: 'query'}                                       <- cut report of the live machine
//   -> {id, kind: 'attack_fence', attack: 'infinite_loop' | 'cap1'}
//   -> {id, kind: 'collapse_stack'}
//   <- {kind: 'ready', bytes, imports, entries, sha256} | {kind: 'fatal', message}
//   <- {kind: 'result', id, action, result} | {kind: 'error', id, message}
import {load} from './index.js';

// The build keys every hop of this chain by one content digest (this module's own `?v=`).
const version = new URL(import.meta.url).search;
const limits = {bytes: 4_000_000n, steps: 2_000_000n};
const stepCache = new Map();
let binding, machine, cut, refusal, stack;

async function asset(name) {
  const response = await fetch(new URL(name + version, import.meta.url));
  if (!response.ok) throw new Error(name + ' HTTP ' + response.status);
  return response;
}
function returned(outcome) {
  if (outcome.tag !== 'Returned') throw new Error('SDK ' + outcome.tag);
  return outcome.value;
}
function state() {
  const report = returned(machine.view.modules.browser.entries.query(limits));
  const receipt = r => ({request: r.request, ordinal: String(r.ordinal), amount: Number(r.amount)});
  return {
    ...cut,
    ...report,
    from_balance: Number(report.from_balance),
    to_balance: Number(report.to_balance),
    original: receipt(report.original),
    retry: receipt(report.retry),
  };
}
function measureSteps(seed, mode, complete) {
  const key = `${seed}:${mode}:${complete}`;
  if (stepCache.has(key)) return stepCache.get(key);
  const args = [seed, mode === 'naive', complete];
  const replay = binding.call.modules.browser.entries.metered_replay;
  const fits = steps => returned(replay(...args, BigInt(steps), limits)).tag === 'Some';
  // The least inner step budget that reopens, retries and queries this case, by bisection.
  let lo = 0, hi = 1_000_000;
  if (!fits(hi)) throw new Error('replay exceeded measurement limit');
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) hi = mid;
    else lo = mid + 1;
  }
  stepCache.set(key, lo);
  return lo;
}
function openMachine(seed, mode, measure, complete = false) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('seed must be a uint32');
  if (mode !== 'naive' && mode !== 'hirsel') throw new Error('mode must be naive or hirsel');
  const step_count = measure ? measureSteps(seed, mode, complete) : 0;
  const next = returned(binding.open.modules.browser.entries.open(seed, mode === 'naive', complete, limits));
  machine?.close();
  machine = next;
  cut = {seed, mode, step_count, execution: 'wasm_store_journal_replay'};
  return state();
}
function dispatch(data) {
  switch (data.kind) {
    case 'cut_power': return openMachine(data.seed ?? 42, data.mode ?? 'hirsel', true);
    case 'finish_write': return openMachine(data.seed ?? 42, data.mode ?? 'hirsel', true, true);
    case 'query': return state();
    case 'attack_fence': {
      if (data.attack === 'cap1') return {execution: 'recorded_compiler_check', receipt: refusal};
      if (data.attack !== 'infinite_loop') throw new Error('unknown fence attack');
      const result = returned(machine.view.modules.browser.entries.infinite_loop(limits));
      if (result.tag !== 'Error') throw new Error('busy loop returned');
      return {execution: 'live_wasm', fault: 'OutOfTime', step_count: Number(result.value), query: state()};
    }
    case 'collapse_stack': return stack;
    default: throw new Error('unknown request kind');
  }
}
self.onmessage = ({data}) => {
  try {
    if (!machine) throw new Error('stage is not ready');
    self.postMessage({kind: 'result', id: data.id, action: data.kind, result: dispatch(data)});
  } catch (error) {
    self.postMessage({kind: 'error', id: data?.id, message: error.message});
  }
};

try {
  const [wasm, meta, cap, map] = await Promise.all(['compute.wasm', 'metadata.json',
    'cap1-refusal.json', 'stack-collapse.json'].map(asset));
  const bytes = new Uint8Array(await wasm.arrayBuffer());
  const metadata = await meta.json();
  [refusal, stack] = await Promise.all([cap.json(), map.json()]);
  binding = await load(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const sha256 = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
  const imports = WebAssembly.Module.imports(await WebAssembly.compile(bytes)).length;
  // Open the default machine directly on startup without running 20x step-bisection replays.
  openMachine(42, 'hirsel', false);
  const names = [binding.call, binding.open, machine.view].flatMap(role => Object.keys(role.modules.browser.entries));
  if (sha256 !== metadata.sha256 || bytes.length !== metadata.bytes || imports !== 0 ||
      imports !== metadata.wasm_import_count || names.length !== metadata.sdk_entry_count ||
      names.sort().join() !== [...metadata.entries].sort().join()) throw new Error('metadata mismatch');
  self.postMessage({kind: 'ready', sha256, bytes: bytes.length, imports, entries: names.length});
} catch (error) {
  machine?.close();
  machine = null;
  self.postMessage({kind: 'fatal', message: error.message});
}
