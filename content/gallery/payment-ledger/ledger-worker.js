// The payment-ledger page's compute thread. It owns the world state: the SEM-10 bytes returned by
// the Hirsel-compiled compute.wasm. Every action and every read below is a call into that module.
// Running it here keeps the page's animation thread free while the module decodes the state.
import {load} from './wasm/index.js';

const LIMITS = {bytes: 4194304n, steps: 10000000n};
const TOTAL = 90000n;
const MUTATIONS = new Set(['submit_transfer', 'drop_reply_and_retry', 'move_shard', 'send_stale_write',
  'kill_host', 'spill_cold_tier', 'burst_transfers', 'step_tick', 'submit_split', 'drop_next_phase_reply']);
const REPLIES = new Set(['submit_transfer', 'drop_reply_and_retry', 'send_stale_write', 'burst_transfers']);

let browser = null;
let state = null;
// The split the page is following. order_status traps on an unknown order, so it is read only after
// submit_split has admitted it.
let order = null;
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

function readOrder() {
  if (order === null) return null;
  const status = call('order_status', state, order);
  const legs = [];
  for (let i = 0; i < status.legs; i++) legs.push(call('leg_at', state, order, i));
  return {id: order, status, legs};
}

// The page's own conservation check, independent of conservation(state): add the 18 account
// balances and work out the units in flight from the legs, in BigInt, then compare both with
// money_totals. A debit leg holds its amount while Prepared and has sent it once Committed; a
// committed credit has received it. A prepared credit only reserves room.
function verify(merchants, split) {
  let spendable = 0n;
  for (const m of merchants) spendable += m.cash + m.clearing + m.reserve;
  let held = 0n, outgoing = 0n, incoming = 0n;
  for (const leg of split ? split.legs : []) {
    const st = leg.participant_state.tag === 'Some' ? leg.participant_state.value.tag : null;
    if (leg.terms.side.tag === 'Debit' && st === 'Prepared') held += leg.terms.amount;
    if (st === 'Committed') {
      if (leg.terms.side.tag === 'Debit') outgoing += leg.terms.amount;
      else incoming += leg.terms.amount;
    }
  }
  const inFlight = held + outgoing - incoming;
  const money = call('money_totals', state);
  const agrees = money.spendable === spendable && money.in_flight === inFlight && money.held === held
    && money.outgoing === outgoing && money.incoming === incoming;
  return {spendable, held, inFlight, total: spendable + inFlight, money, agrees, ok: agrees && spendable + inFlight === TOTAL};
}

function readAll(view) {
  const merchants = [];
  for (let i = 0; i < view.merchants; i++) merchants.push(call('merchant', state, i));
  const split = readOrder();
  return {merchants, split, check: verify(merchants, split)};
}

function run(ops) {
  stats = {ms: 0, calls: 0};
  const steps = [];
  let view = null, read = null, checks = 0, failed = null;
  for (const [name, ...args] of ops) {
    if (name === 'init_world') {
      state = call('init_world', ...args);
      packets = [];
      order = null;
      steps.push({name, args, fresh: [], reply: {tag: 'NoReply'}});
      view = null;
      read = null;
      continue;
    }
    if (!MUTATIONS.has(name)) throw new Error(`unknown action ${name}`);
    state = call(name, state, ...args);
    if (name === 'submit_split') order = args[0];
    const fresh = freshPackets(name === 'step_tick');
    view = fresh.view;
    const reply = REPLIES.has(name) ? call('last_reply', state) : null;
    steps.push({name, args, fresh: fresh.fresh, reply});
    // Every mutation is checked, not only the last one of an action.
    read = readAll(view);
    checks += 1;
    if (!read.check.ok && failed === null) failed = {name, check: read.check};
  }
  if (view === null) view = call('overview', state);
  if (read === null) read = readAll(view);
  return {
    steps, overview: view, ...read, checks, failed,
    conservation: call('conservation', state),
    reply: call('last_reply', state),
    bytes: state.byteLength,
    wasm: stats,
  };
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
    // The generated SDK names each entry by its module path: browser.hirsel's functions.
    browser = (await load(bytes)).call.modules.browser.entries;
    const module = await WebAssembly.compile(bytes);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    self.postMessage({
      kind: 'ready',
      size: bytes.byteLength,
      sha256: Array.from(digest, b => b.toString(16).padStart(2, '0')).join(''),
      imports: WebAssembly.Module.imports(module).length,
      entries: Object.keys(browser).length,
      loadMs: performance.now() - started,
    });
  } catch (error) {
    self.postMessage({kind: 'fatal', message: String(error && error.message || error)});
  }
})();
