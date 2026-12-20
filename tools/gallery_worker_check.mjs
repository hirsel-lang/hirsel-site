#!/usr/bin/env node
// Runs the two gallery Wasm workers and the Gallery journal's worker exactly as a browser would: the served worker script, the
// served SDK loader and the served compute.wasm, driven through the worker's own message protocol.
// It checks what each stage exists to show, from values derived by hand, not from earlier runs:
//
//   payment-ledger   init_world(0) gives six merchants 10,000 cash and 5,000 clearing (90,000).
//                    A 250 cash->reserve transfer whose reply is lost and retried with the same
//                    request id posts once: posting #0, M0 posted 0 -> 1, cash 9,750, reserve 250,
//                    and the retry is Replayed. Changing the amount under the same id is refused
//                    (a BusinessRefusal(ConflictingPayload) packet) and moves nothing. The same tape run twice gives the
//                    same balances and receipts.
//   workflow-engine  the worker reaches ready with order 41 admitted; one step advances the tick
//                    and changes the view; the crash fault never applies a second charge.
//
//   home-stage       the Gallery journal's worker (examples/home-stage): seed 42 cut at byte 191 of
//                    the 258-byte atomic frame at segment offset 263. The naive writer posts the payment
//                    twice (receipt ordinal 0 then 1, invariant broken); Hirsel posts it once (0
//                    then 0, held). Both cuts must equal receipts/seed-42.json, which the journal page
//                    prints without script. The busy loop stops with OutOfTime at 1,000 steps and
//                    a follow-up query still reads one posting. CAP-1 is the committed receipt.
//
// It also holds the page's displayed size, SHA-256 and SDK entry count to the served bytes.
//
// Usage: gallery_worker_check.mjs --site DIR      (a built _site directory)
//        gallery_worker_check.mjs --base URL      (a deployed site; also checks the served pages)
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const GALLERIES = [
  {slug: 'payment-ledger', worker: 'ledger-worker.js', entries: 19},
  {slug: 'workflow-engine', worker: 'workflow-worker.js', entries: 10},
];
const SDK = ['index.js', 'codec.js', 'compute.wasm'];

const args = process.argv.slice(2);
const mode = args[0];
const where = args[1];
if (!['--site', '--base'].includes(mode) || !where) {
  console.error('usage: gallery_worker_check.mjs --site DIR | --base URL');
  process.exit(2);
}
const base = mode === '--base' ? where.replace(/\/$/, '') : null;

const big = (_, v) => (typeof v === 'bigint' ? `${v}n` : v instanceof Uint8Array ? Buffer.from(v).toString('hex') : v);
const show = v => JSON.stringify(v, big);
const failures = [];
function check(ok, what) {
  if (!ok) failures.push(what);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  return ok;
}

async function fetchBytes(url) {
  const r = await fetch(url, {headers: {'User-Agent': 'Hirsel-Site-Deploy/1', 'Cache-Control': 'no-cache'}});
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

// Stage one gallery's served files in a directory of their own, as an ES module package.
async function stage(g) {
  const dir = mkdtempSync(join(tmpdir(), `gallery-${g.slug}-`));
  mkdirSync(join(dir, 'wasm'));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}\n');
  for (const name of [g.worker, ...SDK.map(f => `wasm/${f}`)]) {
    if (base) writeFileSync(join(dir, name), await fetchBytes(`${base}/gallery/${g.slug}/${name}`));
    else copyFileSync(join(where, 'gallery', g.slug, name), join(dir, name));
  }
  return dir;
}

