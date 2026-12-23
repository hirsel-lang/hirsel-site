// The Gallery journal's worker: the examples/home-stage SDK and compute.wasm, and the results the
// build recorded, all served from /home-stage/ by tools/gallery. Message protocol:
//   -> {id, kind: 'cut', byte, mode: 'hirsel' | 'naive'}   <- the recorded result of that cut
//   -> {id, kind: 'attack_fence', attack: 'infinite_loop' | 'cap1'}
//   <- {kind: 'ready', bytes, imports, entries, sha256} | {kind: 'fatal', message}
//   <- {kind: 'result', id, result} | {kind: 'error', id, message}
import {load} from './index.js';

// The build keys every hop of this chain by one content digest (this module's own `?v=`).
const version = new URL(import.meta.url).search;
const limits = {bytes: 4_000_000n, steps: 2_000_000n};
let binding, writers, refusal, ready = false;

async function asset(name) {
  const response = await fetch(new URL(name + version, import.meta.url));
  if (!response.ok) throw new Error(name + ' HTTP ' + response.status);
  return response;
}
function recordedCut(byte, mode) {
  const writer = writers.find(w => w.mode === mode);
  if (!writer) throw new Error('mode must be naive or hirsel');
  if (!Number.isInteger(byte) || byte < 0) throw new Error('byte must be a whole number');
  // A write shorter than the chosen byte had finished before the cut.
  const at = Math.min(byte, writer.bytes);
  const cut = writer.cuts[at];
  return {mode, byte: at, bytes: writer.bytes, ...cut,
    held: cut.postings === 1 && cut.from_balance === 750 && cut.to_balance === 750};
}
function runLoop() {
  const outcome = binding.call.modules.browser.entries.infinite_loop(limits);
  if (outcome.tag !== 'Returned') throw new Error('SDK ' + outcome.tag);
  if (outcome.value.tag !== 'Error') throw new Error('busy loop returned');
  return Number(outcome.value.value);
}
function dispatch(data) {
  switch (data.kind) {
    case 'cut': return recordedCut(data.byte, data.mode);
    case 'attack_fence': {
      if (data.attack === 'cap1') return refusal;
      if (data.attack !== 'infinite_loop') throw new Error('unknown fence attack');
      // The second call shows that the module still answers after the first was stopped.
      return {fault: 'OutOfTime', step_count: runLoop(), again: runLoop()};
    }
    default: throw new Error('unknown request kind');
  }
}
self.onmessage = ({data}) => {
  try {
    if (!ready) throw new Error('stage is not ready');
    self.postMessage({kind: 'result', id: data.id, result: dispatch(data)});
  } catch (error) {
    self.postMessage({kind: 'error', id: data?.id, message: error.message});
  }
};

try {
  const [wasm, meta, cap, recorded] = await Promise.all(['compute.wasm', 'metadata.json',
    'cap1-refusal.json', 'cuts.json'].map(asset));
  const bytes = new Uint8Array(await wasm.arrayBuffer());
  const metadata = await meta.json();
  refusal = await cap.json();
  ({writers} = await recorded.json());
  binding = await load(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const sha256 = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
  const imports = WebAssembly.Module.imports(await WebAssembly.compile(bytes)).length;
  const names = Object.keys(binding.call.modules.browser.entries);
  if (sha256 !== metadata.sha256 || bytes.length !== metadata.bytes || imports !== 0 ||
      imports !== metadata.wasm_import_count || names.length !== metadata.sdk_entry_count ||
      names.sort().join() !== [...metadata.entries].sort().join()) throw new Error('metadata mismatch');
  ready = true;
  self.postMessage({kind: 'ready', sha256, bytes: bytes.length, imports, entries: names.length});
} catch (error) {
  self.postMessage({kind: 'fatal', message: error.message});
}