// A worker global scope: `self`, a file-aware fetch, and the module itself. Each start imports
// the worker under a fresh URL so it runs from the top with its own state.
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(String(input instanceof Request ? input.url : input));
  if (url.protocol !== 'file:') return realFetch(input, init);
  try {
    return Promise.resolve(new Response(readFileSync(fileURLToPath(url))));
  } catch {
    return Promise.resolve(new Response('', {status: 404}));
  }
};
let starts = 0;
async function start(dir, g) {
  const inbox = [];
  let wake = null;
  const scope = {postMessage: m => { inbox.push(structuredClone(m)); if (wake) { wake(); wake = null; } }};
  globalThis.self = scope;
  await import(`${pathToFileURL(join(dir, g.worker)).href}?start=${++starts}`);
  const next = async (ms = 20000) => {
    const deadline = Date.now() + ms;
    while (!inbox.length) {
      if (Date.now() > deadline) throw new Error(`${g.slug}: worker sent nothing in ${ms} ms`);
      await new Promise(r => { wake = r; setTimeout(r, 50); });
    }
    return inbox.shift();
  };
  let id = 0;
  const send = async msg => {
    const mine = ++id;
    scope.onmessage({data: {...msg, id: mine}});
    const reply = await next();
    if (reply.kind === 'error') throw new Error(`${g.slug}: ${reply.message}`);
    if (reply.id !== mine) throw new Error(`${g.slug}: reply ${reply.id} for request ${mine}`);
    return reply;
  };
  const ready = await next();
  return {ready, send};
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

// What the page shows about the module, from the built site data or the served HTML.
async function displayed(g) {
  if (base) {
    const html = new TextDecoder().decode(await fetchBytes(`${base}/gallery/${g.slug}/`));
    return html;
  }
  const data = JSON.parse(readFileSync(join(where, 'data', 'site-data.json'), 'utf8'));
  const page = data.gallery_pages.find(p => p.slug === g.slug);
  const entries = data.gallery_groups.flatMap(gr => gr.entries).filter(e => e.slug === g.slug);
  return JSON.stringify(page) + JSON.stringify(entries);
}

async function ledger(dir, g) {
  const {ready, send} = await start(dir, g);
  if (!check(ready.kind === 'ready', `${g.slug}: worker ready (${ready.kind}${ready.message ? `: ${ready.message}` : ''})`)) return null;
  check(ready.imports === 0, `${g.slug}: compute.wasm imports nothing (${ready.imports})`);
  check(ready.entries === g.entries, `${g.slug}: SDK exposes ${g.entries} entries (${ready.entries})`);

  const id = 10001n;
  const tape = [['init_world', 0], ['drop_reply_and_retry', id, 0, 0, 2, 250n]];
  const r = await send({kind: 'run', ops: tape});
  const m0 = r.merchants[0];
  const step = r.steps.find(s => s.name === 'drop_reply_and_retry');
  const events = step.fresh.map(p => p.event.tag);
  const reply = r.reply.tag === 'Reply' ? r.reply.value : null;
  check(r.merchants.length === 6, `${g.slug}: six merchants`);
  check(events.includes('ReplyLost') && events.includes('Replayed'),
    `${g.slug}: the reply was lost and the retry Replayed (${events.join(', ')})`);
  check(reply && reply.request.request_id === id && reply.outcome.tag === 'Posted' && reply.outcome.value === 0n,
    `${g.slug}: the retry returned request ${id}'s original receipt, posting #0 (${show(reply && reply.outcome)})`);
  check(m0.posted === 1n, `${g.slug}: M0 posted once (${m0.posted})`);
  check(r.merchants.slice(1).every(m => m.posted === 0n), `${g.slug}: no other merchant posted`);
  check(m0.cash === 9750n && m0.reserve === 250n && m0.clearing === 5000n,
    `${g.slug}: M0 cash 9,750, clearing 5,000, reserve 250 (${m0.cash}, ${m0.clearing}, ${m0.reserve})`);
  check(r.check.total === 90000n && r.check.ok && r.conservation === true && !r.failed,
    `${g.slug}: 90,000 conserved and the independent BigInt sum agrees (${r.check.total})`);

  // The same request id with a different amount: refused, nothing moves.
  const c = await send({kind: 'run', ops: [['submit_transfer', id, 0, 0, 2, 300n]]});
  // A conflict is not a receipt: the module emits a BusinessRefusal packet and keeps the old reply.
  const cstep = c.steps.find(s => s.name === 'submit_transfer');
  const refusal = cstep && cstep.fresh.map(p => p.event).find(e => e.tag === 'BusinessRefusal');
  const refused = refusal ? refusal.value : null;
  check(refused && refused.tag === 'ConflictingPayload',
    `${g.slug}: same id, different amount is refused with ConflictingPayload (${show(refused)})`);
  const n0 = c.merchants[0];
  check(n0.posted === 1n && n0.cash === 9750n && n0.reserve === 250n,
    `${g.slug}: the conflicting request moved nothing (posted ${n0.posted}, cash ${n0.cash}, reserve ${n0.reserve})`);
  check(c.check.total === 90000n && c.check.ok, `${g.slug}: still 90,000 after the refusal`);

  // Determinism: the replay tape run again from a fresh world reads back the same cut.
  const longTape = [...tape, ['submit_transfer', id, 0, 0, 2, 300n], ['step_tick'], ['kill_host', 0], ['step_tick']];
  const a = await send({kind: 'run', ops: longTape});
  const b = await send({kind: 'run', ops: longTape});
  const cut = x => show({merchants: x.merchants, overview: x.overview, reply: x.reply, check: x.check});
  check(cut(a) === cut(b), `${g.slug}: the same tape replays to the same cut`);
  return ready;
}

async function workflow(dir, g) {
  const {ready, send} = await start(dir, g);
  if (!check(ready.kind === 'ready', `${g.slug}: worker ready (${ready.kind}${ready.message ? `: ${ready.message}` : ''})`)) return null;
  check(ready.imports === 0, `${g.slug}: compute.wasm imports nothing (${ready.imports})`);
  check(ready.entries === g.entries, `${g.slug}: SDK exposes ${g.entries} entries (${ready.entries})`);
  check(ready.view && ready.view.jobs.some(j => j.id === 41n), `${g.slug}: order 41 is admitted at ready`);
  const s = await send({kind: 'act', action: 'step'});
  check(s.view.tick === ready.view.tick + 1n, `${g.slug}: one step advances the tick ${ready.view.tick} -> ${s.view.tick}`);
  check(show(s.view.jobs) !== show(ready.view.jobs), `${g.slug}: the step changed order 41's state`);
  let f = await send({kind: 'act', action: 'fault', name: 'crash_psp'});
  for (let i = 0; i < 60 && !f.view.jobs[0].status.startsWith('Completed'); i++) f = await send({kind: 'act', action: 'step'});
  const j = f.view.jobs.find(x => x.id === 41n);
  check(j.status.startsWith('Completed') && j.psp_charges === 1n && f.audit.zero_duplicate_effects === true,
    `${g.slug}: after the crash fault order 41 completes with one charge (${j.status}, ${j.psp_charges})`);
  // Determinism: replaying the same actions from reset reads back the same view.
  const tape = [['fault', 'poison_analytics'], ['step'], ['step'], ['step']];
  const replay = async () => {
    await send({kind: 'act', action: 'reset'});
    let out = null;
    for (const [action, name] of tape) out = await send({kind: 'act', action, name});
    return show({view: out.view, audit: out.audit});
  };
  check(await replay() === await replay(), `${g.slug}: the same actions replay to the same view`);
  return ready;
}

for (const g of GALLERIES) {
  console.log(`-- /gallery/${g.slug}/ from ${base || where}`);
  const dir = await stage(g);
  try {
    const wasm = readFileSync(join(dir, 'wasm', 'compute.wasm'));
    const digest = sha256(wasm);
    const loader = readFileSync(join(dir, 'wasm', 'index.js'), 'utf8');
    check(loader.includes(`artifactHash = "${digest}"`), `${g.slug}: the SDK loader pins the served compute.wasm (${digest.slice(0, 12)})`);
    let ready = null;
    try {
      ready = g.slug === 'payment-ledger' ? await ledger(dir, g) : await workflow(dir, g);
    } catch (error) {
      check(false, `${g.slug}: ${error && error.stack || error}`);
    }
    if (ready) {
      check(ready.size === wasm.byteLength, `${g.slug}: worker read ${ready.size} bytes, served ${wasm.byteLength}`);
      check(ready.sha256 === digest, `${g.slug}: worker reports the served SHA-256 (${ready.sha256 && ready.sha256.slice(0, 12)})`);
    }
    const page = await displayed(g);
    const size = wasm.byteLength.toLocaleString('en-US');
    check(page.includes(size), `${g.slug}: the page shows the served size ${size} B`);
    check(page.includes(digest), `${g.slug}: the page names the served SHA-256 ${digest.slice(0, 12)}`);
    check(page.includes(`${g.entries} SDK entries`), `${g.slug}: the page counts ${g.entries} SDK entries`);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

// ---- The Gallery journal -------------------------------------------------------------------
const HOME_STAGE = {slug: 'home-stage', worker: 'home-stage-worker.js', entries: 5};
const STAGE_FILES = ['home-stage-worker.js', 'index.js', 'codec.js', 'compute.wasm', 'metadata.json',
  'cap1-refusal.json', 'stack-collapse.json'];
const RECEIPTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'home-stage', 'receipts');

async function homeStage() {
  const g = HOME_STAGE;
  console.log(`-- /gallery/journal/ (home-stage) from ${base || where}`);
  const dir = mkdtempSync(join(tmpdir(), 'home-stage-'));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}\n');
  try {
    for (const name of STAGE_FILES) {
      if (base) writeFileSync(join(dir, name), await fetchBytes(`${base}/home-stage/${name}`));
      else copyFileSync(join(where, 'home-stage', name), join(dir, name));
    }
    const wasm = readFileSync(join(dir, 'compute.wasm'));
    const digest = sha256(wasm);
    check(readFileSync(join(dir, 'index.js'), 'utf8').includes(`artifactHash = "${digest}"`),
      `${g.slug}: the SDK loader pins the served compute.wasm (${digest.slice(0, 12)})`);
    const meta = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
    check(meta.sha256 === digest && meta.bytes === wasm.byteLength && meta.wasm_import_count === 0,
      `${g.slug}: metadata.json names the served module (${meta.bytes} B, ${meta.wasm_import_count} imports)`);
    const recorded = JSON.parse(readFileSync(join(RECEIPTS, 'seed-42.json'), 'utf8'));
    const cap1 = JSON.parse(readFileSync(join(RECEIPTS, 'cap1-refusal.json'), 'utf8'));
    const {ready, send} = await start(dir, g);
    if (check(ready.kind === 'ready', `${g.slug}: worker ready (${ready.kind}${ready.message ? `: ${ready.message}` : ''})`)) {
      check(ready.imports === 0, `${g.slug}: compute.wasm imports nothing (${ready.imports})`);
      check(ready.entries === g.entries, `${g.slug}: SDK exposes ${g.entries} entries (${ready.entries})`);
      check(ready.bytes === wasm.byteLength, `${g.slug}: worker read ${ready.bytes} bytes, served ${wasm.byteLength}`);
      check(ready.sha256 === digest, `${g.slug}: worker reports the served SHA-256 (${ready.sha256 && ready.sha256.slice(0, 12)})`);
      const fields = c => show({mode: c.mode, step_count: c.step_count, segment_offset: c.segment_offset,
        frame_offset: c.frame_offset, frame_bytes: c.frame_bytes, original: c.original, retry: c.retry,
        posting_count: c.posting_count, from_balance: c.from_balance, to_balance: c.to_balance,
        discrepancy: c.discrepancy, invariant_held: c.invariant_held});
      for (const mode of ['naive', 'hirsel']) {
        const full = (await send({kind: 'finish_write', seed: 42, mode})).result;
        check(full.frame_offset === full.frame_bytes && full.invariant_held &&
          full.posting_count === 1 && full.from_balance === 750 && full.to_balance === 750 &&
          full.original.ordinal === full.retry.ordinal, mode + ': a complete write survives retry exactly once');
      }
      const cuts = {};
      for (const mode of ['naive', 'hirsel']) {
        const c = (await send({kind: 'cut_power', seed: 42, mode})).result;
        cuts[mode] = c;
        const want = recorded.cuts.find(x => x.mode === mode);
        check(fields(c) === fields(want), `${g.slug}: the live ${mode} cut equals receipts/seed-42.json (${fields(c)})`);
        check(c.frame_offset > 0 && c.frame_offset < c.frame_bytes && c.segment_offset === 72 + c.frame_offset,
          `${g.slug}: ${mode} power cut at byte ${c.frame_offset} of ${c.frame_bytes} at offset ${c.segment_offset}`);
      }
      check(cuts.naive.frame_bytes !== cuts.hirsel.frame_bytes,
        `${g.slug}: naive cuts its separate receipt frame (${cuts.naive.frame_bytes} B), Hirsel cuts its atomic post frame (${cuts.hirsel.frame_bytes} B)`);
      check(Number(cuts.naive.posting_count) === 2 && cuts.naive.retry.ordinal === '1' &&
        cuts.naive.from_balance === 500 && cuts.naive.to_balance === 1000 && cuts.naive.invariant_held === false,
        `${g.slug}: naive posts the retried transfer twice and breaks balances (500 / 1,000, invariant broken)`);
      check(Number(cuts.hirsel.posting_count) === 1 && cuts.hirsel.retry.ordinal === cuts.hirsel.original.ordinal &&
        cuts.hirsel.from_balance === 750 && cuts.hirsel.to_balance === 750 && cuts.hirsel.invariant_held === true,
        `${g.slug}: Hirsel discards the torn frame, commits once on retry (750 / 750, invariant held)`);
      const loop = (await send({kind: 'attack_fence', attack: 'infinite_loop'})).result;
      check(loop.fault === 'OutOfTime' && loop.step_count === 1000, `${g.slug}: the busy loop stops with OutOfTime at 1,000 steps (${loop.fault}, ${loop.step_count})`);
      check(Number(loop.query.posting_count) === 1 && loop.query.invariant_held === true,
        `${g.slug}: a follow-up query after the loop still reads one posting`);
      const q = (await send({kind: 'query'})).result;
      check(fields(q) === fields(cuts.hirsel), `${g.slug}: the machine is unchanged by the fence`);
      const net = (await send({kind: 'attack_fence', attack: 'cap1'})).result;
      check(net.receipt.stderr === cap1.stderr && net.receipt.exit_code === 2, `${g.slug}: CAP-1 serves the committed refusal`);
    }
    // The page's receipt bar and the stage's worker link.
    let page;
    if (base) page = new TextDecoder().decode(await fetchBytes(`${base}/gallery/journal/`));
    else page = JSON.stringify(JSON.parse(readFileSync(join(where, 'data', 'site-data.json'), 'utf8')).home.stage);
    const size = wasm.byteLength.toLocaleString('en-US');
    check(page.includes(size), `${g.slug}: the page shows the served size ${size} B`);
    check(page.includes(digest), `${g.slug}: the page names the served SHA-256 ${digest.slice(0, 12)}`);
    if (base) {
      const worker = /data-worker="([^"]+)"/.exec(page);
      check(worker && worker[1].startsWith('/home-stage/home-stage-worker.js?v='), `${g.slug}: the page names its versioned worker`);
      for (const cut of recorded.cuts) {
        check(page.includes(`byte ${cut.frame_offset} of ${cut.frame_bytes} at offset ${cut.segment_offset}`),
          `${g.slug}: the no-JS table prints the recorded ${cut.mode} cut`);
      }
      check(page.includes('INVARIANT BROKEN') && page.includes('INVARIANT HELD'), `${g.slug}: the no-JS table prints both verdicts`);
    }
  } catch (error) {
    check(false, `${g.slug}: ${error && error.stack || error}`);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}
await homeStage();

if (failures.length) {
  console.error(`gallery_worker_check: ${failures.length} failure(s)`);
  process.exit(1);
}
console.log('gallery_worker_check: both gallery workers and the Gallery journal load, act and replay');
process.exit(0);
