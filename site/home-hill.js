// Keep links to runs shared before the experiment moved into the Gallery.
if (new URLSearchParams(location.search).has('replay') ||
    ['#stage', '#atkCut', '#stageSrc', '#ledger', '#hero', '#workbench'].includes(location.hash)) {
  location.replace('/gallery/journal/' + location.search + location.hash);
}

/* ---------- content ---------- */
const TRAILS = {
  stack: ['handler', 'places', 'store', 'reactive', 'durable', 'packing', 'fleet', 'simulation', 'packages'],
  language: ['safe', 'parallel', 'memory', 'bounded', 'deterministic', 'authority', 'local', 'fast'],
};
const ENTRY = { stack: TRAILS.stack[0], language: TRAILS.language[0] };
const TNAME = { stack: 'Stack', language: 'Language' };
const VIEWS = ['hill', ...TRAILS.stack, ...TRAILS.language];
const trailOf = v => TRAILS.stack.includes(v) ? 'stack' : TRAILS.language.includes(v) ? 'language' : null;
const otherTrail = t => t === 'stack' ? 'language' : 'stack';
/* where a view stands on the hill: the language walks east of the cover, the stack walks west */
const PAN = v => { const t = trailOf(v); return !t ? 0 : t === 'language' ? TRAILS.language.indexOf(v) + 1 : -(TRAILS.stack.indexOf(v) + 1); };
/* One meaning folded into Deterministic; old links land there. A bare stop name is that stop. */
const ALIAS = { meaning: 'deterministic' };
function viewOfHash(h) {
  const m = /^(stack|language)\/([a-z]+)$/.exec(h);
  if (m) return TRAILS[m[1]].includes(m[2]) ? m[2] : null;
  const v = ALIAS[h] || h;
  return trailOf(v) ? v : null;
}
/* each stop: [its name, its line, its words]. Words are one paragraph, or a lead and labelled halves. */
const COPY = {
  hill: ['The hill', '', ''],
  handler: ['Handler', 'One call carries one value.',
    'This function takes an unsigned integer and returns it. It has no Store handle or host capability. The next stop registers this same function as a compute entry.'],
  places: ['Place', 'Give the call a gate.',
    'One app can use many Places, for example one per team. Each Place has its own Store, one writer and one commit history. Runner registers the functions callers can use. This compute call gets `65536` bytes and `1000` steps. Other calls can query the Store or commit changes.'],
  store: ['Store', 'The tables live in the program.',
    'A Place declares its tables in code. Here the key and the stored value are both unsigned integers. Declaring a table returns a handle, and a transaction reads and writes through it. A Tiered collection can be larger than RAM: its sealed pages live in packs, and RAM holds a bounded cache.'],
  reactive: ['Reactive', 'Follow the rows you asked for.',
    'Two subscribers watch the same query over the whole `leases` table. Runner shares the view between them. Once a commit is durable, both get the changed rows. Runner reruns the query only if the commit touched a key the query read.'],
  durable: ['Durable', 'The reply waits for the commit.',
    'When a transaction commits to a Store on disk, Runner holds the reply until that commit is durable. After a crash, the reopened Store has every commit whose reply was sent. It may also have a later commit that became durable before its reply left.'],
  packing: ['Packing', 'Several Places can share one process.',
    'One host process can run several Places, spread over helper units; a new Place goes to the helper with the most room. A pack host can also install compiled Hirsel code while it runs, and matching Places share one installed image. Each Place keeps its own bindings, limits and grants. Every Place in a pool must have the same owner. Different owners run in separate processes.'],
  fleet: ['Fleet', 'The route follows the holder.',
    'Fleet is self-hosted. You choose the hosts. To move a Place backed by a shared bucket, the controller records a permit. The destination claims the next epoch in the Store. That fences out the old writer, even if its host is silent. The new host finishes takeover before it serves requests.'],
  simulation: ['Simulation', 'Walk the same failure twice.',
    'A test can run on virtual capabilities driven by one seed. The Store crash simulator kills the process or cuts power mid-run, reopens the Store, and checks what survived against a reference model written from the spec. A power cut keeps the synced bytes and a seed-chosen part of the rest. By default, `hirsel fleet sim` runs with 50 simulated hosts.'],
  packages: ['Packages', 'Check the bytes before they travel.',
    'A published library is named by the SHA-256 root of its contents. Fetch checks the downloaded bytes against that root, and `hirsel.lock` records it. Each dependency row also sets a ceiling: the kinds of capability that package may reach. Leave the list out and the ceiling is empty. A library that reaches past its ceiling is refused, even when its bytes match.'],
  safe: ['Safe', 'Nothing is left lying on the hill.',
    'An accepted program has no undefined behavior, no data races, no use after free and no leaked resources. Values are freed at a known point, with no garbage collector. One exception: native code called through Foreign is trusted, which means Hirsel does not check it. The guarantees hold only while that code keeps its contract.'],
  parallel: ['Parallel', 'Every task keeps to its own ground.',
    'Tasks share no mutable memory. A value reaches another task only by moving through a spawn, a channel, a connection or a join. The only shared memory is immutable: `Arc` within a unit, `Shared` between units. For a separate memory budget, `task.spawn_unit` runs the work in its own unit, and a `List` or `String` crosses as a copy.'],
  memory: ['Memory', 'The type decides who frees.',
    'A value of an ordinary type has one owner and is freed when that owner leaves scope. Data that dies together goes in a `region` and is freed in one step. `Columns[T]`, `Inline[T, N]` and `Simd[T, N]` fix the layout exactly. A local move transfers ownership without copying the payload. Lists and strings cross unit boundaries by copying their contents.'],
  bounded: ['Bounded', 'A full budget refuses the next byte.',
    'A `bound bytes` block reserves memory up front. If that fails, it returns `Error(Capacity)`. An allocation that exceeds the limit inside the block raises a failure. You can catch it with `isolate`. If it escapes `main`, the run ends. A `bound steps` block catches its own step exhaustion and returns `Error(OutOfTime)`.'],
  deterministic: ['Deterministic', 'One run, every time.',
    ['Given the same outside inputs and limits, every run of one build behaves identically, down to the step count and the allocation that runs out of memory. Two kinds of run fall outside: one whose program reaches native Foreign code, and one that a run stop ends (stack exhaustion, a deadlock, the host out of memory).',
      ['replay', 'On main, replay a closed simulation with `--sim-replay`. The v0.5.2-pre toolchain also supports recording host calls and replaying them offline.'],
      ['simulate', 'Give a test virtual capabilities from `std.sim` (clock, network, disk, S3), inject crashes and power cuts, and run it over many seeds with `hirsel test --all --sim --seeds 64` on main.']]],
  authority: ['Explicit authority', 'Only a sheep handed the key goes through the gate.',
    'Files, network, clocks, randomness, environment variables, tasks, secrets and native code are reached only through capability parameters, starting at `main`. On Linux a `Dir` cannot resolve a path outside itself (`openat2` with `RESOLVE_BENEATH`). `Net` connects and listens only where its grant allows. A `Secret` can be used, but no operation returns its bytes. A run missing a grant does not start: it exits 103 and names each missing parameter. A dependency stays inside the ceiling its row sets.'],
  local: ['Content-addressed code', 'A name can stay. The code can change.',
    'Checking a body reads only that body and the signatures it names, so Hirsel reuses a body’s check when nothing it read has changed. Each function also has a revision: a digest of its checked code and the code it reaches. Edit a callee and the caller’s revision changes, though its name and signature do not. Edit a comment and no revision changes.'],
  fast: ['Fast', 'One body rechecked. Thirty-two bytes compared at once.',
    ['On main, Direct compiles both development and release builds. Each profile has its own cache identity.',
      ['run', 'The standard library’s byte search compares 32 bytes in one vector operation and turns the matches into a bit mask.'],
      ['build', 'After an edit to the body of `twice`, `hirsel check` rechecked one definition. Run again with no edit, it rechecked none.']]],
};
/* a stop read two ways: the first reading is the stop's own; a second has its own code, and may
   have its own line and words. Each entry: [the label on its switch, the key of its code]. */
const SUB = {
  packing: [['Helper choice', 'packing'], ['Packed code', 'packing_load']],
  local: [['Check', 'local'], ['Revision', 'local_rev']],
  fast: [['Run', 'fast_run'], ['Build', 'fast']],
};
const VCOPY = {
  local_rev: ['A name can stay. The code can change.',
    'Checking a body reads only that body and the signatures it names, so Hirsel reuses a body’s check when nothing it read has changed. Each function also has a revision: a digest of its checked code and the code it reaches. Edit a callee and the caller’s revision changes, though its name and signature do not. Edit a comment and no revision changes. This Store helper reads the revision of a versioned descriptor.'],
};
/* Safe's Lean proof, read in a card opened from the stop: its question, its words, the Hirsel
   function (CODE.safe_lean) and the theorem Lean checks about it */
const LEAN = ['What survives a snapshot?',
  'This is an ordinary Hirsel definition. Lean checks that any finite sequence of these snapshots preserves the projected map and its root metadata. Reference counts, capacity failures and update operations are outside the theorem.'];
const LEAN_THM = [
  [['k', 'theorem'], ' ', ['d', 'snapshot_history'], ' (m ', ['o', ':'], ' ', ['t', 'OMap'], ' K V) (history ', ['o', ':'], ' ', ['t', 'List'], ' ', ['t', 'Unit'], ') ', ['o', ':']],
  ['    history.foldl (', ['k', 'fun'], ' version _ ', ['o', '=>'], ' snapshot version) m ', ['o', '='], ' m'],
];
/* In code: each stop as real Hirsel, opened on request. The library excerpts are quoted from the
   Hirsel source exactly as printed there; the short examples are checked by `hirsel check` as shown
   (refusals explain why the checker rejects the line); the shell lines are transcripts. no: the
   line numbers (from 0) of the one refusal or failure, set in red. */
const CODE = {
  handler: { no: [], src: [
    'fn compute(take x: u64) -> Result[u64, Capacity] {',
    '    Ok(x)',
    '}'] },
  places: { no: [], src: [
    'fn generic_place[G: send](mut r: runner.Registry[G, ()]) -> Result[(), runner.RegisterError] {',
    '    runner.compute(mut r, code.describe(compute), 65536u64, 1000u64)',
    '}'] },
  store: { no: [], src: [
    'fn schema(mut d: store.Declare) -> Result[Handles, store.Error] {',
    '    let declaration: store.TableDecl[u64, u64] = store.declare_table(mut d, "items")?',
    '    Ok(Handles(table: store.finish(mut d, take declaration)?))',
    '}'] },
  reactive: { no: [], src: [
    'pub fn directory_u64_read(_tx: store.Tx, h: Handles, take _arg: ()) -> Result[runner.Answer[()],',
    '    Capacity] {',
    '    runner.table_answer("leases", h.leases, Unbounded, Unbounded)',
    '}'] },
  durable: { no: [], src: [
    'pub fn durable(mut db: Db, t: Ticket) -> Result[(), Error] waits {',
    '    let _ = durable_groups(mut db, t)?',
    '    Ok(())',
    '}'] },
  packing: { no: [], src: [
    'fn most_room(shards: List[Shard]) -> u64 {',
    '    let mut best = 0u64',
    '    for i in 1u64 .. list.len(shards) {',
    '        if shards[i].room > shards[best].room {',
    '            best = i',
    '        }',
    '    }',
    '    best',
    '}'] },
  packing_load: { no: [], src: [
    'pub fn invoke(l: Loader, key: Inline[u8,32], id: Inline[u8,32]) -> u32 {',
    '    let wide: Result[Code[fn(f64) -> f64], code.LoadError] = code.load(l, key, id)',
    '    match wide { Error(NoEntry) => {}, _ => return 0 }',
    '    let handle: Code[fn(f32) -> f32] = result.unwrap(code.load(l, key, id))',
    '    float.to_bits32(handle(2.0f32))',
    '}'] },
  fleet: { no: [], src: [
    'pub type ClaimClass: codec + key + send = Permit | Continue | Adopt',
    '',
    'pub type ClaimAuth: codec + key + send {',
    '    expect: Option[HeadPair],',
    '    attempt: Id16,',
    '    class: ClaimClass',
    '}'] },
  simulation: { no: [], src: [
    'fn sim_torn_write_keeps_none(tasks: Tasks) -> u64 waits {',
    '    let (c, _hand) = provide.clock(0, 0)',
    '    torn_write(tasks, c, 0, (99, 99), false, blocks((0x11, 0x22, 0, 0), 2), runs(None, None))',
    '}'] },
  packages: { no: [], src: [
    'pub fn library_root(expanded: Bytes) -> String {',
    '    let domain = string.as_bytes("hirsel.library-root.v1")',
    '    let mut h = std.sha256.start()',
    '    let mut len_buf: Bytes = list.with_capacity(8)',
    '    list.put_word_le(mut len_buf, list.len(domain))',
    '    std.sha256.add(mut h, len_buf, 0, 8)',
    '    std.sha256.add(mut h, domain, 0, list.len(domain))',
    '    list.clear(mut len_buf)',
    '    list.put_word_le(mut len_buf, list.len(expanded))',
    '    std.sha256.add(mut h, len_buf, 0, 8)',
    '    std.sha256.add(mut h, expanded, 0, list.len(expanded))',
    '    hash_to_hex(std.sha256.finish(h))',
    '}'] },
  safe: { no: [2], src: [
    'fn keep(take name: String) -> String {',
    '  let kept = name',
    '  name       // refused: name was moved',
    '}'] },
  safe_lean: { no: [], src: [
    'pub fn snapshot[K: ordered + shareable + send, V: shareable + send](m: OMap[K, V]) -> OMap[K, V] {',
    '    OMap(head: root(m))',
    '}'] },
  parallel: { no: [6, 7], src: [
    'fn count(ts: Tasks, take ws: List[String])',
    '    -> Task[u64] {',
    '  task.spawn(ts, bytes 4096, take ws,',
    '    fn(take w: List[String]) -> u64 {',
    '      list.len(w) })',
    '}',
    'type Job: send { seen: Rc[String] }',
    '  // refused: Rc cannot cross tasks'] },
  memory: { no: [], src: [
    'fn width(take s: String) -> u64 {',
    '  let owned = s        // moved: one owner',
    '  region r {',
    '    let t = text.copy_in(r, owned)',
    '    text.len(t)',
    '  }                    // r freed at once',
    '}'] },
  bounded: { no: [3, 11], src: [
    'fn fill() -> Result[List[u64], Capacity] {',
    '  bound bytes 64 { list.with_capacity(100) }',
    '}',
    '// isolate(fill) is Capacity, caught',
    'fn walk(n: u64) -> Result[u64, OutOfTime] {',
    '  bound steps 1000 {',
    '    let mut i: u64 = 0',
    '    while i < n { i += 1 }',
    '    i',
    '  }',
    '}',
    '// walk(5000) is Error(OutOfTime)'] },
  deterministic: { no: [], src: [
    '# v0.5.2-pre · host recording',
    '$ hirsel run app --record run.tape \\',
    '    --grant Stdout --grant Clock',
    '14915150',
    '$ hirsel tape replay app --tape run.tape',
    '$ echo $?    # 0: the same run',
    '0'] },
  authority: { no: [4], src: [
    'fn stamp(c: Clock) -> u64 {',
    '  host.mono_ns(c)',
    '}',
    'fn sneak() -> u64 {',
    '  host.mono_ns()  // refused: missing Clock parameter',
    '}'] },
  local: { no: [5], src: [
    'fn twice(n: u64) -> u64 { n + n }',
    'fn quad(n: u32) -> u64 {',
    '  twice(n)    // reads twice\'s signature only',
    '}',
    '$ hirsel check',
    'main.hirsel:3:9-10: LANG-11 expected `u64`, found `u32`'] },
  local_rev: { no: [], src: [
    'pub fn declaration_revision[F](versioned: bool, f: StaticFn[F]) -> Result[Bytes, types.Failure] {',
    '    if versioned {',
    '        let Some(hash) = code.revision(f) else {',
    '            return Error(Missing("revision"))',
    '        }',
    '        return types.copied(hash)',
    '    }',
    '    Ok(list.new())',
    '}'] },
  fast_run: { no: [], src: [
    'fn byte_mask32(block: Simd[u8, 32], v0: Simd[u8, 32], v1: Simd[u8, 32], v2: Simd[u8, 32], v3: Simd[',
    '    u8, 32], multi: bool) -> u64 {',
    '    let first_match = simd.eq(block, v0)',
    '    if multi {',
    '        simd.bitmask(first_match | other_byte_matches(block, v1, v2, v3))',
    '    } else {',
    '        simd.bitmask(first_match)',
    '    }',
    '}'] },
  fast: { no: [], src: [
    '$ # edit the body of twice; quad calls it',
    '$ hirsel check --json | jq .rechecked',
    '1',
    '$ # undo the edit',
    '$ hirsel check --json | jq .rechecked',
    '0'] },
};
/* a line over a snippet where it needs one, and where each library excerpt lives in the public source */
const CCAP = {
  fleet: 'A move uses a Permit claim with the expected epoch and holder',
  packing: 'How the in-process host chooses a helper',
  packing_load: 'Packed code: Hirsel source inside a native loader test',
  safe_lean: 'The Hirsel function',
  fast: 'One measured edit, cached',
};
const SRC_AT = 'https://github.com/hirsel-lang/hirsel/blob/0b45392e4db0c2e9f97f91c2d76c6bdabf21f6b5/';
const SRC = {
  handler: [['Hirsel source', 'crates/hirsel-pack/tests/pack_export_abi/mixed_place/main.hirsel#L14']],
  places: [['Hirsel source', 'crates/hirsel-pack/tests/pack_export_abi/mixed_place/main.hirsel#L98']],
  store: [['Hirsel source', 'crates/hirsel-pack/tests/pack_export_abi/mixed_place/main.hirsel#L85']],
  reactive: [['Hirsel source', 'core/programs/fleet/directory_place.hirsel#L48']],
  durable: [['Hirsel source', 'core/programs/store/store.hirsel#L891']],
  packing: [['Hirsel source', 'core/programs/platform/local-shards.hirsel#L148']],
  packing_load: [['Native test with Hirsel source', 'crates/hirsel-pack/tests/pack_export_abi/slot_laws.rs#L590']],
  fleet: [['Hirsel source', 'https://github.com/hirsel-lang/hirsel/blob/a9fd57dc319fd78a72a9532b839b7e275a744d6b/core/programs/fleet_kernel/types.hirsel#L89-L100']],
  simulation: [['Hirsel source', 'core/std/tests/served_dir.hirsel#L360']],
  packages: [['Hirsel source', 'core/programs/registry/pending.hirsel#L105']],
  safe_lean: [['Hirsel source', 'core/std/omap.hirsel#L76'], ['Lean theorem', 'tools/lean/OMapProofs.lean#L22']],
  local_rev: [['Hirsel source', 'core/programs/store/store-declare.hirsel#L46']],
  fast_run: [['Hirsel source', 'core/std/list.hirsel#L99']],
};
/* the stops whose scene answers a control: [its label, its action, a switch (stays pressed)] */
const ACTS = {
  handler: [['Call', 'call']],
  store: [['Tiered', 'tiered', true]],
  reactive: [['Change a row', 'change']],
  durable: [['Cut power', 'cut']],
  packing: [['Add a Place', 'add']],
  fleet: [['Move Place A', 'move']],
  simulation: [['Replay cut', 'replay']],
  packages: [['Edit a comment', 'comment', true], ['Exceed ceiling', 'ceiling', true]],
  safe: [['Lean proof', 'lean']],
  local_rev: [['Edit callee', 'callee'], ['Edit comment', 'comment']],
};
/* which reading of a stop is open; and the key its words, code and controls are filed under */
const SUBV = {};
const variants = v => SUB[v] ? SUB[v].map(x => x[1]) : [v];
const vkey = v => SUB[v] ? SUB[v][SUBV[v] || 0][1] : v;
/* what each control has done, filed under the key of the reading it belongs to: ticks on the scene
   clock at which it was pressed. Entering a stop starts it afresh. */
const ST = {};
const stOf = k => ST[k] || (ST[k] = {});
/* CODE_HL: precomputed highlight ranges from the Hirsel editor grammar. */
const CODE_HL = {
  handler: [
    [[0,2,'k'],[3,7,'d'],[10,1,'o'],[11,4,'k'],[17,1,'o'],[19,3,'t'],[22,1,'o'],[24,2,'o'],[27,6,'t'],[33,1,'o'],[34,3,'t'],[37,1,'o'],[39,8,'t'],[47,1,'o'],[49,1,'o']],
    [[6,1,'o'],[8,1,'o']],
    [[0,1,'o']],
  ],
  places: [
    [[0,2,'k'],[3,13,'d'],[16,1,'o'],[18,1,'o'],[20,4,'t'],[24,1,'o'],[25,1,'o'],[26,3,'k'],[31,1,'o'],[33,6,'t'],[39,1,'o'],[40,8,'t'],[48,1,'o'],[49,1,'t'],[50,1,'o'],[52,1,'o'],[53,1,'o'],[54,1,'o'],[55,1,'o'],[57,2,'o'],[60,6,'t'],[66,1,'o'],[67,1,'o'],[68,1,'o'],[69,1,'o'],[71,6,'t'],[77,1,'o'],[78,13,'t'],[91,1,'o'],[93,1,'o']],
    [[10,1,'o'],[18,1,'o'],[19,3,'k'],[24,1,'o'],[30,1,'o'],[39,1,'o'],[47,1,'o'],[48,1,'o'],[50,8,'v'],[58,1,'o'],[60,7,'v'],[67,1,'o']],
    [[0,1,'o']],
  ],
  store: [
    [[0,2,'k'],[3,6,'d'],[9,1,'o'],[10,3,'k'],[15,1,'o'],[17,5,'t'],[22,1,'o'],[23,7,'t'],[30,1,'o'],[32,2,'o'],[35,6,'t'],[41,1,'o'],[42,7,'t'],[49,1,'o'],[51,5,'t'],[56,1,'o'],[57,5,'t'],[62,1,'o'],[64,1,'o']],
    [[4,3,'k'],[13,1,'o'],[15,3,'t'],[18,1,'o'],[19,5,'t'],[24,1,'o'],[25,5,'t'],[30,1,'o'],[31,3,'t'],[34,1,'o'],[36,1,'o'],[41,1,'o'],[47,1,'o'],[50,1,'o'],[51,1,'o']],
    [[4,3,'k'],[20,1,'o'],[27,1,'o'],[41,1,'o'],[42,3,'k'],[47,1,'o'],[49,7,'v'],[56,1,'o'],[61,1,'o'],[67,1,'o'],[75,1,'o'],[76,1,'o'],[77,1,'o'],[84,1,'o'],[85,1,'o']],
    [[6,1,'o'],[14,1,'o'],[20,1,'o'],[27,1,'o'],[34,1,'o'],[35,3,'k'],[40,1,'o'],[42,4,'k'],[58,1,'o'],[59,1,'o'],[60,1,'o'],[61,1,'o']],
    [[0,1,'o']],
  ],
  reactive: [
    [[0,3,'k'],[4,2,'k'],[7,18,'d'],[25,1,'o'],[29,1,'o'],[31,5,'t'],[36,1,'o'],[37,2,'t'],[39,1,'o'],[42,1,'o'],[44,7,'t'],[51,1,'o'],[53,4,'k'],[62,1,'o'],[64,1,'o'],[65,1,'o'],[66,1,'o'],[68,2,'o'],[71,6,'t'],[77,1,'o'],[78,6,'t'],[84,1,'o'],[85,6,'t'],[91,1,'o'],[92,1,'o'],[93,1,'o'],[94,1,'o'],[95,1,'o']],
    [[4,8,'t'],[12,1,'o'],[14,1,'o']],
    [[10,1,'o'],[23,1,'o'],[24,8,'v'],[32,1,'o'],[35,1,'o'],[42,1,'o'],[53,1,'o'],[64,1,'o']],
    [[0,1,'o']],
  ],
  durable: [
    [[0,3,'k'],[4,2,'k'],[7,7,'d'],[14,1,'o'],[15,3,'k'],[21,1,'o'],[23,2,'t'],[25,1,'o'],[28,1,'o'],[30,6,'t'],[36,1,'o'],[38,2,'o'],[41,6,'t'],[47,1,'o'],[48,1,'o'],[49,1,'o'],[50,1,'o'],[52,5,'t'],[57,1,'o'],[59,5,'k'],[65,1,'o']],
    [[4,3,'k'],[10,1,'o'],[26,1,'o'],[27,3,'k'],[33,1,'o'],[36,1,'o'],[37,1,'o']],
    [[6,1,'o'],[7,1,'o'],[8,1,'o'],[9,1,'o']],
    [[0,1,'o']],
  ],
  packing: [
    [[0,2,'k'],[3,9,'d'],[12,1,'o'],[19,1,'o'],[21,4,'t'],[25,1,'o'],[26,5,'t'],[31,1,'o'],[32,1,'o'],[34,2,'o'],[37,3,'t'],[41,1,'o']],
    [[4,3,'k'],[8,3,'k'],[17,1,'o'],[19,4,'v']],
    [[4,3,'k'],[10,2,'k'],[13,4,'v'],[18,2,'o'],[25,1,'o'],[29,1,'o'],[36,1,'o'],[38,1,'o']],
    [[8,2,'k'],[17,1,'o'],[19,1,'o'],[20,1,'o'],[26,1,'o'],[34,1,'o'],[39,1,'o'],[40,1,'o'],[46,1,'o']],
    [[17,1,'o']],
    [[8,1,'o']],
    [[4,1,'o']],
    [],
    [[0,1,'o']],
  ],
  packing_load: [
    [[0,3,'k'],[4,2,'k'],[7,6,'d'],[13,1,'o'],[15,1,'o'],[17,6,'t'],[23,1,'o'],[28,1,'o'],[30,6,'t'],[36,1,'o'],[37,2,'t'],[39,1,'o'],[40,2,'v'],[42,1,'o'],[43,1,'o'],[47,1,'o'],[49,6,'t'],[55,1,'o'],[56,2,'t'],[58,1,'o'],[59,2,'v'],[61,1,'o'],[62,1,'o'],[64,2,'o'],[67,3,'t'],[71,1,'o']],
    [[4,3,'k'],[12,1,'o'],[14,6,'t'],[20,1,'o'],[21,4,'t'],[25,1,'o'],[26,2,'k'],[28,1,'o'],[29,3,'t'],[32,1,'o'],[34,2,'o'],[37,3,'t'],[40,1,'o'],[41,1,'o'],[43,4,'t'],[47,1,'o'],[48,9,'t'],[57,1,'o'],[59,1,'o'],[65,1,'o'],[70,1,'o'],[72,1,'o'],[77,1,'o'],[81,1,'o']],
    [[4,5,'k'],[15,1,'o'],[17,5,'t'],[22,1,'o'],[30,1,'o'],[32,2,'o'],[35,1,'o'],[36,1,'o'],[37,1,'o'],[41,2,'o'],[44,6,'k'],[51,1,'v'],[53,1,'o']],
    [[4,3,'k'],[14,1,'o'],[16,4,'t'],[20,1,'o'],[21,2,'k'],[23,1,'o'],[24,3,'t'],[27,1,'o'],[29,2,'o'],[32,3,'t'],[35,1,'o'],[37,1,'o'],[45,1,'o'],[52,1,'o'],[57,1,'o'],[62,1,'o'],[64,1,'o'],[69,1,'o'],[73,1,'o'],[74,1,'o']],
    [[9,1,'o'],[19,1,'o'],[26,1,'o'],[27,6,'v'],[33,1,'o'],[34,1,'o']],
    [[0,1,'o']],
  ],
  fleet: [
    [[0,3,'k'],[4,4,'k'],[9,10,'d'],[19,1,'o'],[21,5,'t'],[27,1,'o'],[29,3,'t'],[33,1,'o'],[35,4,'t'],[40,1,'o'],[42,6,'t'],[49,1,'o'],[51,8,'t'],[60,1,'o'],[62,5,'t']],
    [],
    [[0,3,'k'],[4,4,'k'],[9,9,'d'],[18,1,'o'],[20,5,'t'],[26,1,'o'],[28,3,'t'],[32,1,'o'],[34,4,'t'],[39,1,'o']],
    [[10,1,'o'],[12,6,'t'],[18,1,'o'],[19,8,'t'],[27,1,'o'],[28,1,'o']],
    [[11,1,'o'],[13,4,'t'],[17,1,'o']],
    [[9,1,'o'],[11,10,'t']],
    [[0,1,'o']],
  ],
  simulation: [
    [[0,2,'k'],[3,25,'d'],[28,1,'o'],[34,1,'o'],[36,5,'t'],[41,1,'o'],[43,2,'o'],[46,3,'t'],[50,5,'k'],[56,1,'o']],
    [[4,3,'k'],[8,1,'o'],[10,1,'o'],[17,1,'o'],[19,1,'o'],[28,1,'o'],[34,1,'o'],[35,1,'v'],[36,1,'o'],[38,1,'v'],[39,1,'o']],
    [[14,1,'o'],[20,1,'o'],[23,1,'o'],[25,1,'v'],[26,1,'o'],[28,1,'o'],[29,2,'v'],[31,1,'o'],[33,2,'v'],[35,1,'o'],[36,1,'o'],[38,5,'v'],[43,1,'o'],[51,1,'o'],[52,1,'o'],[53,4,'v'],[57,1,'o'],[59,4,'v'],[63,1,'o'],[65,1,'v'],[66,1,'o'],[68,1,'v'],[69,1,'o'],[70,1,'o'],[72,1,'v'],[73,1,'o'],[74,1,'o'],[80,1,'o'],[85,1,'o'],[91,1,'o'],[92,1,'o']],
    [[0,1,'o']],
  ],
  packages: [
    [[0,3,'k'],[4,2,'k'],[7,12,'d'],[19,1,'o'],[28,1,'o'],[30,5,'t'],[35,1,'o'],[37,2,'o'],[40,6,'t'],[47,1,'o']],
    [[4,3,'k'],[15,1,'o'],[23,1,'o'],[32,1,'o'],[33,24,'v'],[57,1,'o']],
    [[4,3,'k'],[8,3,'k'],[14,1,'o'],[19,1,'o'],[26,1,'o'],[32,1,'o'],[33,1,'o']],
    [[4,3,'k'],[8,3,'k'],[19,1,'o'],[21,5,'t'],[27,1,'o'],[33,1,'o'],[47,1,'o'],[48,1,'v'],[49,1,'o']],
    [[8,1,'o'],[20,1,'o'],[21,3,'k'],[32,1,'o'],[38,1,'o'],[42,1,'o'],[49,1,'o'],[50,1,'o']],
    [[7,1,'o'],[14,1,'o'],[18,1,'o'],[19,3,'k'],[24,1,'o'],[33,1,'o'],[35,1,'v'],[36,1,'o'],[38,1,'v'],[39,1,'o']],
    [[7,1,'o'],[14,1,'o'],[18,1,'o'],[19,3,'k'],[24,1,'o'],[32,1,'o'],[34,1,'v'],[35,1,'o'],[41,1,'o'],[45,1,'o'],[52,1,'o'],[53,1,'o']],
    [[8,1,'o'],[14,1,'o'],[15,3,'k'],[26,1,'o']],
    [[8,1,'o'],[20,1,'o'],[21,3,'k'],[32,1,'o'],[38,1,'o'],[42,1,'o'],[51,1,'o'],[52,1,'o']],
    [[7,1,'o'],[14,1,'o'],[18,1,'o'],[19,3,'k'],[24,1,'o'],[33,1,'o'],[35,1,'v'],[36,1,'o'],[38,1,'v'],[39,1,'o']],
    [[7,1,'o'],[14,1,'o'],[18,1,'o'],[19,3,'k'],[24,1,'o'],[34,1,'o'],[36,1,'v'],[37,1,'o'],[43,1,'o'],[47,1,'o'],[56,1,'o'],[57,1,'o']],
    [[15,1,'o'],[19,1,'o'],[26,1,'o'],[33,1,'o'],[35,1,'o'],[36,1,'o']],
    [[0,1,'o']],
  ],
  safe: [
    [[0,2,'k'],[3,4,'d'],[7,1,'o'],[8,4,'k'],[17,1,'o'],[19,6,'t'],[25,1,'o'],[27,2,'o'],[30,6,'t'],[37,1,'o']],
    [[2,3,'k'],[11,1,'o']],
    [[13,26,'c']],
    [[0,1,'o']],
  ],
  safe_lean: [
    [[0,3,'k'],[4,2,'k'],[7,8,'d'],[15,1,'o'],[17,1,'o'],[19,7,'t'],[27,1,'o'],[29,9,'t'],[39,1,'o'],[41,4,'t'],[45,1,'o'],[48,1,'o'],[50,9,'t'],[60,1,'o'],[62,4,'t'],[66,1,'o'],[67,1,'o'],[69,1,'o'],[71,4,'t'],[75,1,'o'],[76,1,'t'],[77,1,'o'],[79,1,'t'],[80,1,'o'],[81,1,'o'],[83,2,'o'],[86,4,'t'],[90,1,'o'],[91,1,'t'],[92,1,'o'],[94,1,'t'],[95,1,'o'],[97,1,'o']],
    [[8,1,'o'],[13,1,'o'],[19,1,'o'],[21,1,'o'],[22,1,'o']],
    [[0,1,'o']],
  ],
  parallel: [
    [[0,2,'k'],[3,5,'d'],[8,1,'o'],[11,1,'o'],[13,5,'t'],[18,1,'o'],[20,4,'k'],[27,1,'o'],[29,4,'t'],[33,1,'o'],[34,6,'t'],[40,1,'o'],[41,1,'o']],
    [[4,2,'o'],[7,4,'t'],[11,1,'o'],[12,3,'t'],[15,1,'o'],[17,1,'o']],
    [[6,1,'o'],[12,1,'o'],[15,1,'o'],[17,5,'k'],[23,4,'v'],[27,1,'o'],[29,4,'k'],[36,1,'o']],
    [[4,2,'k'],[6,1,'o'],[7,4,'k'],[13,1,'o'],[15,4,'t'],[19,1,'o'],[20,6,'t'],[26,1,'o'],[27,1,'o'],[29,2,'o'],[32,3,'t'],[36,1,'o']],
    [[10,1,'o'],[14,1,'o'],[16,1,'o'],[18,1,'o'],[19,1,'o']],
    [[0,1,'o']],
    [[0,4,'k'],[5,3,'d'],[8,1,'o'],[10,4,'t'],[15,1,'o'],[21,1,'o'],[23,2,'t'],[25,1,'o'],[26,6,'t'],[32,1,'o'],[34,1,'o']],
    [[2,33,'c']],
  ],
  memory: [
    [[0,2,'k'],[3,5,'d'],[8,1,'o'],[9,4,'k'],[15,1,'o'],[17,6,'t'],[23,1,'o'],[25,2,'o'],[28,3,'t'],[32,1,'o']],
    [[2,3,'k'],[12,1,'o'],[23,19,'c']],
    [[2,6,'k'],[11,1,'o']],
    [[4,3,'k'],[10,1,'o'],[16,1,'o'],[24,1,'o'],[26,1,'o'],[33,1,'o']],
    [[8,1,'o'],[12,1,'o'],[14,1,'o']],
    [[2,1,'o'],[23,18,'c']],
    [[0,1,'o']],
  ],
  bounded: [
    [[0,2,'k'],[3,4,'d'],[7,1,'o'],[8,1,'o'],[10,2,'o'],[13,6,'t'],[19,1,'o'],[20,4,'t'],[24,1,'o'],[25,3,'t'],[28,1,'o'],[29,1,'o'],[31,8,'t'],[39,1,'o'],[41,1,'o']],
    [[2,5,'k'],[8,5,'k'],[14,2,'v'],[17,1,'o'],[23,1,'o'],[37,1,'o'],[38,3,'v'],[41,1,'o'],[43,1,'o']],
    [[0,1,'o']],
    [[0,36,'c']],
    [[0,2,'k'],[3,4,'d'],[7,1,'o'],[9,1,'o'],[11,3,'t'],[14,1,'o'],[16,2,'o'],[19,6,'t'],[25,1,'o'],[26,3,'t'],[29,1,'o'],[31,9,'t'],[40,1,'o'],[42,1,'o']],
    [[2,5,'k'],[8,5,'k'],[14,4,'v'],[19,1,'o']],
    [[4,3,'k'],[8,3,'k'],[13,1,'o'],[15,3,'t'],[19,1,'o'],[21,1,'v']],
    [[4,5,'k'],[12,1,'o'],[16,1,'o'],[20,2,'o'],[23,1,'v'],[25,1,'o']],
    [],
    [[2,1,'o']],
    [[0,1,'o']],
    [[0,33,'c']],
  ],
  authority: [
    [[0,2,'k'],[3,5,'d'],[8,1,'o'],[10,1,'o'],[12,5,'t'],[17,1,'o'],[19,2,'o'],[22,3,'t'],[26,1,'o']],
    [[6,1,'o'],[14,1,'o'],[16,1,'o']],
    [[0,1,'o']],
    [[0,2,'k'],[3,5,'d'],[8,1,'o'],[9,1,'o'],[11,2,'o'],[14,3,'t'],[18,1,'o']],
    [[6,1,'o'],[14,1,'o'],[15,1,'o'],[18,35,'c']],
    [[0,1,'o']],
  ],
  local: [
    [[0,2,'k'],[3,5,'d'],[8,1,'o'],[10,1,'o'],[12,3,'t'],[15,1,'o'],[17,2,'o'],[20,3,'t'],[24,1,'o'],[28,1,'o'],[32,1,'o']],
    [[0,2,'k'],[3,4,'d'],[7,1,'o'],[9,1,'o'],[11,3,'t'],[14,1,'o'],[16,2,'o'],[19,3,'t'],[23,1,'o']],
    [[7,1,'o'],[9,1,'o'],[14,31,'c']],
    [[0,1,'o']],
  ],
  local_rev: [
    [[0,3,'k'],[4,2,'k'],[7,20,'d'],[27,1,'o'],[29,1,'o'],[30,1,'o'],[40,1,'o'],[42,4,'t'],[46,1,'o'],[49,1,'o'],[51,8,'t'],[59,1,'o'],[60,1,'t'],[61,1,'o'],[62,1,'o'],[64,2,'o'],[67,6,'t'],[73,1,'o'],[74,5,'t'],[79,1,'o'],[81,5,'t'],[86,1,'o'],[87,7,'t'],[94,1,'o'],[96,1,'o']],
    [[4,2,'k'],[17,1,'o']],
    [[8,3,'k'],[12,4,'t'],[16,1,'o'],[21,1,'o'],[23,1,'o'],[29,1,'o'],[38,1,'o'],[40,1,'o'],[42,4,'k'],[47,1,'o']],
    [[12,6,'k'],[24,1,'o'],[32,1,'o'],[33,10,'v'],[43,1,'o'],[44,1,'o']],
    [[8,1,'o']],
    [[8,6,'k'],[20,1,'o'],[27,1,'o'],[32,1,'o']],
    [[4,1,'o']],
    [[6,1,'o'],[11,1,'o'],[15,1,'o'],[16,1,'o'],[17,1,'o']],
    [[0,1,'o']],
  ],
  fast_run: [
    [[0,2,'k'],[3,11,'d'],[14,1,'o'],[20,1,'o'],[22,4,'t'],[26,1,'o'],[27,2,'t'],[29,1,'o'],[31,2,'v'],[33,1,'o'],[34,1,'o'],[38,1,'o'],[40,4,'t'],[44,1,'o'],[45,2,'t'],[47,1,'o'],[49,2,'v'],[51,1,'o'],[52,1,'o'],[56,1,'o'],[58,4,'t'],[62,1,'o'],[63,2,'t'],[65,1,'o'],[67,2,'v'],[69,1,'o'],[70,1,'o'],[74,1,'o'],[76,4,'t'],[80,1,'o'],[81,2,'t'],[83,1,'o'],[85,2,'v'],[87,1,'o'],[88,1,'o'],[92,1,'o'],[94,4,'t'],[98,1,'o']],
    [[4,2,'t'],[6,1,'o'],[8,2,'v'],[10,1,'o'],[11,1,'o'],[18,1,'o'],[20,4,'t'],[24,1,'o'],[26,2,'o'],[29,3,'t'],[33,1,'o']],
    [[4,3,'k'],[20,1,'o'],[26,1,'o'],[29,1,'o'],[35,1,'o'],[39,1,'o']],
    [[4,2,'k'],[13,1,'o']],
    [[12,1,'o'],[20,1,'o'],[33,1,'o'],[53,1,'o'],[59,1,'o'],[63,1,'o'],[67,1,'o'],[71,1,'o'],[72,1,'o']],
    [[4,1,'o'],[6,4,'k'],[11,1,'o']],
    [[12,1,'o'],[20,1,'o'],[32,1,'o']],
    [[4,1,'o']],
    [[0,1,'o']],
  ],
};
/* end CODE_HL */
/* CHECKS: checked by tools/check-site; do not edit */
const CHECKS = {
  handler: {"id":"home:handler:bb861d5d","c":1,"q":"What can `compute` reach besides the value it is passed?","o":[["The Place’s Store, through Runner.","It takes no Store handle, so it holds none."],["Nothing: it takes no capability parameter.","Outside effects arrive only through capability arguments, and this function has none."],["The clock, to time itself.","Reading a clock needs a `Clock` argument."]]},
  places: {"id":"home:places:5ef9d1e0","c":0,"q":"The entry is registered with `65536` bytes and `1000` steps. A call needs more steps. What does the caller get?","o":[["A typed fault for that call.","A compute call runs under its registered bounds and returns its answer or a typed fault."],["Nothing: the Place exits.","The bounds isolate one call; they do not stop the Place."],["The answer, late: limits only warn.","The bounds are enforced on every call."]]},
  store: {"id":"home:store:b99ab887","c":2,"q":"A Tiered table grows larger than RAM. What does your code see?","o":[["`Capacity` on the next write.","Sealed pages move to packs, and RAM keeps a bounded cache."],["`None` for rows that were evicted.","An evicted page is read back from its pack."],["Nothing different.","Eviction is never visible to the program."]]},
  reactive: {"id":"home:reactive:726837fe","c":0,"q":"A commit changes a row a subscriber was sent, but no key its query read. What does Runner send?","o":[["The changed rows only.","A change inside the cover alone sends those rows and does not rerun the query."],["The whole result, after rerunning the query.","A rerun happens only when a key the query read changes."],["Nothing until the client asks again.","Subscribers are sent changes; they do not poll."]]},
  durable: {"id":"home:durable:78758a2e","c":1,"q":"Power fails after a commit is durable but before its reply leaves. After reopen, is the commit there?","o":[["No: a commit with no reply rolls back.","Durability decides survival, and the reply only reports it."],["Yes.","Every durable commit is in the recovered history, whether or not its reply was sent."],["Only if the client retries.","Recovery does not depend on the client."]]},
  packing: {"id":"home:packing:29a155f0","c":2,"q":"Two customers’ Places must run on one machine. What does the packing rule require?","o":[["One pool, with a byte limit for each.","Limits bound memory, and a pool still shares side channels."],["One pool, with code digests checked on each call.","A digest is identity, never authority."],["Separate OS processes.","A pack pool has one owner, and that is the supported security boundary."]]},
  fleet: {"id":"home:fleet:23be6f58","c":1,"q":"The Fleet control plane becomes unreachable. What do Places that are already placed do?","o":[["Stop until it returns.","Only new cross-host grants need the control plane."],["Keep serving under their durable tenure.","A holder serves from its own durable record of the head it holds."],["Elect a controller among themselves.","Fleet has no gossip mesh."]]},
  simulation: {"id":"home:simulation:a42cff72","c":0,"q":"A closed simulation fails on seed 41. What happens with the same build, settings and seed?","o":[["The same failure, step for step.","Virtual capabilities take every outside input from the seed, so one build repeats exactly."],["A different schedule each time.","The schedule is drawn from the seed and nothing else."],["Roughly the same failure, timing permitting.","Time is virtual too, so timing cannot differ."]]},
  packages: {"id":"home:packages:a2697070","c":2,"q":"A dependency’s bytes match the lock, but its code opens a socket and its row has `authority: []`. What happens?","o":[["It builds: matching bytes are enough.","The root proves which bytes they are, and the ceiling limits what they reach."],["It builds, and the connect fails at run time.","The reach is found when the workspace is checked."],["Checking refuses it.","An empty ceiling allows no capability kind, and `check` and `audit` both refuse."]]},
  safe: {"id":"home:safe:63a93679","c":0,"q":"In `keep`, why is the final `name` refused?","o":[["`name` was moved into `kept`.","After `let kept = name` the value has one owner, `kept`, and `name` is no longer available."],["A `take` parameter cannot be returned.","Returning `kept` would be accepted."],["`String` values cannot leave a function.","An owned `String` moves out freely."]]},
  parallel: {"id":"home:parallel:3f479dd6","c":2,"q":"`Job` is declared `send` and holds an `Rc[String]`. What does the checker do?","o":[["Accepts it and copies the string at spawn.","Nothing is copied implicitly to make a type sendable."],["Accepts it; a race would be caught at run time.","Data races are ruled out before the program runs."],["Refuses the type.","`Rc` is never `send`, so a `send` type cannot contain one."]]},
  memory: {"id":"home:memory:52729e7c","c":1,"q":"Suppose the `region` block returned `t` instead of `text.len(t)`. What happens?","o":[["`t` is copied out to the heap.","Nothing leaves a region by implicit copy."],["It is refused.","Region data cannot outlive its region, which is freed when the block ends."],["It works until the region’s memory is reused.","That would be use after free, which an accepted program cannot have."]]},
  bounded: {"id":"home:bounded:a1a148d1","c":1,"q":"Inside `bound bytes 64`, code asks for a 100-byte list. What happens?","o":[["The scope evaluates to `Error(Capacity)`.","The scope returns `Error` only when its own 64 bytes cannot be reserved."],["A `Capacity` failure that can be caught by `isolate`.","The allocation exceeded the bound inside the block. An uncaught failure ends the task."],["The run stops with exit 102.","`Capacity` is a failure, and a run stop is a different thing."],["The list is capped at 64 bytes.","An allocation is admitted whole or refused."]]},
  deterministic: {"id":"home:deterministic:19ee1a88","c":2,"q":"Which run falls outside the same-build determinism guarantee?","o":[["One that exhausts its byte budget.","The same allocation exceeds the budget each time. Host memory exhaustion is a separate run stop."],["One that spawns tasks.","Task scheduling is inside the guarantee."],["One whose program reaches native Foreign code.","Native code is trusted and unchecked, so the rule excludes it."]]},
  authority: {"id":"home:authority:d2153c18","c":2,"q":"`main` takes a `Clock`, and the run is started without granting one. What happens?","o":[["It starts, and clock reads return zero.","There is no stand-in capability."],["It starts, and the first clock read fails.","The check happens before any program code runs."],["It does not start: exit 103, naming `Clock`.","A run prints one line per parameter not granted and exits."]]},
  local: {"id":"home:local:42ff772f","c":1,"q":"You edit only a comment inside a function. What happens to its revision?","o":[["It changes, and so do its callers’ revisions.","A revision names checked code, and comments are not in it."],["Nothing.","Comments, layout and local names leave the revision equal."],["It changes, but callers’ revisions stay.","Neither changes."]]},
  fast: {"id":"home:fast:9bc9b9fa","c":1,"q":"You change the body of `twice` but not its signature. Which bodies does `hirsel check` recheck?","o":[["`twice` and every function that calls it.","A caller’s check reads the signature of `twice`, which did not change."],["Only `twice`.","Checking a body reads that body and the signatures it names."],["Every body in the package.","Unchanged checks are reused."]]},
};
/* end CHECKS */
/* CHECK_CORE: checked by tools/check-site; do not edit */
const CK = (() => {
  const KEY = 'hirsel.checks', subs = [];
  let mem = { marks: {}, rail: '' }, live = true;
  const read = () => {
    if (!live) return;
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
      mem = { marks: o.marks && typeof o.marks === 'object' ? o.marks : {}, rail: o.rail === 'open' || o.rail === 'closed' ? o.rail : '' };
    } catch (e) { live = false; }
  };
  const write = () => { if (!live) return; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { live = false; } };
  const edit = f => { read(); f(); write(); };
  read();
  addEventListener('storage', e => { if (e.key !== KEY && e.key !== null) return; read(); subs.forEach(f => f()); });
  /* words with `code` marks: the marked runs become <code>, the rest stays text */
  const inl = (el, s) => { el.replaceChildren(...String(s).split('`').map((t, j) => { if (!(j % 2)) return document.createTextNode(t); const c = document.createElement('code'); c.textContent = t; return c; })); return el; };
  const mk = (tag, cls, s) => { const e = document.createElement(tag); if (cls) e.className = cls; if (s != null) inl(e, s); return e; };
  const plain = s => String(s).replace(/`/g, '');
  /* the tally mark: one tick, the ink pooled where its strokes meet, pressed at a turn of its own */
  const SVG = 'http://www.w3.org/2000/svg', stamp = () => {
    const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path'), c = document.createElementNS(SVG, 'circle');
    s.setAttribute('class', 'stamp'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true');
    for (const [k, v] of [['d', 'M4.5 10.6 8.3 14.2 15.6 5.6'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2.1'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]) p.setAttribute(k, v);
    for (const [k, v] of [['cx', '8.3'], ['cy', '14.2'], ['r', '1.55'], ['fill', 'currentColor']]) c.setAttribute(k, v);
    s.append(p, c); return s;
  };
  const rot = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return (-3 - (h % 51) / 10) + 'deg'; };
  const now = el => { el.classList.remove('now'); void el.offsetWidth; el.classList.add('now'); setTimeout(() => el.classList.remove('now'), 320); };
  /* a box that scrolls its own text (the homepage slot, the docs rail card) brings the answer's
     line into view inside itself; the page never moves */
  const reveal = el => {
    for (let sc = el.parentElement; sc && sc !== document.body; sc = sc.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(sc).overflowY) || sc.scrollHeight <= sc.clientHeight) continue;
      const over = el.getBoundingClientRect().bottom - sc.getBoundingClientRect().bottom;
      if (over > 0) sc.scrollBy(0, Math.ceil(over) + 2);
      return;
    }
  };
  /* one question in a fieldset. d: {id, c, q?, o?, line?, onMark(fresh) -> line, announce(text)}.
     Without d.o the options are read from the fieldset's own list (the docs' no-JS markup). */
  function wire(fs, d) {
    if (!fs.querySelector('legend')) fs.replaceChildren(mk('legend', 'qq', d.q));
    const old = fs.querySelector('.opts'), src = old ? [...old.children].map(li => [[...li.childNodes], li.dataset.why || '']) : d.o;
    if (old) old.remove();
    fs.querySelectorAll('.ans').forEach(x => x.remove());
    const opts = mk('ol', 'opts'), r = rot(d.id), whys = src.map(x => x[1]), wrong = new Set();
    const btns = src.map(([t, why], i) => {
      const b = mk('button', 'opt'), k = mk('span', 'k', String(i + 1)), tx = mk('span', 't');
      b.type = 'button'; b.dataset.i = i; b.style.setProperty('--rot', r); b.setAttribute('aria-keyshortcuts', String(i + 1));
      k.setAttribute('aria-hidden', 'true');
      if (typeof t === 'string') inl(tx, t); else tx.append(...t);
      b.append(k, tx, mk('span', 'ck-sr st'), stamp());
      const li = document.createElement('li'); li.append(b); opts.append(li); return b;
    });
    /* everything the line can say, laid in one cell under the live one */
    const fb = mk('p', 'fb'), fbm = mk('span', 'fbm');
    const say = (el, i, line, live) => {
      el.replaceChildren(); if (i < 0) return;
      const ok = i === d.c;
      el.append(mk('b', '', ok ? 'Right.' : 'Not this one.'));
      if (whys[i]) el.append(' ', mk('span', '', whys[i]));
      if (ok && line) el.append(' ', mk('span', '', line));
      if (ok) { const a = mk(live ? 'button' : 'span', 'again', 'Ask again'); if (live) a.type = 'button'; el.append(a); }
    };
    src.forEach((_, i) => { const s = mk('span', 'fbs'); s.setAttribute('aria-hidden', 'true'); say(s, i, i === d.c ? d.line || '' : '', false); fb.append(s); });
    fb.append(fbm);
    fs.append(opts, fb);
    const paint = right => btns.forEach((b, i) => {
      const ok = right && i === d.c, no = !right && wrong.has(i), dim = right && i !== d.c;
      b.classList.toggle('ok', ok); b.classList.toggle('no', no); b.classList.toggle('dim', dim);
      if (ok || no || dim) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.querySelector('.st').textContent = ok ? ', correct' : no ? ', not this one' : '';
    });
    opts.addEventListener('click', e => {
      const b = e.target.closest('.opt'); if (!b || b.hasAttribute('aria-disabled')) return;
      const i = +b.dataset.i;
      if (i === d.c) {
        wrong.clear(); edit(() => { mem.marks[d.id] = 1; });
        const line = d.onMark ? d.onMark(true) || '' : '';
        paint(true); say(fbm, i, line, true); fb.classList.remove('no');
        if (d.announce) d.announce('Right. ' + plain(whys[i]) + (line ? ' ' + line : ''));
      } else {
        wrong.add(i); paint(false); say(fbm, i, '', true); fb.classList.add('no');
        if (d.announce) d.announce('Not this one. ' + plain(whys[i]));
      }
      now(b); now(fbm); reveal(fb);
    });
    fb.addEventListener('click', e => {
      if (!e.target.closest('button.again')) return;
      edit(() => { delete mem.marks[d.id]; });
      wrong.clear(); paint(false); say(fbm, -1); fb.classList.remove('no');
      if (d.onMark) d.onMark(false);
      btns[0].focus({ preventScroll: true });
    });
    /* answered before (this visit, an earlier one, another tab): shown as answered, without motion */
    const sync = () => {
      if (mem.marks[d.id]) { wrong.clear(); paint(true); if (!btns[d.c].classList.contains('now')) say(fbm, d.c, '', true); fb.classList.remove('no'); }
      else if (btns[d.c].classList.contains('ok')) { paint(false); say(fbm, -1); }
    };
    sync();
    return { sync };
  }
  /* 1-4 press option n of a question */
  function key(e, fs) {
    if (!fs || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !/^[1-4]$/.test(e.key)) return false;
    const b = fs.querySelectorAll('.opt')[+e.key - 1]; if (!b) return false;
    e.preventDefault(); if (fs.contains(document.activeElement)) b.focus({ preventScroll: true }); b.click(); return true;
  }
  /* marks under this page's own prefixes that no question here carries any more are dropped */
  function prune(ids) {
    const pre = id => id.slice(0, id.lastIndexOf(':') + 1), own = new Set(ids.map(pre)), keep = new Set(ids);
    let drop = false;
    for (const id in mem.marks) if (own.has(pre(id)) && !keep.has(id)) { delete mem.marks[id]; drop = true; }
    if (drop) write();
  }
  return {
    wire, key, prune, inl,
    has: id => !!mem.marks[id],
    pref: (k, v) => { if (v === undefined) return mem[k]; edit(() => { mem[k] = v; }); },
    on: f => subs.push(f),
  };
})();
/* end CHECK_CORE */

/* ---------- seeded randomness ---------- */
function mb(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hh(a, b) { let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab | 0, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15; return (x >>> 0) / 4294967296; }
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const cl01 = t => t < 0 ? 0 : t > 1 ? 1 : t;
/* a hefted sheep's grazing: pause, step to a new seeded spot inside its own diamond, pause. Pure in (key, tick). */
function graze(key, t) {
  const P = 170 + Math.floor(hh(key, 1) * 150), ph = Math.floor(hh(key, 2) * P), tt = t + ph;
  const e = Math.floor(tt / P), f = (tt % P) / P;
  const pt = k => { const a = hh(key, k * 2 + 11) * 2 - 1, b = hh(key, k * 2 + 12) * 2 - 1; return [(a + b) / 2, (a - b) / 2]; };
  const A = pt(e - 1), B = pt(e), m = f < .4 ? ease(f / .4) : 1;
  const bob = f >= .4 ? Math.max(0, Math.sin((f - .4) * 40)) * .5 : 0;
  return [lerp(A[0], B[0], m), lerp(A[1], B[1], m), B[0] >= A[0] ? 1 : -1, bob, crop(key, e, f)];
}
/* now and then, standing after a step, the sheep puts its head down to the grass: it lowers, takes
   a mouthful or two, and lifts again well before its next step. About one stand in six, seeded by
   sheep and step, so a field has only a few heads down at once. 0 is head up, 1 is down. */
function crop(key, e, f) {
  if (f < .44 || f > .97 || hh(key + e * 977, 21) > .18) return 0;
  const d = sm((f - .44) / .1) * (1 - sm((f - .87) / .1)), u = (f - .56) / .3;
  return d * (u > 0 && u < 1 ? 1 - .2 * Math.max(0, Math.sin(u * Math.PI * 4)) : 1);
}
/* 0 inside a scene's window [t0, t1) on its loop of P ticks, easing to 1 within r ticks either side:
   a sheep keeps its head up through the part it plays */
function away(t, t0, t1, P, r) {
  const u = ((t % P) + P) % P, d = u >= t0 && u < t1 ? 0 : Math.min(((t0 - u) % P + P) % P, ((u - t1) % P + P) % P);
  return sm(d / r);
}

/* ---------- drawing primitives ---------- */
function ramPath(selector) {
  const path = new Path2D();
  const projection = new DOMMatrix([.475, 0, 0, .475, 128 - 314 * .475, 241 - 555 * .475]);
  path.addPath(new Path2D(document.querySelector(selector).getAttribute('d')), projection);
  return path;
}
const MARK = ramPath('#animal'), LEAD_BODY = ramPath('#stride path:last-child'), SADDLE = ramPath('#stride path:first-child');
function drawRam(lead) {
  if (lead) { ctx.fillStyle = RED; ctx.fill(SADDLE); }
  ctx.fillStyle = INK;
  ctx.fill(lead ? LEAD_BODY : MARK);
}
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
/* the hill's tonal ramp: cream > oat > straw > peat > ink. Moss is the one quiet secondary, kept
   to grazing ground inside a wall; red stays with the one red ram and Capacity. At night (the dark
   theme) the same ramp runs the other way: a sumi sky, ridges lifting toward the near brow, chalk
   sheep, and shade that stays shade (SHADE, deepened by SHK so it still reads on dark ground). */
const PALS = {
  light: { INK: '#192522', RED: '#E43C24', BG: '#F8F6EF', GROUND: '#ECEAE1', GROUND2: '#C4BFB4', HILL: '#F8F6EF',
    OAT: '#E8E3D8', PEAT: '#67625B', PEAT_D: '#383835', MOSS: '#D0DED2', FAR: ['#E4EAE5', '#CFDAD5', '#ABBDB7'],
    FIELD: '#E5E3D9', FIELD_IN: '#F3EFE6', OFF: '#524F47', HAZE: '248,246,239', SHADE: '#35291D', SHK: 1,
    GRAIN: ['76,45,21', .016, .027, '255,255,248', .15, .22] },
  dark: { INK: '#F3F1E7', RED: '#FF6446', BG: '#14211E', GROUND: '#262924', GROUND2: '#43443C', HILL: '#14211E',
    OAT: '#383A36', PEAT: '#AEA99E', PEAT_D: '#EBE6DA', MOSS: '#2C483D', FAR: ['#1C2E29', '#293E38', '#354F48'],
    FIELD: '#2C302B', FIELD_IN: '#252623', OFF: '#C7C4BD', HAZE: '41,43,39', SHADE: '#030A10', SHK: 3.2,
    GRAIN: ['0,0,0', .08, .1, '255,240,220', .02, .03] },
};
let INK, RED, BG, GROUND, GROUND2, HILL, OAT, PEAT, PEAT_D, MOSS, FAR, FIELD, FIELD_IN, OFF, HAZE, SHADE, SHK, GRAIN;
function setPalette(t) {
  const P = PALS[t === 'dark' ? 'dark' : 'light'];
  ({ INK, RED, BG, GROUND, GROUND2, HILL, OAT, PEAT, PEAT_D, MOSS, FAR, FIELD, FIELD_IN, OFF, HAZE, SHADE, SHK, GRAIN } = P);
}
setPalette(document.documentElement.dataset.theme);
/* the ram-mark grazing: the horned head (the whole hexagon, cut from the body across the neck) comes away,
   swings forward and down and tips its nose into the grass; the body keeps its place, cut back
   a hair round the lowered head so the two never merge. Glyph units, head facing left. */
const HEAD = new Path2D("M-200,-200 L175,-200 L175,96 L64.5,150 L-200,150 Z");
const BODY = new Path2D("M-200,150 L64.5,150 L175,96 L175,-200 L500,-200 L500,500 L-200,500 Z");
const HULL = [96, 12, 149, 44, 149, 92, 104, 134, 67, 153, 60, 153, 23, 127, 23, 55], HPX = 86, HPY = 85, HANG = -.45, HDX = -50, HDY = 70;
function sheep(x, y, s, face, red, a, hd) {
  if (a <= .01) return;
  if (s > 14) { ctx.save(); ctx.globalAlpha = a * .115 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); ctx.ellipse(x + (face > 0 ? -1 : 1) * s * .02, y + s * .02, s * .4, s * .095, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y);
  const k = s / 225; ctx.scale(face > 0 ? -k : k, k); ctx.translate(-128, -236);

  if (!(hd > .005)) { drawRam(red); ctx.restore(); return; }
  const c = Math.cos(HANG * hd), sn = Math.sin(HANG * hd), ox = HPX + HDX * hd, oy = HPY + HDY * hd;
  /* a tuft under the muzzle as it comes down */
  if (s > 14 && hd > .3) {
    ctx.save(); ctx.globalAlpha = a * .5 * sm((hd - .3) / .5); ctx.strokeStyle = PEAT_D; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(6, 236); ctx.lineTo(-2, 222); ctx.moveTo(16, 236); ctx.lineTo(16, 218); ctx.moveTo(26, 236); ctx.lineTo(34, 224); ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.beginPath(); ctx.rect(-300, -300, 900, 900);
  for (let j = 0; j < HULL.length; j += 2) { const u = HULL[j] - HPX, v = HULL[j + 1] - HPY, X = ox + u * c - v * sn, Y = oy + u * sn + v * c; if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
  ctx.closePath(); ctx.clip('evenodd'); ctx.clip(BODY); drawRam(red); ctx.restore();
  ctx.transform(c, sn, -sn, c, ox - HPX * c + HPY * sn, oy - HPX * sn - HPY * c); ctx.clip(HEAD); ctx.fillStyle=INK; ctx.fill(LEAD_BODY);
  ctx.restore();
}
function dia(x, y, hw, hh2) { ctx.beginPath(); ctx.moveTo(x, y - hh2); ctx.lineTo(x + hw, y); ctx.lineTo(x, y + hh2); ctx.lineTo(x - hw, y); ctx.closePath(); }
function fillDia(x, y, hw, hh2, col, a) { ctx.globalAlpha = a; ctx.fillStyle = col; dia(x, y, hw, hh2); ctx.fill(); ctx.globalAlpha = 1; }
/* a grazing patch: flat cream diamond with a hair of shade along its two lower edges */
function patch(x, y, hw, hh2, a, col) {
  if (a <= .01) return;
  ctx.save(); ctx.globalAlpha = a * .07 * SHK; ctx.fillStyle = SHADE; dia(x, y + 1.6, hw, hh2); ctx.fill(); ctx.restore();
  fillDia(x, y, hw, hh2, col || GROUND, a);
}
/* every in-scene callout: small type set straight on the ground, cut out of whatever lies under
   it by a cream halo, and, where it names a thing, a short hairline pinned to that thing with a
   dot. o: { align, size, col (red only for Capacity), to: [x, y] pin, sub: second line, subA } */
function note(txt, x, y, a, o) {
  if (a <= .01) return;
  o = o || {};
  const size = Math.max(MOB && W < 375 ? 10.5 : STACK ? 12 : 13, o.size || (MOB ? 12 : 14)), align = o.align || 'center', col = o.col || INK;
  const f1 = '600 ' + size + 'px Geist, system-ui, sans-serif', f2 = '500 ' + Math.max(MOB ? 11 : 12, size - 1.5) + 'px Geist, system-ui, sans-serif';
  ctx.save(); ctx.font = f1; const w = ctx.measureText(txt).width;
  if (o.to) {
    const ex = align === 'left' ? x - 5 : align === 'right' ? x + 5 : x, ey = align === 'center' ? (o.to[1] > y ? y + (o.sub ? size * 1.75 + 3 : size * .75) : y - size * .75) : y;
    ctx.globalAlpha = a * .7; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(o.to[0], o.to[1]); ctx.stroke();
    ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(o.to[0], o.to[1], 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const halo = (t, yy, al) => { ctx.globalAlpha = al; ctx.strokeStyle = BG; ctx.lineWidth = 5; ctx.strokeText(t, x, yy); };
  halo(txt, y, a * .92); ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillText(txt, x, y);
  if (o.sub && (o.subA ?? 1) > .01) {
    const sy = y + size + 3, sa = a * (o.subA ?? 1); ctx.font = f2;
    halo(o.sub, sy, sa * .92); ctx.globalAlpha = sa * .9; ctx.fillStyle = INK; ctx.fillText(o.sub, x, sy);
  }
  ctx.restore(); ctx.globalAlpha = 1;
  return w;
}
function dashed(pts, a, quad) {
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.setLineDash([3, 5]); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  if (quad) ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.restore();
}
const qpt = (p, c, q, t) => [(1 - t) * (1 - t) * p[0] + 2 * (1 - t) * t * c[0] + t * t * q[0], (1 - t) * (1 - t) * p[1] + 2 * (1 - t) * t * c[1] + t * t * q[1]];
function token(x, y, a, col) { fillDia(x, y, 6.5, 6.5, col || INK, a); ctx.save(); ctx.globalAlpha = a * .35; ctx.strokeStyle = col || INK; ctx.lineWidth = 1; dia(x, y, 11, 11); ctx.stroke(); ctx.restore(); }

/* a dry-stone wall from A to B: a hair of shade along its foot, then a run of small stones
   of uneven height. k scales the stones (nearer walls are bigger), seed keeps the run fixed. */
function wallStones(A, B, k, seed) {
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(len / (3.4 * k))), out = [];
  for (let j = 0; j < n; j++) {
    const f = (j + .5) / n, x = lerp(A[0], B[0], f), y = lerp(A[1], B[1], f), h = (1.9 + hh(seed + j, 31) * 1.7) * k, w = 2.5 * k;
    out.push([x - w / 2, y - h + (hh(seed + j, 32) - .5) * .7 * k, w, h, .62 + hh(seed + j, 33) * .38]);
  }
  return out;
}
function drawWall(A, B, st, a, k) {
  if (a <= .01) return;
  ctx.save(); ctx.globalAlpha = a * .16 * SHK; ctx.strokeStyle = SHADE; ctx.lineWidth = 2.4 * k; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(A[0], A[1] + .8 * k); ctx.lineTo(B[0], B[1] + .8 * k); ctx.stroke();
  ctx.fillStyle = INK; for (const q of st) { ctx.globalAlpha = a * q[4]; ctx.fillRect(q[0], q[1], q[2], q[3]); }
  ctx.restore();
}
function wall(A, B, a, k, seed) { drawWall(A, B, wallStones(A, B, k, seed || 0), a, k); }
/* a gate post: the same post the gate in Explicit authority hangs on, smaller */
function post(x, y, a, k) { if (a <= .01) return; ctx.globalAlpha = a; ctx.fillStyle = INK; ctx.fillRect(x - 1.5 * k, y - 6.5 * k, 3 * k, 7.5 * k); ctx.globalAlpha = 1; }
/* a shepherd's crook: the owner. Staff from the ground at (x, y), hook over to the right */
function crook(x, y, h, a) {
  if (a <= .01) return;
  const r = h * .17;
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, h * .045); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.arc(x + r, y - h, r, Math.PI, Math.PI * 2.3); ctx.stroke();
  ctx.globalAlpha = a * .1 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); ctx.ellipse(x + 1, y + 1, 5, 1.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/* ---------- the flock ---------- */
const N = 72, REDI = 0;
const ORD = (() => { const r = mb(7), o = []; for (let i = 1; i < N; i++) o.push(i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; })();

/* ---------- the landscape ---------- */
/* MOB: phone sizes for marks and type. STACK: the scene stands above the text rather than beside it,
   so a tablet's scene gets the full width. VS: one scale for every scene's size caps on big screens */
let W = 0, H = 0, DPR = 1, MOB = false, STACK = false, VS = 1;
let pan = 0, panA = 0, panB = 0, rb = 0, rbA = 0, rbB = 0;
const rY = (x, p, r) => { const X = x + p; return r + Math.sin(X * .0041) * 16 + Math.sin(X * .0107 + 1.3) * 8; };
/* far ridges: each paler than the one in front, as the air between thickens */
const FARS = [
  { par: .18, up: 118, a1: 9, f1: .0019, p1: 2.4, a2: 5, f2: .0057, p2: .3 },
  { par: .3, up: 80, a1: 12, f1: .0027, p1: 4.1, a2: 6, f2: .0071, p2: 1.9 },
  { par: .45, up: 42, a1: 14, f1: .0033, p1: .7, a2: 7, f2: .0089, p2: 3.3 },
];
/* the grain: one seeded tile, laid once as the background of its own layer over the hill and under the flock */
function grain() {
  const c = document.createElement('canvas'), S = 220; c.width = c.height = S; const g = c.getContext('2d'), r = mb(31), [dk, d0, d1, lt, l0, l1] = GRAIN;
  for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * S, d = r(); g.fillStyle = d < .7 ? 'rgba(' + dk + ',' + (d0 + r() * d1).toFixed(3) + ')' : 'rgba(' + lt + ',' + (l0 + r() * l1).toFixed(3) + ')'; g.fillRect(x, y, d < .9 ? 1 : 1.5, d < .9 ? 1 : 1.5); }
  document.getElementById('grain').style.backgroundImage = 'url(' + c.toDataURL() + ')';
}
grain();
/* the hill has its own canvas. Every layer of it is a pure function of world x (x + pan·par),
   drawn with the ridge base as y = 0, so a layer can be painted for any stretch of world once and
   then only placed: a walk paints each layer once into a strip as wide as the whole pan, and each
   frame is five copies. At rest nothing touches it. */
const hcv = document.getElementById('hill'), hctx = hcv.getContext('2d');
const fy = (L, X) => -L.up + Math.sin(X * L.f1 + L.p1) * L.a1 + Math.sin(X * L.f2 + L.p2) * L.a2;
const ny = X => Math.sin(X * .0041) * 16 + Math.sin(X * .0107 + 1.3) * 8;
/* one ridge line on the world grid from Xa to Xb, as an open run or closed down to yb */
function ridgePath(c, f, ox, Xa, Xb, step, yb) {
  const X0 = Math.floor(Xa / step) * step; let X = X0;
  c.beginPath();
  if (yb !== undefined) c.moveTo(X0 - ox, yb);
  for (; X <= Xb + step; X += step) { const y = f(X); if (yb === undefined && X === X0) c.moveTo(X - ox, y); else c.lineTo(X - ox, y); }
  if (yb !== undefined) { c.lineTo(X - step - ox, yb); c.closePath(); }
}
function farPaint(c, k, ox, Xa, Xb, yb) {
  const L = FARS[k], f = X => fy(L, X);
  c.fillStyle = FAR[k]; ridgePath(c, f, ox, Xa, Xb, 8, yb); c.fill();
  c.strokeStyle = INK; c.lineWidth = 1; c.globalAlpha = .035 + k * .015; ridgePath(c, f, ox, Xa, Xb, 8); c.stroke(); c.globalAlpha = 1;
}
/* a dry-stone dyke: a run of small stones along a far slope, then down it, each stone fixed in the world */
function dykePaint(c, k, X0, X1, Xturn, drop, a, ox, Xa, Xb) {
  const L = FARS[k]; c.fillStyle = INK;
  for (let n = Math.floor((Xa - 4) / 3.1), n1 = Math.ceil((Xb + 4) / 3.1); n <= n1; n++) {
    const X = n * 3.1, Xm = ((X % 2600) + 2600) % 2600; if (Xm < X0 || Xm > X1) continue;
    const y = fy(L, X) + 9 + Math.max(0, Xm - Xturn) * drop, h = 1.3 + hh(n, 21) * 1.1;
    c.globalAlpha = a * (.7 + hh(n, 22) * .3); c.fillRect(X - ox, y - h, 2.2, h);
  }
  c.globalAlpha = 1;
}
function nearPaint(c, ox, Xa, Xb, yb) {
  c.fillStyle = HILL; ridgePath(c, ny, ox, Xa, Xb, 8, yb); c.fill();
  /* air over the near brow: the hill pales toward its own ridge line */
  const hz = c.createLinearGradient(0, -26, 0, 124);
  hz.addColorStop(0, 'rgba(' + HAZE + ',.75)'); hz.addColorStop(1, 'rgba(' + HAZE + ',0)');
  c.fillStyle = hz; c.fill();
  c.strokeStyle = INK; c.lineWidth = 1; c.globalAlpha = .08;
  for (const dy of [6, 14, 24]) { ridgePath(c, X => ny(X) + dy, ox, Xa, Xb, 8); c.stroke(); }
  c.globalAlpha = 1;
}
/* the layers back to front, each with its parallax and the band of y it can reach (the near hill,
   opaque, hides everything of the far ones below its own ridge) */
const HLAYERS = [
  { par: FARS[0].par, y0: -140, y1: 26, paint: (c, ox, Xa, Xb, yb) => farPaint(c, 0, ox, Xa, Xb, yb) },
  { par: FARS[1].par, y0: -104, y1: 26, paint: (c, ox, Xa, Xb, yb) => farPaint(c, 1, ox, Xa, Xb, yb) },
  { par: FARS[2].par, y0: -68, y1: 26, paint: (c, ox, Xa, Xb, yb) => { farPaint(c, 2, ox, Xa, Xb, yb); dykePaint(c, 2, 1500, 2400, 2050, .09, .14, ox, Xa, Xb); } },
  { par: FARS[1].par, y0: -96, y1: -28, paint: (c, ox, Xa, Xb) => dykePaint(c, 1, 300, 1500, 1100, .05, .11, ox, Xa, Xb) },
  { par: 1, y0: -30, y1: null, paint: nearPaint },
];
/* the hill at rest, painted straight onto its canvas at the current pan and ridge */
function paintHill() {
  hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.fillStyle = BG; hctx.fillRect(0, 0, hcv.width, hcv.height);
  hctx.setTransform(DPR, 0, 0, DPR, 0, rb * DPR);
  for (const L of HLAYERS) { const ox = pan * L.par; L.paint(hctx, ox, ox - 4, ox + W + 4, L.y1 === null ? H - rb + 2 : L.y1); }
  hctx.setTransform(1, 0, 0, 1, 0, 0);
}
/* a walk's strips: each layer over the whole stretch of world the walk will show, placed so that
   at the walk's end every strip lands on whole device pixels and the last frame is the resting hill */
const SPOOL = HLAYERS.map(() => document.createElement('canvas'));
let strips = null;
function makeStrips() {
  strips = { panB, rbB, full: true, L: [] };
  HLAYERS.forEach((L, j) => {
    const lo = Math.min(panA, panB) * L.par - 4, hi = Math.max(panA, panB) * L.par + W + 4, xb = panB * L.par;
    const y1 = L.y1 === null ? H - Math.min(rbA, rbB) + 2 : L.y1;
    let sd = Math.min(DPR, 8192 / (hi - lo + 2), 8192 / (y1 - L.y0 + 2));
    if (sd < DPR) strips.full = false;
    const ox = xb - Math.ceil((xb - lo) * sd) / sd, oy = Math.floor((rbB + L.y0) * sd) / sd - rbB;
    const w = hi - ox, h = y1 - oy, dw = Math.ceil(w * sd), dh = Math.ceil(h * sd), c = SPOOL[j];
    if (c.width < dw || c.height < dh) { c.width = Math.max(c.width, dw); c.height = Math.max(c.height, dh); }
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, dw, dh);
    g.setTransform(sd, 0, 0, sd, 0, -oy * sd); L.paint(g, ox, ox, ox + w, y1);
    strips.L.push({ c, par: L.par, ox, oy, sd, sw: dw, sh: dh });
  });
}
function blitStrips() {
  hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.fillStyle = BG; hctx.fillRect(0, 0, hcv.width, hcv.height);
  /* on whole device pixels: a full-resolution strip is then copied, never resampled */
  for (const s of strips.L) hctx.drawImage(s.c, 0, 0, s.sw, s.sh, Math.round((s.ox - pan * s.par) * DPR), Math.round((rb + s.oy) * DPR), s.sw * DPR / s.sd, s.sh * DPR / s.sd);
}
const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 500 }) : f => setTimeout(f, 60);
/* a long walk's strips are pooled; the very wide ones are let go once the walk is over */
function trimStrips() { if (strips) return; for (const c of SPOOL) if (c.width * c.height > 3 * hcv.width * hcv.height) c.width = c.height = 0; }
let hillAt = '';
function hillLayer() {
  const k = pan + ',' + rb; if (k === hillAt) return; hillAt = k;
  if (!strips) { paintHill(); return; }
  if (trR < 1) { blitStrips(); return; }
  /* landed: a full-resolution strip already holds the resting hill; a softer one is repainted once idle */
  if (pan === strips.panB && rb === strips.rbB) blitStrips(); else paintHill();
  const soft = !strips.full; strips = null;
  idle(() => { if (soft && trR >= 1 && hillAt === k) paintHill(); trimStrips(); });
}
/* ---------- slots: every scene asks for N places; who stands where is decided at the cut ---------- */
/* how far the ridge flock reaches below the ridge line (rows, jitter and the line's own swell) */
const compact = () => MOB && H <= 640;
const RIDGE_B = () => compact() ? 0 : MOB ? 36 : 48;
/* a view's layout: the ridge under the header and the box its scene has, beside or above its text.
   prepPanel writes, geomOf only reads what was measured, so many panels can share one layout pass */
function prepPanel(pe, hdB) { pe.dataset.by = hdB + BAND().minSky + RIDGE_B() + 12; pe.style.top = STACK ? '' : Math.round(H / 2) + 'px'; pe.style.maxHeight = ''; }
function geomOf(view, hdB, pn) {
  const g = { vi: VIEWS.indexOf(view) };
  g.pTo = PAN(view) * W * .55;
  g.hdB = hdB; g.rTo = hdB + BAND().minSky;
  const by = g.rTo + RIDGE_B() + 12;
  g.pn = pn;
  g.ph = pn.height;
  if (STACK) { const m = MOB ? 16 : 32; g.box = { x: m, y: by, w: W - 2 * m, h: pn.top - 14 - by }; }
  else { const x0 = pn.right + (W <= 1000 ? 44 : 64); g.box = { x: x0, y: by, w: W - 48 - x0, h: H - 52 - by }; }
  return g;
}
function geom(view) {
  const hdB = document.querySelector('header').getBoundingClientRect().bottom, pe = $('panel');
  prepPanel(pe, hdB);
  return geomOf(view, hdB, pe.getBoundingClientRect());
}
/* the band a view's block (its scene, and beside it its text) has to stand in under the ridge,
   and the sky, gaps and the block's height measured against it. Stacked, the text is pinned to the
   bottom and the band ends just above it (a tablet keeps a clear gap over the heading, a phone a
   tighter one); side by side, the text shares the scene's middle. */
const BAND = () => STACK ? { minSky: compact() ? 5 : 36, minGap: compact() ? 2 : MOB ? 10 : 22, maxGap: 84 } : { minSky: 64, minGap: 36, maxGap: 150 };
function band(g, eh) {
  const RB = RIDGE_B(), Hc = STACK ? eh : Math.max(eh, g.ph);
  return { Hc, top: g.hdB + RB, bot: STACK ? g.pn.top - 12 : H - 20 };
}
/* the ridge: one height for every view at a given window size, so walking between views never
   moves it. Each view asks for the sky its own block would leave (its gap above and below a third
   of the spare ground, up to a cap); the ridge takes the least of those, so the tallest view keeps
   its balance and every other view stands its block in the middle of the ground below. Every view's
   text is laid out at once in hidden stand-ins for the panel (each with all its readings, the quiz
   among them), then all are measured in one pass. Kept until the size or the fonts change; the
   answers given count too, but only between walks (the cover remeasures while idle, a step off it
   drops a stale one), so the ridge never moves under a walk that is going on. */
let SKY = null, skyKey = '', skyAns = '', fontGen = 0;
const ansSig = () => VIEWS.filter(answered).join(',');
const skyAt = () => W + 'x' + H + '@' + DPR + ':' + fontGen + ':' + reading;
function skyNow() {
  const key = skyAt();
  if (SKY !== null && key === skyKey) return SKY;
  const B = BAND(), hdB = document.querySelector('header').getBoundingClientRect().bottom;
  const tpl = $('panel').cloneNode(true); tpl.removeAttribute('id'); tpl.removeAttribute('aria-live');
  tpl.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  tpl.setAttribute('aria-hidden', 'true'); tpl.inert = true; tpl.hidden = false;
  tpl.style.visibility = 'hidden'; tpl.style.transform = ''; tpl.style.maxHeight = '';
  tpl.querySelectorAll('*').forEach(el => { el.style.opacity = el.style.transform = el.style.maxHeight = ''; });
  const box = document.createElement('div'), vs = VIEWS.filter(v => v !== 'hill');
  const ghosts = vs.map(v => { const gh = tpl.cloneNode(true); fillPanel(gh, v, true); box.append(gh); return gh; });
  document.body.append(box);
  for (const gh of ghosts) prepPanel(gh, hdB);
  const rects = ghosts.map(gh => gh.getBoundingClientRect());
  box.remove();
  let sky = Infinity;
  vs.forEach((v, i) => {
    const keep = SUBV[v], n = SUB[v] ? SUB[v].length : 1;
    for (let j = 0; j < n; j++) {
      if (SUB[v]) SUBV[v] = j;
      const g = geomOf(v, hdB, rects[i]), sc = SC[v](g), bd = band(g, sc.ext[1] - sc.ext[0]);
      const free = bd.bot - bd.top - bd.Hc, gap = Math.min(B.maxGap, Math.max(B.minGap, free / 3.1));
      sky = Math.min(sky, free - 2 * gap);
    }
    if (SUB[v]) SUBV[v] = keep;
  });
  skyKey = key; skyAns = ansSig();
  return SKY = Math.max(B.minSky, Math.round(sky));
}
/* side by side: the panel stands on the scene's middle while it fits, rises toward the ridge when
   it does not, and is pinned and scrolling only once it is taller than the room under the ridge */
function placePanel(pe) {
  const mid = +pe.dataset.mid, ph = +pe.dataset.ph, hb = +pe.dataset.by || 16;
  const top = Math.max(hb, Math.min(mid - ph / 2, H - 16 - ph));
  if (mid - ph / 2 >= hb && mid + ph / 2 <= H - 16) { pe.style.top = mid + 'px'; pe.style.transform = ''; pe.style.maxHeight = ''; }
  else if (top + ph <= H - 16) { pe.style.top = top + 'px'; pe.style.transform = 'none'; pe.style.maxHeight = ''; }
  else { pe.style.top = top + 'px'; pe.style.transform = 'none'; pe.style.maxHeight = (H - top - 16) + 'px'; }
}
/* place a view under that ridge: the text column and the scene share one middle, set halfway down
   the ground between the ridge flock and the foot of the band. A scene that cannot fit is drawn
   smaller about its own centre. Moves are translations of the scene box, so a scene's own
   proportions never change with the window's height alone. */
function fit(v, g, sc) {
  const pe = $('panel'), B = BAND(), rTo = g.hdB + skyNow();
  for (let it = 0; ; it++) {
    const [t0, t1] = sc.ext, eh = t1 - t0, bd = band(g, eh), room = bd.bot - (rTo + RIDGE_B()) - bd.Hc;
    const b = g.box;
    if (it < 5 && room < 2 * B.minGap - .5 && (STACK || eh >= g.ph)) {
      const k = Math.max(.5, (eh - (2 * B.minGap - room)) / eh);
      g = { ...g, box: { x: b.x + b.w * (1 - k) / 2, y: b.y + b.h * (1 - k) / 2, w: b.w * k, h: b.h * k } };
      sc = SC[v](g); sc.g = g; continue;
    }
    const M = rTo + RIDGE_B() + Math.max(0, room / 2) + bd.Hc / 2;
    if (!STACK) { pe.dataset.mid = Math.round(M); pe.dataset.ph = g.ph; placePanel(pe); }
    g = { ...g, rTo, box: { ...b, y: b.y + M - (t0 + t1) / 2 } }; sc = SC[v](g); sc.g = g; return sc;
  }
}
/* sheep not in a scene go up to the ridge: the rest of the flock, still hefted, further off.
   On a phone only one thin row shows; the rest are over the brow. */
function ridgeSlots(g, count) {
  const out = [], vis = compact() ? 0 : Math.min(count, MOB ? 18 : 60), rows = MOB ? 1 : 2, per = Math.ceil(vis / rows), sp = (W - 40) / per;
  for (let j = 0; j < count; j++) {
    if (j < vis) {
      const r = j % rows, c = Math.floor(j / rows), x = 20 + sp * (c + .5) + (r % 2 ? sp * .5 : 0) - sp * .25 + (hh(j, 4) - .5) * sp * .3;
      out.push({ x, y: rY(x, g.pTo, g.rTo) + 8 + r * 11 + hh(j, 5) * (MOB ? 2 : 4), s: MOB ? 9 : 12, a: .5, rx: 3, ry: 1.2, ridge: true });
    } else {
      const x = 20 + (W - 40) * ((j - vis + .5) / (count - vis));
      out.push({ x, y: rY(x, g.pTo, g.rTo) + 3, s: MOB ? 9 : 12, a: 0, rx: 0, ry: 0, ridge: true });
    }
  }
  return out;
}
function isoGrid(cx, cy, cols, rows, cw) {
  const ch = cw * .5, out = [];
  for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++)
    out.push([cx + (u - v) * cw / 2 - ((cols - 1) - (rows - 1)) * cw / 4, cy + (u + v) * ch / 2 - ((cols - 1) + (rows - 1)) * ch / 4]);
  return out;
}
const SC = {};

const SC_OWN = (g) => {
  const b = g.box, ids = [];
  const cw = Math.min(b.w / (MOB ? 3.05 : 3.3), (b.h - 30) / 1.7, 240 * VS), ch = cw * .5, s = Math.min(cw * (MOB ? .27 : .34), 44 * VS);
  const P = isoGrid(b.x + b.w / 2, b.y + b.h * .56, 3, 3, cw);
  const slots = P.map((p, k) => ({ x: p[0], y: p[1] + ch * .1, s, a: 1, rx: cw * .17, ry: ch * .17, slot: k }));
  const order = [1, 5, 7, 3, 8, 0, 2, 6, 4], C = 170;
  const phase = (k, t) => { const c = Math.floor(t / C) % 9; return order[c] === k ? (t % C) / C : -1; };
  return {
    slots, redSlot: 4, ids, key: 175, start: 130,
    /* a sheep keeps its head up from a little before it is lifted out until it is back */
    calm(i, l, t) { const c = order.indexOf(l.slot); return away(t, c * C, (c + 1) * C, 9 * C, 20); },
    ext: [Math.min(...slots.map(l => l.y - s - ch * .22 - 4)), Math.max(...P.map(p => p[1] + ch * .44 + 4))],
    pose(i, l, t) {
      const f = phase(l.slot, t); if (f < 0) return null;
      const out = sm((f - .02) / .3), back = sm((f - .62) / .3), d = out * (1 - back);
      const g2 = graze(i * 7 + 3, gT);
      return { x: l.x + g2[0] * l.rx, y: l.y + g2[1] * l.ry - d * ch * .22, a: 1 - d, face: g2[2] };
    },
    ground(t, a) {
      P.forEach((p, k) => {
        const f = phase(k, t); let ga = 1;
        if (f >= 0) ga = 1 - sm((f - .12) / .3) * (1 - sm((f - .66) / .28));
        patch(p[0], p[1], cw * .44, ch * .44, a * ga);
      });
    },
  };
};

SC.parallel = (g) => {
  const b = g.box, ids = [];
  const cw = Math.min(b.w / 4.2, b.h / 2.3), ch = cw * .5, s = Math.min(cw * .36, 42 * VS);
  const N2 = [[.16, .5], [.54, .16], [.86, .46], [.5, .55], [.2, .08], [.86, .92]];
  if (MOB) { N2[4] = [.14, .1]; N2[5] = [.82, .93]; }
  const P = N2.map(([u, v]) => [b.x + b.w * u, b.y + 16 + (b.h - 30) * v]);
  const slots = P.map((p, k) => ({ x: p[0], y: p[1], s, a: 1, rx: cw * .16, ry: ch * .16, slot: k }));
  const legs = [
    { from: 0, to: 1, name: 'spawn', c: () => [P[0][0], P[1][1]] },
    { from: 1, to: 2, name: 'channel', c: () => [P[2][0], P[1][1]] },
    { from: 2, to: 0, name: 'join', c: () => [b.x + b.w * .5, b.y + b.h * 1.02] },
  ];
  const ep = (k) => [P[k][0], P[k][1] - 2];
  const cen = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  /* each leg's name sits just outside its curve, on its own ground, never on the dashes */
  const tagAt = legs.map(l => {
    const p = ep(l.from), q = ep(l.to), c = l.c(), m = qpt(p, c, q, .5);
    let nx = m[0] - cen[0], ny = m[1] - cen[1]; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
    const off = MOB ? 17 : 21;
    return [m[0] + nx * off, m[1] + ny * off];
  });
  const C = 130, TR2 = 78, ys = [], legTo = P.map((p, k) => legs.findIndex(q => q.to === k));
  P.forEach(p => ys.push(p[1] - s * .95 - 20, p[1] + ch * .4 + 3));
  legs.forEach(l => { for (let k = 0; k <= 12; k++) ys.push(qpt(ep(l.from), l.c(), ep(l.to), k / 12)[1]); });
  tagAt.forEach(q => ys.push(q[1] - 9, q[1] + 9));
  return {
    slots, redSlot: 3, ids, key: 175, ext: [Math.min(...ys), Math.max(...ys)],
    /* the sheep the token comes to keeps its head up while it holds it */
    calm(i, l, t) { const lg = legTo[l.slot]; return lg < 0 ? 1 : away(t, lg * C + TR2 - 24, (lg + 1) * C, 3 * C, 20); },
    ground(t, a) {
      P.forEach(p => patch(p[0], p[1], cw * .4, ch * .4, a));
      legs.forEach(l => { const p = ep(l.from), q = ep(l.to), c = l.c(); dashed([p, c, q], .38 * a, true); });
    },
    over(t, a) {
      const lg = Math.floor(t / C) % 3, f = t % C, L2 = legs[lg];
      let x, y;
      if (f < TR2) { const p = ep(L2.from), q = ep(L2.to), c = L2.c(), m = qpt(p, c, q, ease(f / TR2)); x = m[0]; y = m[1]; }
      else { const r = rend[ids[L2.to]]; x = r.x + s * .5; y = r.y - s * .95; }
      token(x, y, a);
      legs.forEach((l, k) => note(l.name, tagAt[k][0], tagAt[k][1], a * (k === lg ? 1 : .62)));
    },
  };
};

/* Bounded: one outer limit; inside it, a bound scope. The red sheep fills the bound; the next
   mouthful is refused with Capacity; it is caught, the sheep carries on in the outer limit, and
   when the bound scope ends its ground comes back. */
SC.bounded = (g) => {
  const b = g.box, ids = [];
  const OC = 7, OR = 5;
  const ts = Math.min(b.w * .88 / ((OC + OR) / 2), b.h * .62 / ((OC + OR) / 4), MOB ? 62 : 118 * VS);
  const cx = b.x + b.w * .5, cy = b.y + b.h * (MOB ? .53 : .45);
  const K = (U, V) => [cx + (U - V - (OC - OR) / 2) * ts / 2, cy + (U + V - (OC + OR) / 2) * ts / 4];
  const tiles = [];
  for (let v = 0; v < OR; v++) for (let u = 0; u < OC; u++) tiles.push({ u, v, c: K(u + .5, v + .5), inner: u >= 1 && u <= 3 && v >= 1 && v <= 2 });
  const inner = tiles.filter(q => q.inner).sort((p, q) => (q.u + q.v) - (p.u + p.v) || p.u - q.u);
  const outerT = tiles.filter(q => !q.inner), r = mb(5);
  for (let i = outerT.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [outerT[i], outerT[j]] = [outerT[j], outerT[i]]; }
  /* a ram stands a little under half a tile wide at every size, so the field never looks crowded */
  const s = Math.min(46 * VS, ts * .44);
  /* the red ram stands inside the bound it fills, on its front-left patch, clear of every wall */
  const HOME = K(1.5, 2.5), OUT = K(2.6, 4.45);
  const slots = [
    { x: HOME[0], y: HOME[1], s, a: 1, rx: 0, ry: 0, slot: 0 },
    { ...(() => { const p = K(6.1, .7); return { x: p[0], y: p[1] }; })(), s, a: 1, rx: ts * .14, ry: ts * .05, slot: 1 },
    { ...(() => { const p = K(5.9, 3.9); return { x: p[0], y: p[1] }; })(), s, a: 1, rx: ts * .14, ry: ts * .05, slot: 2 },
    { ...(() => { const p = K(.55, 4.5); return { x: p[0], y: p[1] }; })(), s, a: 1, rx: ts * .12, ry: ts * .04, slot: 3 },
  ];
  const C = 480, F0 = 24, FS = 22, REF = 156, WALK1 = [214, 268], CLR = [352, 380], WALK2 = [400, 452];
  const innerN = t => t >= CLR[0] ? (t < CLR[1] ? 6 : 0) : Math.max(0, Math.min(6, Math.floor((t - F0) / FS) + 1));
  const innerFade = t => t >= CLR[0] && t < CLR[1] ? 1 - sm((t - CLR[0]) / (CLR[1] - CLR[0])) : 1;
  const outerN = t => Math.min(outerT.length, 2 + Math.floor(t / 40));
  const outerFade = t => 1 - sm((t - 456) / 22);
  const capA = t => sm((t - REF - 8) / 12) * (1 - sm((t - 326) / 20));
  const lat0 = MOB ? K(1.2, -.95) : K(OC + .9, 1.6), bat0 = K(3.2, MOB ? -.85 : -.8), capSz = MOB ? 12.5 : 14;
  const bext = [Math.min(K(0, 0)[1] - 3, lat0[1] - 9, bat0[1] - 9, HOME[1] - s * .98 - capSz * 2 - 8 - capSz * .7, K(6.1, .7)[1] - s), K(OC, OR)[1] + 4];
  const outline = (U0, V0, U1, V1, a, w, dash) => {
    const A = K(U0, V0), B = K(U1, V0), Cc = K(U1, V1), D = K(U0, V1);
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(Cc[0], Cc[1]); ctx.lineTo(D[0], D[1]); ctx.closePath(); ctx.stroke(); ctx.restore();
  };
  return {
    slots, redSlot: 0, ids, key: 232, start: 468, ext: bext, redGrazes: true,
    pose(i, l, t) {
      if (l.slot !== 0) return null;
      t %= C; const g2 = graze(77, gT);
      let p = HOME, face = -1;
      if (t >= WALK1[0] && t < WALK1[1]) { const e = ease((t - WALK1[0]) / (WALK1[1] - WALK1[0])); p = [lerp(HOME[0], OUT[0], e), lerp(HOME[1], OUT[1], e)]; face = OUT[0] >= HOME[0] ? 1 : -1; }
      else if (t >= WALK1[1] && t < WALK2[0]) { p = OUT; face = g2[2]; }
      else if (t >= WALK2[0] && t < WALK2[1]) { const e = ease((t - WALK2[0]) / (WALK2[1] - WALK2[0])); p = [lerp(OUT[0], HOME[0], e), lerp(OUT[1], HOME[1], e)]; face = HOME[0] >= OUT[0] ? 1 : -1; }
      else face = 1;
      const still = !(t >= WALK1[0] && t < WALK1[1]) && !(t >= WALK2[0] && t < WALK2[1]);
      /* it grazes only once it has carried on, out in the limit, and is up again before it walks home */
      const hd = g2[4] * sm((t - WALK1[1] - 6) / 18) * (1 - sm((t - WALK2[0] + 24) / 18));
      return { x: p[0] + (still ? g2[0] * ts * .06 : 0), y: p[1] + (still ? g2[1] * ts * .02 - g2[3] : 0), face, hd };
    },
    ground(t, a) {
      t %= C;
      /* the outer limit */
      const O = [K(0, 0), K(OC, 0), K(OC, OR), K(0, OR)];
      ctx.save(); ctx.globalAlpha = a * .07 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); O.forEach((p, j) => j ? ctx.lineTo(p[0], p[1] + 2) : ctx.moveTo(p[0], p[1] + 2)); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.globalAlpha = a; ctx.fillStyle = FIELD; ctx.beginPath(); O.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      const on = outerN(t), of = outerFade(t), inN = innerN(t), inF = innerFade(t);
      /* free ground is moss-oat; grazed ground is bare peat, solid, so it reads the same on any hill */
      const cell = (q, used, k) => { fillDia(q.c[0], q.c[1], ts * .46, ts * .23, MOSS, a); if (k > .01) fillDia(q.c[0], q.c[1], ts * .46, ts * .23, used, a * k); };
      outerT.forEach((q, j) => cell(q, PEAT, j < on ? of * sm((t - Math.max(0, (j - 2) * 40)) / 12) : 0));
      ctx.globalAlpha = a; ctx.fillStyle = FIELD_IN; const I = [K(1, 1), K(4, 1), K(4, 3), K(1, 3)]; ctx.beginPath(); I.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      inner.forEach((q, j) => cell(q, PEAT_D, j < inN ? inF * (t >= CLR[0] ? 1 : sm((t - Math.max(0, F0 + (j - 1) * FS)) / 9)) : 0));
      outline(0, 0, OC, OR, a * .14, 1);
      outline(1, 1, 4, 3, a * .5, 1.2);
      const ring = (U0, V0, U1, V1, al, k, sd) => [[U0, V0, U1, V0], [U1, V0, U1, V1], [U1, V1, U0, V1], [U0, V1, U0, V0]].forEach((e, j) => wall(K(e[0], e[1]), K(e[2], e[3]), al, k, sd + j * 97));
      ring(0, 0, OC, OR, a * .42, MOB ? .8 : 1, 500);
      ring(1, 1, 4, 3, a * .8, MOB ? 1 : 1.25, 900);
      /* each name stands off its wall along the grid's own axis, clear of the field */
      const lpin = MOB ? K(1.2, 0) : K(OC, 1.6), lat = lat0;
      note('limit', lat[0] + 5, lat[1], a * .8, { align: 'left', to: lpin });
      const bpin = K(3.2, 1), bat = bat0;
      note('bound', bat[0] + 5, bat[1], a, { align: 'left', to: bpin });
    },
    over(t, a) {
      t %= C; const r = rend[ids[0]];
      if (t >= REF && t < REF + 48) {
        /* the next mouthful: from the ram's muzzle onto the full patch ahead of it, where it does not
           land; it springs back toward the ram and is gone */
        const f = (t - REF) / 48, tgt = K(2.5, 2.4), ox = r.x + r.face * s * .3, oy = r.y - s * .45;
        const go = ease(Math.min(1, f / .5)), back = f > .5 ? (f - .5) / .5 : 0;
        const x = lerp(ox, tgt[0], go * (1 - back * .6)), y = lerp(oy, tgt[1] - ts * .04, go) - Math.sin(go * Math.PI) * ts * .1 - Math.sin(back * Math.PI) * ts * .1;
        token(x, y, a * (1 - back * .85), RED);
      }
      const ca = capA(t);
      if (ca > .01) {
        /* named where the mouthful was refused; it stays there as the ram carries on */
        const sz = capSz, head = HOME[1] - s * .98;
        note('Capacity', HOME[0], head - sz * 2 - 8, a * ca, { col: RED, size: sz, sub: 'caught, carries on', subA: sm((t - REF - 50) / 16) });
      }
    },
  };
};

/* Deterministic: one patch, five sheep. The first run leaves faint footprints; then the run is
   wound back and played again, and every sheep steps into its own prints, every time. The whole
   scene is pure in the scene clock: the walk is fixed by a seed, and where each sheep stands at
   any tick is read straight off it. Simulation walks the same engine, one sheep to a seed. */
function walkRun(seed, C, R, start, order) {
  const r = mb(seed), pos = start.map(p => p.slice()), worn = new Set(start.map(p => p + '')), steps = [];
  const optsOf = k => {
    const [u, v] = pos[k], opts = [];
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
      const q = [u + du, v + dv];
      if (q[0] < 0 || q[1] < 0 || q[0] >= C || q[1] >= R || worn.has(q + '')) continue;
      if (pos.some((p, j) => j !== k && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1)) continue;
      opts.push(q);
    }
    return opts;
  };
  /* every step really moves: a sheep with nowhere fresh to go hands its turn to the next */
  for (const k0 of order) {
    let k = k0, opts = optsOf(k);
    for (let d = 1; !opts.length && d < start.length; d++) { k = (k0 + d) % start.length; opts = optsOf(k); }
    if (!opts.length) break;
    const q = opts[Math.floor(r() * opts.length)];
    steps.push({ k, from: pos[k].slice(), to: q }); pos[k] = q; worn.add(q + '');
  }
  /* a step walks in MOVE ticks, the walking pace of the other scenes, and leaves room for its print's ring before the next */
  const RUN0 = 120, STEP = 58, MOVE = 36, NS = steps.length, RUN_END = RUN0 + NS * STEP;
  const P1 = 50, RWS = 11, P2 = 40, HOLD = 80, CYC = P1 + NS * RWS + P2 + NS * STEP + HOLD;
  /* where the clock is: which pass, and how far along the walk (0..NS, fractional mid-step) */
  function at(t) {
    if (t < RUN_END) { const u = Math.max(0, t - RUN0), j = Math.floor(u / STEP); return { ph: 'run', prog: Math.min(NS, j + ease(cl01((u - j * STEP) / MOVE))), u }; }
    let u = (t - RUN_END) % CYC;
    if (u < P1) return { ph: 'run', prog: NS };
    u -= P1; if (u < NS * RWS) return { ph: 'rewind', prog: NS - ease(cl01(u / (NS * RWS))) * NS };
    u -= NS * RWS; if (u < P2) return { ph: 'replay', prog: 0, u: -1 };
    u -= P2; if (u < NS * STEP) { const j = Math.floor(u / STEP); return { ph: 'replay', prog: j + ease(cl01((u - j * STEP) / MOVE)), u }; }
    return { ph: 'replay', prog: NS, u };
  }
  /* replay from wherever the sheep stand: enter the rewind at the tick that matches */
  function rewindFrom(t) {
    const p = at(t).prog; let lo = 0, hi = NS * RWS;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (NS - ease(cl01(m / (NS * RWS))) * NS > p) lo = m; else hi = m; }
    return RUN_END + P1 + Math.round(lo);
  }
  return { C, R, start, steps, NS, STEP, MOVE, RUN_END, P1, RWS, P2, at, rewindFrom,
    /* first load and the still frame both sit in a replay, a few steps in */
    replayAt: (k, f) => RUN_END + P1 + NS * RWS + P2 + k * STEP + f };
}
const DET = walkRun(21, 6, 4, [[1, 1], [3, 0], [4, 2], [0, 3], [2, 3]], [1, 0, 3, 2, 4, 0, 1, 3]);
SC.deterministic = (g) => {
  const b = g.box, ids = [], { C, R, start, steps, NS, STEP, MOVE } = DET;
  const ts = Math.min(b.w * .86 / ((C + R) / 2), b.h * .7 / ((C + R) / 4), MOB ? 62 : 124 * VS);
  const cx = b.x + b.w * .5, cy = b.y + b.h * (MOB ? .52 : .43);
  const K = (U, V) => [cx + (U - V - (C - R) / 2) * ts / 2, cy + (U + V - (C + R) / 2) * ts / 4];
  const cell = p => K(p[0] + .5, p[1] + .5);
  const s = Math.min(42 * VS, ts * .42);
  const slots = start.map((p, k) => { const c = cell(p); return { x: c[0], y: c[1], s, a: 1, rx: 0, ry: 0, slot: k }; });
  /* every sheep's place at a point on the walk; the one mid-step hops a little */
  function placeAll(prog) {
    const P = start.map(p => { const c = cell(p); return { x: c[0], y: c[1], face: -1 }; });
    for (let j = 0; j < NS; j++) {
      const f = cl01(prog - j); if (f <= 0) break;
      const st = steps[j], A = cell(st.from), B = cell(st.to), q = P[st.k];
      q.x = lerp(A[0], B[0], f); q.y = lerp(A[1], B[1], f) - Math.sin(f * Math.PI) * s * .14;
      if (Math.abs(B[0] - A[0]) > 1) q.face = B[0] > A[0] ? 1 : -1;
    }
    return P;
  }
  const prints = [start.map(cell)].concat(steps.map(st => cell(st.to)));
  function print(p, a) {
    if (a <= .01) return;
    ctx.save(); ctx.globalAlpha = a * .16; ctx.fillStyle = PEAT; ctx.beginPath(); ctx.ellipse(p[0], p[1], ts * .2, ts * .085, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a * .38; ctx.fillStyle = PEAT_D;
    for (const [dx, dy] of [[-.11, -.025], [.11, -.025], [-.05, .035], [.06, .035]]) { ctx.beginPath(); ctx.ellipse(p[0] + dx * ts, p[1] + dy * ts, 1.9, 1.1, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  return {
    slots, redSlot: 0, ids, key: DET.replayAt(5, MOVE + 14), start: DET.replayAt(0, 30),
    ext: [Math.min(K(0, 0)[1] - 3, K(0, 0)[1] + ts * .25 - s * 1.16), K(C, R)[1] + (MOB ? 26 : 34) + 9],
    pose(i, l, t) { const P = placeAll(DET.at(t).prog)[l.slot]; return { x: P.x, y: P.y, face: P.face }; },
    ground(t, a) {
      const O = [K(0, 0), K(C, 0), K(C, R), K(0, R)];
      ctx.save(); ctx.globalAlpha = a * .07 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); O.forEach((p, j) => j ? ctx.lineTo(p[0], p[1] + 2) : ctx.moveTo(p[0], p[1] + 2)); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.globalAlpha = a; ctx.fillStyle = OAT; ctx.beginPath(); O.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      const st = DET.at(t), first = t < DET.RUN_END;
      prints[0].forEach(p => print(p, a));
      steps.forEach((x, j) => print(prints[j + 1], a * (first ? sm((st.prog - j - .55) / .45) : 1)));
      /* on the replay, a print gives a small ring as its sheep lands back in it */
      if (st.ph === 'replay' && st.u >= 0) {
        const j = Math.floor(st.u / STEP), f = (st.u - j * STEP - MOVE) / 22;
        if (j < NS && f > 0 && f < 1) { const p = prints[j + 1]; ctx.save(); ctx.globalAlpha = a * .45 * (1 - f); ctx.strokeStyle = steps[j].k === 0 ? RED : INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(p[0], p[1], ts * (.2 + f * .08), ts * (.085 + f * .04), 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      }
    },
    over(t, a) {
      /* the step row: one quiet tick per step of the run */
      const st = DET.at(t), bt = K(C, R), gap = 13, x0 = bt[0] - (NS - 1) * gap / 2, y = bt[1] + (MOB ? 26 : 34);
      for (let j = 0; j < NS; j++) {
        const done = st.prog >= j + 1 - 1e-6, x = x0 + j * gap;
        ctx.save(); ctx.globalAlpha = a * (done ? .7 : .22); ctx.fillStyle = done && steps[j].k === 0 ? RED : INK;
        ctx.beginPath(); ctx.arc(x, y, done ? 2.6 : 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      note(st.ph === 'rewind' ? 'rewind' : t < DET.RUN_END ? 'first run' : 'replay', x0 - 14, y, a * .8, { align: 'right' });
    },
  };
};

SC.authority = (g) => {
  const b = g.box, ids = [];
  const xd = b.x + b.w * (MOB ? .58 : .56), sl = b.h * .07;
  const top = [xd + sl, b.y], bot = [xd - sl, b.y + b.h], gy0 = .44, gy1 = .6;
  const onL = f => [lerp(top[0], bot[0], f), lerp(top[1], bot[1], f)];
  const G = onL((gy0 + gy1) / 2);
  const cw = Math.min(b.w / 4.4, b.h / 2.4), ch = cw * .5, s = Math.min(cw * .36, 40 * VS);
  const rel = MOB ? [[.13, .12], [.36, .3], [.12, .58], [.38, .74], [.14, .93]] : [[.1, .14], [.34, .3], [.13, .56], [.36, .76], [.12, .93]];
  const P = rel.map(([u, v]) => [b.x + b.w * u, b.y + b.h * v]);
  const D = [[b.x + b.w * (MOB ? .82 : .8), b.y + b.h * .26], [b.x + b.w * (MOB ? .82 : .82), b.y + b.h * .8]];
  const slots = P.map((p, k) => ({ x: p[0], y: p[1], s, a: 1, rx: cw * .16, ry: ch * .16, slot: k }));
  const holders = { 1: [0, 0], 3: [150, 1] };
  const gin = [G[0] - cw * .42, G[1] + 4], gout = [G[0] + cw * .42, G[1] + 4];
  /* out through the gate, a stand at the far patch, and back; each leg at the walking pace of the other scenes */
  const route = (home, dest) => [[0, 84, home, gin], [84, 148, gin, gout], [148, 224, gout, dest], [224, 290, dest, dest], [290, 366, dest, gout], [366, 430, gout, gin], [430, 514, gin, home]];
  return {
    slots, redSlot: 2, ids, key: 116, start: 412,
    calm(i, l) { return holders[l.slot] ? 0 : 1; },
    ext: [Math.min(b.y - 8, ...P.map(p => p[1] - s * 1.12 - 32), gin[1] - s * 1.12 - 32), Math.max(b.y + b.h + 6, ...P.concat(D).map(p => p[1] + ch * .4 + 3))],
    pose(i, l, t) {
      const h = holders[l.slot]; if (!h) return null;
      const u = (t + h[0]) % 560, R = route(P[l.slot], D[h[1]]);
      for (let k = 0; k < R.length; k++) {
        const [t0, t1, A, B] = R[k]; if (u < t0 || u >= t1) continue;
        const e = sm((u - t0) / (t1 - t0)), g2 = graze(i * 7 + 3, gT);
        /* the shuffle it has where it stands fades out as it sets off and back in as it arrives, so it never jumps */
        const home = P[l.slot], dest = D[h[1]], wob = A === B ? 1 : (A === home || A === dest ? 1 - e : 0) + (B === home || B === dest ? e : 0);
        return { x: lerp(A[0], B[0], e) + g2[0] * cw * .16 * wob, y: lerp(A[1], B[1], e) + (g2[1] * ch * .16 - g2[3]) * wob, face: A === B ? g2[2] : (B[0] >= A[0] ? 1 : -1) };
      }
      return null;
    },
    ground(t, a) {
      P.forEach(p => patch(p[0], p[1], cw * .4, ch * .4, a));
      D.forEach(p => patch(p[0], p[1], cw * .4, ch * .4, a * .7));
      /* the same dry-stone wall as every field on the hill, nearer and higher, with a gate */
      const wk = MOB ? 2.2 : 2.9;
      ctx.save(); ctx.globalAlpha = a * .5; ctx.strokeStyle = PEAT_D; ctx.lineWidth = 2.2 * wk; ctx.lineCap = 'round'; ctx.beginPath();
      for (const [f0, f1] of [[0, gy0 - .015], [gy1 + .015, 1]]) { const A = onL(f0), B = onL(f1); ctx.moveTo(A[0], A[1] - 2); ctx.lineTo(B[0], B[1] - 2); }
      ctx.stroke(); ctx.restore();
      /* seen near end-on, so its stones sit in uneven courses, some wide, some set off the line */
      const course = (A, B, sd) => drawWall(A, B, wallStones(A, B, wk, sd).map((q, j) => { const w = q[2] * (.75 + hh(sd + j, 34) * .7); return [q[0] + q[2] / 2 - w / 2 + (hh(sd + j, 35) - .5) * 2.4, q[1], w, q[3], q[4]]; }), a * .9, wk);
      course(onL(0), onL(gy0 - .015), 700); course(onL(gy1 + .015), onL(1), 800);
      [gy0, gy1].forEach(f => { const [x, y] = onL(f); post(x, y + 4, a, MOB ? 2.6 : 3.2); });
    },
    over(t, a) {
      ids.forEach((id, k) => {
        if (!holders[k]) return; const r = rend[id];
        const x = r.x + (r.face > 0 ? s * .34 : -s * .34), y = r.y - s * 1.12;
        ctx.save(); ctx.globalAlpha = a * r.a; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.moveTo(x + 4, y); ctx.lineTo(x + 12.5, y); ctx.moveTo(x + 9.5, y); ctx.lineTo(x + 9.5, y + 4); ctx.moveTo(x + 12.5, y); ctx.lineTo(x + 12.5, y + 4); ctx.stroke(); ctx.restore();
        /* the key is what the ram was handed */
        if (k === 1) { const wx = lerp(top[0], bot[0], cl01((y - top[1]) / (bot[1] - top[1]))), rt = x < wx, la = sm((Math.abs(r.x - wx) - 12) / 28); note('capability', rt ? x - 8 : x + 12, y - 22, a * r.a * .9 * la, { align: rt ? 'right' : 'left', to: [x + (rt ? -2 : 2), y - 4] }); }
      });
    },
  };
};

/* an agent: the hill's working dog, a border collie, in its working crouch, seen side on as the
   ram-mark is. Same flat ink and the same construction: bands of even width bent at bevelled
   corners, legs as wide as a ram's. A level back, a deep ruffed chest, the head carried low and
   forward with a short broad muzzle below a marked stop, small tipped ears, front legs splayed,
   hind legs gathered under, the tail out low and sweeping up at the tip. Its white is the page's
   cream: always the collar round the neck and the tail tip, the marks that say collie at any size;
   the blaze, the ruff and the front socks once it is drawn large enough to hold them. Feet on y,
   chest over x, nose toward face (1 right, -1 left); s is a ram's size. o: crouch (0..1, a shade
   lower), tail (-1..1, a flick of the tip), step (-1..1, legs swinging as it travels).
   Returns its nose and the top of its head, for its view and its label. */
function dog(x, y, s, face, a, o) {
  o = o || {};
  const f = face > 0 ? 1 : -1, c = (o.crouch || 0) * .035, tl = (o.tail || 0) * .06, sw = (o.step || 0) * .07;
  const P = (X, Y) => [x + f * X * s, y + Y * s];
  const hc = c * 1.3 + .07, nose = P(.77, -.38 + hc), head = P(.5, -.56 + hc);
  if (a <= .01) return { nose, head };
  const band = (w, pts) => { ctx.lineWidth = w * s; ctx.beginPath(); pts.forEach((q, j) => { const p = P(q[0], q[1]); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.stroke(); };
  const poly = (pts, dy) => { ctx.beginPath(); pts.forEach((q, j) => { const p = P(q[0], q[1] + (dy || 0)); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fill(); };
  const mix = (A, B, u) => [lerp(A[0], B[0], u), lerp(A[1], B[1], u)];
  const big = s > 40;
  ctx.save(); ctx.globalAlpha = a * .085 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); ctx.ellipse(x, y + s * .02, s * .64, s * .095, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = a; ctx.fillStyle = ctx.strokeStyle = INK; ctx.lineJoin = 'bevel'; ctx.lineCap = 'butt';
  /* legs: front pair splayed, one reaching; hind pair gathered under, bent at the hock */
  const fl = [[[.25, -.36 + c], [.37 + sw, 0]], [[.1, -.36 + c], [.05 - sw, 0]]];
  fl.forEach(L => band(.1, L));
  band(.1, [[-.32, -.36 + c], [-.46 + sw * .5, -.15], [-.39 + sw, 0]]);
  band(.1, [[-.2, -.36 + c], [-.33 - sw * .5, -.15], [-.26 - sw, 0]]);
  /* body, level, and the chest deep with its ruff */
  band(.21, [[-.5, -.415 + c], [.24, -.415 + c]]);
  poly([[0, -.52], [.28, -.52], [.37, -.37], [.33, -.24], [.06, -.27]], c);
  /* the neck running down from the withers to the head, carried low */
  const N0 = [.14, -.45 + c], N1 = [.44, -.39 + hc];
  band(.18, [N0, N1]);
  /* the skull, the stop, and the short broad muzzle */
  poly([[.38, -.46], [.42, -.535], [.555, -.54], [.595, -.47], [.73, -.445], [.77, -.405], [.76, -.345], [.61, -.31], [.44, -.3]], hc);
  /* the ears, small, half up, their tips folded forward */
  poly([[.415, -.5], [.43, -.585], [.46, -.615], [.535, -.61], [.575, -.565], [.52, -.57], [.51, -.5]], hc);
  /* the tail, out low behind, sweeping up at the tip */
  const T = [[-.48, -.47 + c], [-.66, -.3 + c * .5], [-.79, -.26 + c * .5], [-.91, -.32 + c * .5 - tl]];
  band(.09, T);
  /* the white */
  ctx.strokeStyle = ctx.fillStyle = BG;
  /* the collar: a ring across the neck, from the nape down through the throat into the chest */
  const M = mix(N0, N1, .5), dx = N1[0] - N0[0], dy = N1[1] - N0[1], dl = Math.hypot(dx, dy), nx = -dy / dl, ny = dx / dl;
  band(big ? .12 : .17, [[M[0] - nx * .09, M[1] - ny * .09], [M[0] + nx * .15, M[1] + ny * .15]]);
  /* the tail's white tip */
  band(.09, [mix(T[2], T[3], .3), T[3]]);
  if (big) {
    /* the ruff down the chest, the blaze down the face, the nose black at its end, white socks */
    poly([[.27, -.4], [.36, -.37], [.325, -.25], [.2, -.265]], c);
    poly([[.53, -.54], [.558, -.54], [.597, -.468], [.715, -.443], [.715, -.38], [.752, -.352], [.62, -.318], [.605, -.42], [.57, -.47]], hc);
    ctx.fillStyle = INK; poly([[.71, -.445], [.735, -.44], [.772, -.405], [.768, -.365], [.71, -.375]], hc);
    fl.forEach(L => band(.1, [mix(L[0], L[1], .74), L[1]]));
  }
  ctx.restore();
  return { nose, head };
}
/* Local. Agents read the flock: each stands on one patch, sees that patch and the two it names, and
   nothing else on the hill. Their views never overlap; each moves on to a new patch in turn. */
const LOCAL_ROTA = {};
const SC_CHECK = (g) => {
  const b = g.box, ids = [], CO = 4, NP = 12;
  const cw = Math.min(b.w * (MOB ? .96 / 3.4 : .92 / 3.9), b.h * .8 / 2.3, 210 * VS), ch = cw * .5, s = Math.min(cw * .32, 40 * VS), ds = s * 1.15, ah = ds * .6;
  const P = isoGrid(b.x + b.w * .5, b.y + b.h * .56, CO, 3, cw);
  const slots = P.map((p, k) => ({ x: p[0] + cw * .1, y: p[1] + ch * .1, s, a: 1, rx: cw * .06, ry: ch * .1, slot: k }));
  /* where the dog works a patch: at its left corner, side on, nose toward the sheep; at its right
     corner, turned, where the left would put it off the screen */
  const side = k => P[k][0] - cw * .14 - ds * 1.75 > 6 ? -1 : 1;
  const stand = k => side(k) < 0 ? [P[k][0] - cw * .14 - ds * .8, P[k][1] + ch * .08] : [P[k][0] + cw * .36 + ds * .8, P[k][1] + ch * .08];
  /* its pose at a tick: a slow seeded shift in the crouch, now and then a flick of the tail */
  const dogPose = (a2, q) => {
    if (q.walking) return { crouch: 1, step: Math.sin(q.f * .5) * (1 - sm((q.f - WALK + 14) / 14)), tail: 0 };
    const ph = hh(a2, 71) * 600, fl = ((q.f + ph) % 260) / 26;
    return { crouch: .5 + .5 * Math.sin((q.f + ph) * .021), tail: fl < 1 ? Math.sin(fl * Math.PI * 2) : 0 };
  };
  const nA = !MOB && W >= 1500 ? 3 : 2, C = 600, WALK = 80;
  /* the rota: jobs start in turn, one agent every C / nA ticks. A new job (a patch and the two
     patches it names) shares no patch with any job running when it starts, nor with that agent's
     last; of those, it takes one whose sight-lines are short, cross no other agent's, pass by no
     other agent's patch, and whose own patch keeps a patch's width from where the others stand. */
  const R = 240, jobs = LOCAL_ROTA[nA] || (LOCAL_ROTA[nA] = rota(nA));
  /* the rota is the same for every layout, so it is drawn up once for each number of agents */
  function rota(nA) {
    const jobs = Array.from({ length: nA }, () => []), rnd = mb(57);
    const uv = k => [k % CO, Math.floor(k / CO)];
    const cross = (A, B, C2, D) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(A, B, C2) * o(A, B, D) < 0 && o(C2, D, A) * o(C2, D, B) < 0; };
    const pass = (A, B, Q) => { const dx = B[0] - A[0], dy = B[1] - A[1], f = cl01(((Q[0] - A[0]) * dx + (Q[1] - A[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(A[0] + dx * f - Q[0], A[1] + dy * f - Q[1]) < .45; };
    for (let r = 0; r < R; r++) for (let a = 0; a < nA; a++) {
      const others = []; for (let o = 0; o < nA; o++) if (o !== a) { const J = o < a ? jobs[o][r] : jobs[o][r - 1]; if (J) others.push(J); }
      const busy = new Set(r ? jobs[a][r - 1] : []); others.forEach(J => J.forEach(k => busy.add(k)));
      const free = []; for (let k = 0; k < NP; k++) if (!busy.has(k)) free.push(k);
      const lines = others.flatMap(J => [[uv(J[0]), uv(J[1])], [uv(J[0]), uv(J[2])]]);
      let best = null, bs = 1e9;
      for (const h of free) for (const n1 of free) for (const n2 of free) {
        if (n1 === h || n2 <= n1 || n2 === h) continue;
        const H2 = uv(h), mine = [[H2, uv(n1)], [H2, uv(n2)]];
        let sc = Math.hypot(...uv(n1).map((x, q) => x - H2[q])) + Math.hypot(...uv(n2).map((x, q) => x - H2[q])) + rnd() * 1.6;
        for (const J of others) { const O = uv(J[0]); if (Math.abs(O[0] - H2[0]) <= 1 && Math.abs(O[1] - H2[1]) <= 1) sc += 4; for (const m of mine) if (pass(m[0], m[1], O)) sc += 5; }
        for (const m of mine) for (const l of lines) { if (cross(m[0], m[1], l[0], l[1])) sc += 6; if (pass(l[0], l[1], H2)) sc += 5; }
        if (sc < bs) { bs = sc; best = [h, n1, n2]; }
      }
      jobs[a].push(best);
    }
    return jobs;
  }
  /* agent a at tick t: its job, how far into it, how lit its view is */
  const st = (a, t) => {
    const v = t + (nA - a) * C / nA, r = Math.floor(v / C), f = v - r * C, J = jobs[a][r % R], Jp = jobs[a][(r + R - 1) % R];
    const w = ease(cl01(f / WALK)), from = stand(Jp[0]), to = stand(J[0]);
    const vis = sm((f - WALK + 10) / 40) * (1 - sm((f - C + 50) / 40));
    return { J, x: lerp(from[0], to[0], w), y: lerp(from[1], to[1], w), walking: f < WALK, f, vis, face: f < WALK && Math.abs(to[0] - from[0]) > 1 ? (to[0] >= from[0] ? 1 : -1) : -side(J[0]) };
  };
  /* how lit each patch is: its own (an agent stands on it) or named */
  const lit = t => {
    const own = new Float32Array(NP), nm = new Float32Array(NP);
    for (let a = 0; a < nA; a++) { const q = st(a, t); own[q.J[0]] = Math.max(own[q.J[0]], q.vis); nm[q.J[1]] = Math.max(nm[q.J[1]], q.vis); nm[q.J[2]] = Math.max(nm[q.J[2]], q.vis); }
    return [own, nm];
  };
  return {
    slots, redSlot: 5, ids, key: 135, start: 100,
    ext: [Math.min(...P.map(p => p[1] + ch * .14 - ah - 30)), Math.max(...P.map(p => p[1] + ch * .44 + 3))],
    pose(i, l, t) {
      const g2 = graze(i * 7 + 3, gT), [own, nm] = lit(t), o = own[l.slot], n = nm[l.slot];
      const base = i === REDI ? .55 : .22;
      return { x: l.x + g2[0] * l.rx, y: l.y + g2[1] * l.ry - g2[3], face: o > .5 ? side(l.slot) : g2[2], a: base + (1 - base) * Math.max(o, n * .55), hd: g2[4] * (1 - sm(o / .4)) };
    },
    ground(t, a) {
      const [own, nm] = lit(t);
      P.forEach((p, k) => patch(p[0], p[1], cw * .44, ch * .44, a * (.42 + .58 * Math.max(own[k], nm[k] * .6))));
      for (let a2 = 0; a2 < nA; a2++) {
        const q = st(a2, t), p = P[q.J[0]], v = q.vis * a; if (v <= .01) continue;
        /* its view: the patch it works, lit, and a short soft wedge of attention from its nose onto it */
        fillDia(p[0], p[1], cw * .44, ch * .44, GROUND2, v);
        ctx.save(); ctx.globalAlpha = v * .5; ctx.strokeStyle = INK; ctx.lineWidth = 1; dia(p[0], p[1], cw * .44, ch * .44); ctx.stroke(); ctx.restore();
        const d = dog(q.x, q.y, ds, q.face, 0, dogPose(a2, q)), [nx, ny] = d.nose, [ex, ey] = d.head;
        const tx = lerp(nx, p[0] + cw * .06, .8), ty = lerp(ny, p[1], .8), wl = Math.hypot(tx - nx, ty - ny) || 1, wx = -(ty - ny) / wl * ch * .2, wy = (tx - nx) / wl * ch * .2;
        const gr = ctx.createLinearGradient(nx, ny, tx, ty);
        gr.addColorStop(0, SHADE + Math.round(Math.min(1, .12 * SHK) * 255).toString(16).padStart(2, '0')); gr.addColorStop(1, SHADE + '00');
        ctx.save(); ctx.globalAlpha = v; ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(nx, ny);
        ctx.lineTo(tx + wx, ty + wy); ctx.lineTo(tx - wx, ty - wy); ctx.closePath(); ctx.fill(); ctx.restore();
        /* the two things it names: an outline on their ground, a dashed sight-line to each */
        q.J.slice(1).forEach(k => {
          const n = P[k]; ctx.save(); ctx.globalAlpha = v * .45; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); dia(n[0], n[1], cw * .4, ch * .4); ctx.stroke(); ctx.restore();
          dashed([[ex, ey], [n[0], n[1] - ch * .05]], v * .55);
        });
      }
    },
    over(t, a) {
      for (let a2 = 0; a2 < nA; a2++) {
        const q = st(a2, t);
        /* a sheep standing nearer than the dog stands in front of it */
        ctx.save(); const cut = new Path2D(); cut.rect(0, 0, W, H);
        rend.forEach((r, i) => { if (r.a > .01 && r.y > q.y && Math.abs(r.x - q.x) < ds * 1.3 + r.s && r.y - r.s < q.y) { const k = r.s / 225, m = new DOMMatrix().translate(r.x, r.y).scale(r.face > 0 ? -k : k, k).translate(-128, -236); cut.addPath(MARK, m); } });
        ctx.clip(cut, 'evenodd');
        dog(q.x, q.y, ds, q.face, a, dogPose(a2, q)); ctx.restore();
      }
    },
  };
};

/* Fast, in two halves. Build: a row of definitions; the checker visits each once and a kept
   stone marks its record. Then the red one changes: its stone lifts, and so does the stone of the
   one that names its signature; the checker visits just those two. Run: rams walk straight lanes. */
const SC_BUILD = (g) => {
  const b = g.box, ids = [], n = 5;
  /* one composition, sized in patch widths: the track runs under the row it serves, as long as the
     row plus a little either side, one steady gap below it; its labels share the track's left edge */
  const ov = MOB ? .25 : .45, cw = Math.min(b.w / (5.24 + 2 * ov + .1), (b.h - 24) / 2.62, MOB ? 78 : 118 * VS), ch = cw * .5, s = Math.min(cw * .36, 38 * VS);
  const stepX = cw * 1.06, x0 = b.x + b.w * .5 - (n - 1) * stepX / 2, y0 = b.y + cw * .98 + 9;
  const P = []; for (let k = 0; k < n; k++) P.push([x0 + k * stepX, y0 + (k - (n - 1) / 2) * stepX * .16]);
  const CH = 1, NM = 3;                       /* the red definition changes; definition 3 names its signature */
  const FIRST = 40, VIS = 34, F_END = FIRST + n * VIS + 40;
  const E = 50, LIFT = 26, RV = [E + 60, E + 60 + VIS * 1.6], HOLD = 170, CYC = RV[1] + VIS + HOLD;
  /* where the checker is (patch index, fractional between visits) and which records are kept */
  function at(t) {
    if (t < F_END) {
      const u = t - FIRST, pr = u / VIS;
      return { tok: u < 0 ? -1 : Math.min(n - 1, pr), ta: u < 0 ? 0 : 1 - sm((u - n * VIS + 10) / 24), kept: k => sm(pr - k - .45) * (u < 0 ? 0 : 1), lift: 0 };
    }
    const u = (t - F_END) % CYC, lift = sm((u - E) / LIFT);
    const v1 = sm((u - RV[0] - VIS * .45) / 8), v2 = sm((u - RV[1] - VIS * .45) / 8);
    let tok = -1, ta = 0;
    if (u >= RV[0] - 16 && u < RV[1] + VIS + 20) {
      ta = sm((u - RV[0] + 16) / 16) * (1 - sm((u - RV[1] - VIS) / 20));
      tok = u < RV[0] + VIS ? CH : u < RV[1] ? lerp(CH, NM, ease((u - RV[0] - VIS) / (RV[1] - RV[0] - VIS))) : NM;
    }
    return { tok, ta, lift, kept: k => k === CH ? 1 - lift * (1 - v1) : k === NM ? 1 - lift * (1 - v2) : 1, edit: u >= E - 6 && u < E + 20 ? (u - E + 6) / 26 : -1, tie: lift * (1 - sm((u - RV[1] - VIS - 40) / 40)) };
  }
  const tokXY = f => { const k = Math.floor(f), e = f - k, A = P[k], B = P[Math.min(n - 1, k + 1)]; return [lerp(A[0], B[0], e), lerp(A[1], B[1], e) - s * 1.45 - Math.sin(e * Math.PI) * 10]; };
  /* run: one straight track from post to post, parallel to the build row; rams walk it in file
     at one steady pace, no turn, no stop */
  const slope = .16, L = 3, RUNP = 300;
  const TW = (n - 1) * stepX + cw * (1 + 2 * ov), D = cw * 1.1 + 8;
  const tA = [b.x + b.w * .5 - TW / 2, y0 + D - slope * TW / 2], tB = [b.x + b.w * .5 + TW / 2, y0 + D + slope * TW / 2];
  const runAt = (k, t) => { const d = ((t / RUNP + k / L) % 1 + 1) % 1; return [lerp(tA[0], tB[0], d), lerp(tA[1], tB[1], d), d]; };
  const slots = P.map((p, k) => ({ x: p[0], y: p[1] + ch * .08, s, a: 1, rx: cw * .14, ry: ch * .14, slot: k }));
  for (let k = 0; k < L; k++) { const q = runAt(k, 0); slots.push({ x: q[0], y: q[1], s, a: 1, rx: 0, ry: 0, slot: n + k }); }
  const stone = (x, y, a) => { if (a <= .01) return; ctx.globalAlpha = a * .75; ctx.fillStyle = INK; ctx.fillRect(x - 5, y - 3, 10, 4.5); ctx.fillRect(x - 3, y - 7, 6, 4); ctx.globalAlpha = 1; };
  return {
    slots, redSlot: CH, ids, key: F_END + E + LIFT + 20, start: F_END + E - 230,
    ext: [Math.min(...P.map(p => p[1])) - s * (MOB ? 1.9 : 1.75) - 9, Math.max(tA[1], tB[1]) + (MOB ? 6 : 8) + 4],
    pose(i, l, t) {
      if (l.slot >= n) {
        const p = runAt(l.slot - n, t), edge = sm(p[2] / .05) * sm((1 - p[2]) / .05);
        return { x: p[0], y: p[1] - Math.abs(Math.sin(t * .2 + l.slot)) * 1.6, face: 1, a: edge };
      }
      const g2 = graze(i * 7 + 3, gT), st = at(t), hop = l.slot === CH && st.edit >= 0 ? Math.sin(st.edit * Math.PI) * s * .16 : 0;
      return { x: l.x + g2[0] * l.rx, y: l.y + g2[1] * l.ry - g2[3] - hop, face: g2[2], hd: g2[4] };
    },
    ground(t, a) {
      const st = at(t);
      P.forEach((p, k) => { patch(p[0], p[1], cw * .44, ch * .44, a); stone(p[0] + cw * .3, p[1] + ch * .2, a * st.kept(k)); });
      if (st.tie > .01) { const A = [P[NM][0], P[NM][1] - s * .5], B = [P[CH][0], P[CH][1] - s * .5]; dashed([A, [(A[0] + B[0]) / 2, Math.min(A[1], B[1]) - s * 1.1], B], a * .45 * st.tie, true); }
      /* the track: a worn strip of straw with a hairline either side, a post at each end */
      const hw = MOB ? 6 : 8;
      ctx.save(); ctx.globalAlpha = a * .07 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); ctx.moveTo(tA[0], tA[1] - hw + 2); ctx.lineTo(tB[0], tB[1] - hw + 2); ctx.lineTo(tB[0], tB[1] + hw + 2); ctx.lineTo(tA[0], tA[1] + hw + 2); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a; ctx.fillStyle = OAT; ctx.beginPath(); ctx.moveTo(tA[0], tA[1] - hw); ctx.lineTo(tB[0], tB[1] - hw); ctx.lineTo(tB[0], tB[1] + hw); ctx.lineTo(tA[0], tA[1] + hw); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a * .22; ctx.strokeStyle = PEAT_D; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(tA[0], tA[1] - hw); ctx.lineTo(tB[0], tB[1] - hw); ctx.moveTo(tA[0], tA[1] + hw); ctx.lineTo(tB[0], tB[1] + hw); ctx.stroke(); ctx.restore();
      post(tA[0], tA[1] + 1, a * .85, MOB ? 1.5 : 1.9); post(tB[0], tB[1] + 1, a * .85, MOB ? 1.5 : 1.9);
      note('build', tA[0], Math.min(...P.map(p => p[1])) - s * (MOB ? 1.9 : 1.75), a * .85, { align: 'left' });
      note('run', tA[0], tA[1] - s * (MOB ? 1.9 : 1.75), a * .85, { align: 'left' });
    },
    over(t, a) { const st = at(t); if (st.tok >= 0 && st.ta > .01) { const q = tokXY(st.tok); token(q[0], q[1], a * st.ta); } },
  };
};

/* Memory: four small folds on one hill. One owner: a ram stands by its crook and leaves when the
   crook goes. One region: rams that came in together are let go at once. Counted: one ram, three
   crooks and a tally; it leaves when the last crook goes. A move: the red ram changes patches and
   leaves nothing behind. Every part also reads standing still. */
SC.memory = (g) => {
  const b = g.box, ids = [];
  const cw = Math.min(b.w * .2, b.h * .3, 150 * VS), ch = cw * .5, s = Math.min(cw * .36, 46 * VS), fs = s * .74, ts = cw * .66;
  const cols = MOB ? [.26, .76] : [.25, .74], rows = MOB ? [.3, .78] : [.3, .72];
  const C4 = [[cols[0], rows[0]], [cols[1], rows[0]], [cols[0], rows[1]], [cols[1], rows[1]]].map(([u, v]) => [b.x + b.w * u, b.y + b.h * v]);
  const CY = 480;
  /* one owner */
  const O = C4[0], crO = [O[0] + cw * .4, O[1] + ch * .12];
  /* one region: a 2 x 2 fold */
  const F = C4[1], FK = (U, V) => [F[0] + (U - V) * ts / 2, F[1] + (U + V - 2) * ts / 4];
  const FP = [[.5, .5], [1.5, .5], [.5, 1.5], [1.5, 1.5]].map(([U, V]) => FK(U, V));
  /* counted */
  const S = C4[2], crS = [[-.56, -.04], [-.3, .32], [.56, -.04]].map(([u, v]) => [S[0] + u * cw, S[1] + v * ch]);
  /* a move */
  const M = C4[3], dx = cw * (MOB ? .62 : .66), MA = [M[0] - dx, M[1]], MB = [M[0] + dx, M[1] + ch * .05];
  const slots = [
    { x: O[0], y: O[1] + ch * .08, s, a: 1, rx: cw * .12, ry: ch * .12, slot: 0 },
    ...FP.map((p, k) => ({ x: p[0], y: p[1] + ts * .06, s: fs, a: 1, rx: ts * .06, ry: ts * .03, slot: 1 + k })),
    { x: S[0], y: S[1] + ch * .08, s, a: 1, rx: cw * .12, ry: ch * .12, slot: 5 },
    { x: MA[0], y: MA[1] + ch * .08, s, a: 1, rx: 0, ry: 0, slot: 6 },
  ];
  /* clocks, each vignette on its own phase so no two let go at once */
  const uO = t => t % CY, uF = t => (t + 200) % CY, uS = t => t % CY, uM = t => (t + 150) % CY;
  const ownA = t => { const u = uO(t); return { cr: 1 - sm((u - 200) / 36) + sm((u - 400) / 40), cx: sm((u - 200) / 36) * (1 - sm((u - 400) / 40)) * cw * .25, ram: 1 - sm((u - 240) / 34) + sm((u - 410) / 40) }; };
  const foldIn = (k, t) => { const u = uF(t); return sm((u - 20 - k * 30) / 24) * (1 - sm((u - 320) / 30)); };
  const cntA = t => { const u = uS(t), out = [120, 200, 280].map(t0 => 1 - sm((u - t0) / 30) + sm((u - 420) / 40)); return { cr: out, ram: 1 - sm((u - 316) / 34) + sm((u - 430) / 40) }; };
  /* the move takes 110 ticks each way, at the walking pace of the other scenes */
  const mvAt = t => { const u = uM(t); const e1 = ease(cl01((u - 120) / 110)), e2 = ease(cl01((u - 360) / 110)), e = e1 - e2; return { e, moving: (u > 120 && u < 230) || (u > 360 && u < 470), u }; };
  const arcC = [M[0], M[1] - ch * 1.15];
  const mys = [O[1] + ch * .08 - s * 1.02 - ch * .3, crO[1] - s * 1.4 * 1.18, FK(0, 0)[1] - fs - 4, S[1] - s * 1.25 - 6, qpt(MA, arcC, MB, .5)[1] - 4, ...crS.map(p => p[1] - s * 1.15 * 1.18), S[1] + ch * .08 - s * 1.02 - ch * .3,
    O[1] + ch * .5 + (MOB ? 16 : 22) + 8, FK(2, 2)[1] + (MOB ? 16 : 22) + 8, S[1] + ch * .5 + (MOB ? 16 : 22) + 8, M[1] + ch * .45 + (MOB ? 16 : 22) + 8];
  const lifted = (l, a, i) => { const g2 = graze(i * 7 + 3, gT); return { x: l.x + g2[0] * l.rx, y: l.y + g2[1] * l.ry - g2[3] - (1 - a) * ch * .3, face: g2[2], a, hd: g2[4] * sm((a - .7) / .3) }; };
  return {
    slots, redSlot: 6, ids, key: 100, start: 350, ext: [Math.min(...mys), Math.max(...mys)],
    pose(i, l, t) {
      if (l.slot === 0) return lifted(l, cl01(ownA(t).ram), i);
      if (l.slot >= 1 && l.slot <= 4) { const f = foldIn(l.slot - 1, t); return lifted(l, f, i); }
      if (l.slot === 5) return lifted(l, cl01(cntA(t).ram), i);
      const m = mvAt(t), A = [MA[0], MA[1] + ch * .08], B = [MB[0], MB[1] + ch * .08];
      if (m.moving) { const q = qpt(A, arcC, B, m.e); return { x: q[0], y: q[1], face: m.u < 300 ? 1 : -1 }; }
      const g2 = graze(77, gT), p = m.e > .5 ? B : A;
      return { x: p[0] + g2[0] * cw * .1, y: p[1] + g2[1] * ch * .1 - g2[3], face: g2[2] };
    },
    ground(t, a) {
      const lab = (txt, p, dy) => note(txt, p[0], p[1] + dy, a * .8);
      /* one owner */
      const oa = ownA(t);
      patch(O[0], O[1], cw * .44, ch * .44, a * (.35 + .65 * cl01(oa.ram)));
      crook(crO[0] + oa.cx, crO[1], s * 1.4, a * .9 * cl01(oa.cr));
      lab('one owner', O, ch * .5 + (MOB ? 16 : 22));
      /* one region */
      const fl = Math.max(...[0, 1, 2, 3].map(k => foldIn(k, t))), Q = [FK(0, 0), FK(2, 0), FK(2, 2), FK(0, 2)];
      ctx.save(); ctx.globalAlpha = a * .07 * SHK; ctx.fillStyle = SHADE; ctx.beginPath(); Q.forEach((p, j) => j ? ctx.lineTo(p[0], p[1] + 2) : ctx.moveTo(p[0], p[1] + 2)); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a; ctx.fillStyle = GROUND; ctx.beginPath(); Q.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a * .55 * fl; ctx.fillStyle = GROUND2; ctx.fill(); ctx.restore();
      const kk = MOB ? .85 : 1.05;
      wall(Q[0], Q[1], a * .7, kk, 11); wall(Q[3], Q[0], a * .7, kk, 22);
      wall(Q[1], FK(2, .7), a * .7, kk, 33); wall(FK(2, 1.3), Q[2], a * .7, kk, 44); wall(Q[2], Q[3], a * .7, kk, 55);
      const g1 = FK(2, .7), g2 = FK(2, 1.3); post(g1[0], g1[1], a * .75, kk); post(g2[0], g2[1], a * .75, kk);
      lab('one region', [F[0], FK(2, 2)[1]], MOB ? 16 : 22);
      /* counted */
      const ca = cntA(t), ra = cl01(ca.ram);
      patch(S[0], S[1], cw * .44, ch * .44, a * (.35 + .65 * ra));
      crS.forEach((p, k) => crook(p[0] - (1 - cl01(ca.cr[k])) * cw * .2 * (k === 2 ? -1 : 1), p[1], s * 1.15, a * .85 * cl01(ca.cr[k])));
      lab('shared, counted', S, ch * .5 + (MOB ? 16 : 22));
      /* a move */
      const m = mvAt(t), at2 = m.e;
      patch(MA[0], MA[1], cw * .4, ch * .4, a); patch(MB[0], MB[1], cw * .4, ch * .4, a);
      /* the path it took shows while it moves and fades in the 90 ticks after it lands */
      const tr = m.moving ? .5 : .5 * (1 - sm(((m.u >= 230 && m.u < 360 ? m.u - 230 : (m.u - 470 + CY) % CY)) / 90));
      if (tr > .01) dashed([[MA[0], MA[1] - 3], arcC, [MB[0], MB[1] - 3]], a * tr, true);
      lab('moved, not copied', [M[0], M[1]], ch * .45 + (MOB ? 16 : 22));
    },
    over(t, a) {
      /* the tally: one stroke a holder, struck off as each crook goes */
      const ca = cntA(t), r = rend[ids[5]], x0 = S[0] + cw * .3, y0 = S[1] - s * 1.25;
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ca.cr.forEach((v, k) => { const al = cl01(v); if (al <= .01) return; ctx.globalAlpha = a * .75 * al; ctx.beginPath(); ctx.moveTo(x0 + k * 5.5, y0 - 5); ctx.lineTo(x0 + k * 5.5, y0 + 5); ctx.stroke(); });
      ctx.restore();
      /* the tie: the owner's crook to its ram */
      const oa = ownA(t), ro = rend[ids[0]], tieA = a * .6 * Math.min(cl01(oa.cr), ro.a);
      if (tieA > .01) dashed([[crO[0] + oa.cx + s * .24, crO[1] - s * 1.3], [ro.x + s * .3, ro.y - s * .7]], tieA);
    },
  };
};

/* ---------- the stack trail ---------- */
/* flat ground in four corners, with the hair of shade every field has under its front edges */
function quad(Q, a, col, shade) {
  if (a <= .01) return;
  const path = dy => { ctx.beginPath(); Q.forEach((p, j) => j ? ctx.lineTo(p[0], p[1] + dy) : ctx.moveTo(p[0], p[1] + dy)); ctx.closePath(); };
  ctx.save();
  if (shade) { ctx.globalAlpha = a * .07 * SHK; ctx.fillStyle = SHADE; path(2); ctx.fill(); }
  ctx.globalAlpha = a; ctx.fillStyle = col; path(0); ctx.fill(); ctx.restore();
}
/* a walled fold over [U0, U1] x [V0, V1]. gate: [edge, f0, f1] leaves a gap between two posts on
   one edge (0 the V0 side, 1 the U1 side, 2 the V1 side, 3 the U0 side) */
function fold(K, U0, V0, U1, V1, a, k, sd, gate) {
  [[U0, V0, U1, V0], [U1, V0, U1, V1], [U1, V1, U0, V1], [U0, V1, U0, V0]].forEach((e, j) => {
    const A = K(e[0], e[1]), B = K(e[2], e[3]);
    if (!gate || gate[0] !== j) { wall(A, B, a, k, sd + j * 97); return; }
    const P = f => [lerp(A[0], B[0], f), lerp(A[1], B[1], f)], G0 = P(gate[1]), G1 = P(gate[2]);
    wall(A, G0, a, k, sd + j * 97); wall(G1, B, a, k, sd + j * 97 + 50);
    post(G0[0], G0[1] + 1, a, k * 1.3); post(G1[0], G1[1] + 1, a, k * 1.3);
  });
}
/* a ring spreading on the ground, flattened as the hill flattens every round thing */
function ripple(x, y, r, a, col, dash) {
  if (a <= .01 || r <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col || INK; ctx.lineWidth = 1.2; if (dash) ctx.setLineDash(dash); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(x, y, r, r * .5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
/* a stone carried through the air: a small flat block */
function stone(x, y, w, a) { if (a <= .01) return; ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x - w / 2, y - w * .3, w, w * .6, w * .18); ctx.fill(); ctx.restore(); }
const along = (A, B, u) => [lerp(A[0], B[0], u), lerp(A[1], B[1], u)];
/* ---------- the stack trail: one drawing, walked ----------
   The nine stops are one world, drawn in iso units and built up as the walk goes: a handler, the
   Place around it, its Store, its subscribers, its commits, the process it shares, the hosts it
   moves between, the failure it is tested against and the library it came from. A stop is a
   camera on that world and a count of how much of it stands; walking from stop to stop eases the
   camera and the count together, so nothing is redrawn, earlier layers only step back in ink. */
const camK = c => (U, V) => [c.ox + (U - V) * c.ts / 2, c.oy + (U + V) * c.ts / 4];
const lerpCam = (A, B, e) => ({ ox: lerp(A.ox, B.ox, e), oy: lerp(A.oy, B.oy, e), ts: lerp(A.ts, B.ts, e) });
/* the call's road: level on screen, through Place A's gate at (1.5, 2) */
const SPATH = d => [1.5 + d, 2 - d];
const D_IN = .8, D_START = -1.7, D_FORK = -4.4;
/* the world: Place A, the process and its two helpers, the two hosts, the controller */
const PROC = [-.7, -3.5, 10.9, 2.7];
const HELP = [[-.4, -.25, 10.6, 2.4], [-.4, -3.2, 10.6, -.55]];
const SLOTS = [[[0, 0], [3.6, 0], [7.2, 0]], [[0, -2.8], [3.6, -2.8], [7.2, -2.8]]];
const RESIDENT = [[0, 0, 'A'], [0, 1, 'B'], [1, 0, 'C']];
const ADDS = [[1, 1, 'D'], [0, 2, 'E'], [1, 2, 'F']];
const HOST_W = [-1.3, -4.1, 11.5, 3.3], EAST = [11.5, -11.5], HOST_E = [10.3, -12.8, 15.8, -8.3];
const CTRL = [3.2, -14.4, 5.8, -12.4];
const FORK = SPATH(D_FORK), GATE_E = [1.5 + EAST[0], 2 + EAST[1]], BEND = [17.3, 10.7];
const SUBSCRIBERS = [[4.25, .45], [4.45, 1.7]];
const STOP_ACT = ['handler', 'places', 'store', 'reactive', 'durable', 'packing', 'fleet', 'simulation', 'packages'];
/* a block on the ground: its top and its two near faces, flat, with a hairline round the top */
function slab(K, U0, V0, U1, V1, h, a, top, side, line) {
  if (a <= .01) return;
  const A = K(U0, V1), B = K(U1, V1), C = K(U1, V0), D = K(U0, V0), face = (P, Q, al) => { ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(P[0], P[1]); ctx.lineTo(Q[0], Q[1]); ctx.lineTo(Q[0], Q[1] + h); ctx.lineTo(P[0], P[1] + h); ctx.closePath(); ctx.fill(); };
  ctx.save(); ctx.fillStyle = side || GROUND2;
  if (h > .2) { face(A, B, a); ctx.fillStyle = OAT; face(B, C, a); }
  ctx.globalAlpha = a; ctx.fillStyle = top; ctx.beginPath(); [A, B, C, D].forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = a * (line ?? .32); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}
/* an outline on the ground: a Place not yet there, or a slot with room */
function outline(K, U0, V0, U1, V1, a, dash, col) {
  if (a <= .01) return;
  const Q = [K(U0, V0), K(U1, V0), K(U1, V1), K(U0, V1)];
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col || INK; ctx.lineWidth = 1; if (dash) ctx.setLineDash(dash); ctx.lineCap = 'round';
  ctx.beginPath(); Q.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke(); ctx.restore();
}
/* a route: live is a solid line ending in an arrow, a candidate is dashed, an unavailable one is
   dotted grey and crossed. pts: a polyline, or [P, C, Q] with bez set */
function routeLine(pts, a, kind, bez) {
  if (a <= .01) return;
  const at = u => bez ? qpt(pts[0], pts[1], pts[2], u) : (() => { const n = pts.length - 1, f = Math.min(n - 1e-6, u * n), k = Math.floor(f); return along(pts[k], pts[k + 1], f - k); })();
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = kind === 'off' ? OFF : INK; ctx.globalAlpha = a * (kind === 'live' ? .9 : kind === 'cand' ? .7 : .8);
  ctx.lineWidth = kind === 'live' ? 1.8 : 1.3; ctx.setLineDash(kind === 'cand' ? [7, 5] : kind === 'off' ? [1.2, 4.5] : []);
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  if (bez) ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.setLineDash([]);
  if (kind === 'live') { const P = at(.985), Q = at(.94), ang = Math.atan2(P[1] - Q[1], P[0] - Q[0]); ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(P[0], P[1]); ctx.lineTo(P[0] - 9 * Math.cos(ang - .42), P[1] - 9 * Math.sin(ang - .42)); ctx.lineTo(P[0] - 9 * Math.cos(ang + .42), P[1] - 9 * Math.sin(ang + .42)); ctx.closePath(); ctx.fill(); }
  if (kind === 'off') { const M = at(.5); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(M[0] - 4.5, M[1] - 4.5); ctx.lineTo(M[0] + 4.5, M[1] + 4.5); ctx.moveTo(M[0] + 4.5, M[1] - 4.5); ctx.lineTo(M[0] - 4.5, M[1] + 4.5); ctx.stroke(); }
  ctx.restore();
}
/* a node in a trace: a rounded box of hairline on cream, a name, and under it a second line */
function tnode(x, y, txt, a, o) {
  if (a <= .01) return { w: 0, h: 0 };
  o = o || {};
  const size = MOB ? 11.5 : 12.5, col = o.col || INK;
  ctx.save(); ctx.font = '600 ' + size + 'px Geist, system-ui, sans-serif';
  let w = ctx.measureText(txt).width;
  if (o.sub) { ctx.font = '500 ' + (size - 1.5) + 'px Geist, system-ui, sans-serif'; w = Math.max(w, ctx.measureText(o.sub).width); }
  const pw = w + 22, ph = o.sub ? size * 2 + 16 : size + 16;
  ctx.globalAlpha = a; ctx.fillStyle = o.fill || BG; ctx.strokeStyle = col; ctx.lineWidth = o.bold ? 1.6 : 1.1;
  ctx.beginPath(); ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, 7); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col;
  ctx.font = '600 ' + size + 'px Geist, system-ui, sans-serif'; ctx.fillText(txt, x, o.sub ? y - size * .55 : y + .5);
  if (o.sub) { ctx.globalAlpha = a * (o.subA ?? .72); ctx.font = '500 ' + (size - 1.5) + 'px Geist, system-ui, sans-serif'; ctx.fillStyle = o.subCol || INK; ctx.fillText(o.sub, x, y + size * .62); }
  ctx.restore(); return { w: pw, h: ph };
}
/* a tick in a small circle: a check that passed */
function okMark(x, y, a, col) {
  if (a <= .01) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = BG; ctx.strokeStyle = col || INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x - 3.2, y + .2); ctx.lineTo(x - .8, y + 2.6); ctx.lineTo(x + 3.4, y - 2.6); ctx.stroke(); ctx.restore();
}
function noMark(x, y, a) {
  if (a <= .01) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = BG; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 2.8, y - 2.8); ctx.lineTo(x + 2.8, y + 2.8); ctx.moveTo(x + 2.8, y - 2.8); ctx.lineTo(x - 2.8, y + 2.8); ctx.stroke(); ctx.restore();
}
/* a thin gauge: a hairline track and a fill; the bound is the label, the fill only shows use */
function gauge(x, y, w, f, a, label) {
  if (a <= .01) return;
  ctx.save(); ctx.globalAlpha = a * .3; ctx.fillStyle = INK; ctx.fillRect(x, y - .5, w, 1);
  ctx.globalAlpha = a * .85; ctx.fillRect(x, y - 1.5, w * cl01(f), 3);
  ctx.globalAlpha = a * .6; ctx.fillRect(x + w - .5, y - 4, 1, 8); ctx.restore();
  note(label, x - 8, y, a * .85, { align: 'right', size: MOB ? 10.5 : 11.5 });
}
/* the window round a stop: the world points it frames, and room in pixels it keeps above and below */
function stackFrame(S, packed) {
  if (S === 0) return {
    pts: [SPATH(D_START - .4), [2.4, -1.4], [4.1, 2]],
    top: compact() ? 28 : 48, bot: 10, side: MOB ? 28 : 36, max: MOB ? 100 : 208 * VS
  };
  const close = [[-1.2, 0], [3, -.3], [5.2, .2], [4.8, 2.2], [0, 2.4], SPATH(D_START - .4)];
  const proc = [[PROC[0], PROC[1]], [PROC[2], PROC[1]], [PROC[2], PROC[3]], [PROC[0], PROC[3]], SPATH(D_FORK - .3)];
  const fleet = [[HOST_W[0], HOST_W[1]], [HOST_W[2], HOST_W[3]], [HOST_W[0], HOST_W[3]], [HOST_W[2], HOST_W[1]], [HOST_E[2], HOST_E[1]], [HOST_E[2], HOST_E[3]], [CTRL[0], CTRL[1] - 1.4], [CTRL[2], CTRL[1] - 1.4], SPATH(D_FORK - .3), qpt(FORK, BEND, GATE_E, .5)];
  if (S <= 4) return { pts: close, top: compact() ? 24 : 40, bot: compact() ? 2 : 16, side: 34, max: MOB ? 84 : 176 * VS };
  if (S === 5) return { pts: proc, top: packed ? 96 : 40, bot: 14, side: 30, max: MOB ? 30 : 58 * VS };
  if (S === 6) return { pts: fleet, top: 34, bot: 10, side: 16, max: MOB ? 16 : 40 * VS };
  if (S === 7) return { pts: fleet, top: 30, bot: MOB ? 168 : 196, side: 16, max: MOB ? 14 : 30 * VS };
  return { pts: fleet, top: MOB ? 118 : 132, bot: 10, side: 16, max: MOB ? 14 : 32 * VS };
}
const CAPH = 34;
let SBOX = null;
function stackScene(S) {
  return (g) => {
    // On a phone the two final stops show their own working diagram.
    // The host map would occupy the same space as the clock or recipe.
    const isolate = S >= 7 && (MOB || g.box.h < 286);
    const b = g.box, packed = S === 5 && vkey('packing') === 'packing_load', fr = stackFrame(S, packed), st = stOf(packed ? 'packing_load' : STOP_ACT[S]);
    const xs = fr.pts.map(p => (p[0] - p[1]) / 2), ys = fr.pts.map(p => (p[0] + p[1]) / 4);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const ts = Math.max(6, Math.min((b.w - 2 * fr.side) / (x1 - x0), (b.h - fr.top - fr.bot - CAPH) / (y1 - y0), fr.max));
    const hgt = (y1 - y0) * ts + fr.top + fr.bot + CAPH, top = b.y + (b.h - hgt) / 2;
    const cam = { ox: b.x + b.w / 2 - (x0 + x1) / 2 * ts, oy: top + fr.top - y0 * ts, ts };
    const o = { from: null };
    const camNow = () => o.from ? lerpCam(o.from.cam, cam, ease(Math.min(1, trR))) : cam;
    const sNow = () => o.from ? lerp(o.from.s, S, ease(Math.min(1, trR))) : S;
    const K = camK(cam), sz = c => Math.max(MOB ? 8 : 10, Math.min((S === 0 ? 56 : 44) * VS, c.ts * .44));
    /* the slots: the caller always; the subscribers at their stops; a sheep in each Place once there are several */
    const slots = [];
    const home = S === 6 ? FORK : S >= 5 ? SPATH(D_FORK) : SPATH(D_START);
    { const p = K(home[0], home[1]); slots.push({ x: p[0], y: p[1], s: sz(cam), a: 1, rx: 0, ry: 0, slot: 'call' }); }
    if (S === 3 || S === 4) SUBSCRIBERS.forEach((w, k) => { const p = K(w[0], w[1]); slots.push({ x: p[0], y: p[1], s: sz(cam), a: 1, rx: ts * .03, ry: ts * .015, slot: 'sub' + k }); });
    if (S >= 5) RESIDENT.concat(S === 5 ? ADDS : []).forEach(([h, k, nm]) => {
      const [U0, V0] = SLOTS[h][k], east = S >= 6 && nm === 'A' && fleetSide(stOf('fleet'), sT) === 1;
      const p = east ? K(U0 + EAST[0] + .9, V0 + EAST[1] + .9) : K(U0 + .9, V0 + .9);
      slots.push({ x: p[0], y: p[1], s: sz(cam) * .8, a: 1, rx: ts * .05, ry: ts * .02, slot: 'res' + nm });
    });
    return Object.assign(o, {
      slots, redSlot: 0, ids: [], key: [95, 175, 175, 260, 175, 40, 300, 330, 220][S], start: 0, stack: S,
      ext: isolate ? [b.y, b.y + b.h] : [top, top + hgt],
      view: () => ({ cam: camNow(), s: sNow() }),
      cap: t => stackCap(S, st, t, packed),
      pose(i, l, t) {
        if (isolate) return { x: l.x, y: l.y, s: l.s, a: 0, face: 1 };
        const c = camNow(), Kc = camK(c), sh = sz(c);
        if (l.slot === 'call') { const q = callerAt(S, st, t); const p = Kc(q.w[0], q.w[1]); return { x: p[0], y: p[1] - q.hop * sh * .16, face: q.face, s: sh, hd: 0 }; }
        if (l.slot.startsWith('sub')) {
          const k = +l.slot[3], ch = reactAt(st, t), w = SUBSCRIBERS[k], p = Kc(w[0], w[1]), g2 = graze(i * 7 + 3, gT);
          const hop = Math.sin(cl01((ch.u - 110) / 22) * Math.PI) * sh * .22;
          return { x: p[0] + g2[0] * 2, y: p[1] - hop, face: -1, s: sh, hd: ch.u > 40 && ch.u < 140 ? 0 : g2[4] };
        }
        const nm = l.slot.slice(3), R = RESIDENT.concat(ADDS).find(r => r[2] === nm), [U0, V0] = SLOTS[R[0]][R[1]];
        const east = nm === 'A' && S >= 6 && fleetSide(stOf('fleet'), t) === 1, g2 = graze(i * 7 + 3, gT);
        const p = east ? Kc(U0 + EAST[0] + .9, V0 + EAST[1] + .9) : Kc(U0 + .9, V0 + .9);
        let al = 1; if (S === 5) { const j = ADDS.findIndex(r => r[2] === nm); if (j >= 0) al = addedAt(st, t, j); }
        if (S >= 6 && nm === 'A') { const ph = fleetPhase(stOf('fleet'), t); if (ph.p >= 2 && ph.p < 4) al = .35; }
        return { x: p[0] + g2[0] * 2, y: p[1] + g2[1] - g2[3], face: g2[2], s: sh * .8, a: al, hd: g2[4] };
      },
      ground(t, a) { if (isolate) return; SBOX = b; stackDraw(camNow(), sNow(), S, st, t, a, 'ground', packed); },
      over(t, a) { SBOX = b; stackDraw(camNow(), sNow(), S, st, t, a, 'over', packed, isolate); },
    });
  };
}
/* state read back from the controls, each as ticks since it was pressed */
const CALLP = 420;
function callU(st, t) {
  if (reduced) return st.call !== undefined ? 175 : 95;
  const u = t - (st.call ?? 24); return u < 0 ? -1 : u % CALLP;
}
/* one call: in along the road (0..70), at the handler, and back out; at Durable it waits for its commit */
function callerAt(S, st, t) {
  if (S >= 5 && S !== 6) { const w = SPATH(D_FORK); return { w, face: 1, hop: 0 }; }
  if (S === 6) return fleetCaller(stOf('fleet'), t);
  const u = callU(st, t), wait = S === 4 ? 100 : 40, cut = S === 4 ? cutAt(st, t) : null;
  let d = D_START, face = 1, hop = 0;
  if (cut && cut.u >= 0 && cut.u < 230) return { w: SPATH(D_START), face: 1, hop: 0 };
  if (u >= 0) {
    if (u < 70) { d = lerp(D_START, D_IN, sm(u / 70)); hop = Math.abs(Math.sin(u * .18)) * .5; }
    else if (u < 70 + wait) { d = D_IN; face = 1; }
    else if (u < 140 + wait) { d = lerp(D_IN, D_START, sm((u - 70 - wait) / 70)); face = -1; hop = Math.abs(Math.sin(u * .18)) * .5; }
  }
  return { w: SPATH(d), face, hop };
}
function callPhase(S, st, t) {
  const u = callU(st, t), wait = S === 4 ? 100 : 40;
  if (u < 0 || u >= 140 + wait) return { ph: 'idle', u };
  return { ph: u < 70 ? 'in' : u < 70 + wait ? 'at' : 'out', u, wait };
}
function reactAt(st, t) {
  if (reduced) return st.change !== undefined ? { u: 999, k: st.k || 0 } : { u: -1, k: -1 };
  const c = st.change ?? 140; return { u: t - c, k: st.k || 0 };
}
function cutAt(st, t) { if (st.cut === undefined) return null; return { u: reduced ? 400 : t - st.cut }; }
function addedAt(st, t, j) {
  const n = st.n || 0; if (j >= n) return 0;
  if (reduced || j < n - 1) return 1; return sm((t - st.add) / 40);
}
const FLEET_T = [0, 80, 170, 250];
function fleetPhase(fs, t) {
  if (reduced) { const k = fs.k || 0; return { p: k, from: fs.side0 || 0, u: 999 }; }
  if (fs.m === undefined) return { p: 0, from: fs.side0 || 0, u: -1 };
  const u = t - fs.m; let p = 0; for (let j = 0; j < 4; j++) if (u >= FLEET_T[j]) p = j + 1;
  return { p, from: fs.side0 || 0, u };
}
function fleetSide(fs, t) { const ph = fleetPhase(fs, t); return ph.p >= 2 ? 1 - ph.from : ph.from; }
function servingHost(ph) { return ph.p < 2 ? ph.from : ph.p >= 4 ? 1 - ph.from : -1; }
function fleetCaller(fs, t) {
  const ph = fleetPhase(fs, t), live = servingHost(ph);
  if (live < 0 || reduced) return { w: FORK, face: 1, hop: 0 };
  const u = (t + 400) % 360, east = live === 1;
  const go = f => east ? (f < .85 ? qpt(FORK, BEND, GATE_E, f / .85) : along(GATE_E, [GATE_E[0] + .5, GATE_E[1] - .5], (f - .85) / .15)) : SPATH(lerp(D_FORK, D_IN - .2, f));
  if (u < 130) return { w: go(sm(u / 130)), face: 1, hop: Math.abs(Math.sin(u * .18)) * .5 };
  if (u < 170) return { w: go(1), face: 1, hop: 0 };
  if (u < 300) { const f = 1 - sm((u - 170) / 130), w = go(f); return { w, face: -1, hop: Math.abs(Math.sin(u * .18)) * .5 }; }
  return { w: FORK, face: 1, hop: 0 };
}
function stackCap(S, st, t, packed) {
  switch (S) {
    case 0: return 'One call · compute takes x and returns Ok(x)';
    case 1: return 'Place A · one compute entry, bounded in bytes and steps';
    case 2: return st.tiered ? 'Tiered · sealed pages in packs, a bounded cache above' : 'Place A · the items table in its Store';
    case 3: return reactAt(st, t).u >= 110 ? 'One durable change · both subscribers get the row' : 'Two subscribers · one shared view of leases';
    case 4: {
      const cut = cutAt(st, t);
      if (!cut) return 'Reply sent after the commit is durable';
      if (cut.u < 110) return 'Power cut · reopening the Store…';
      return 'Cut ' + st.runs + ' · every acknowledged commit survived';
    }
    case 5: if (packed) return 'Packed code · one installed image, separate bindings for each Place';
      return (st.n || 0) >= 3 && (reduced || t - st.add > 20) ? 'Full · neither helper has room' : st.n ? 'Added to the helper with most room' : 'One process · three Places on two helper units';
    case 6: { const fs = stOf('fleet'), ph = fleetPhase(fs, t), side = ['west', 'east'], src = side[ph.from], dst = side[1 - ph.from];
      return [
        'Place A serves on the ' + src + ' host',
        'The controller records a permit to move A ' + dst,
        'The ' + dst + ' host claims the Store head · old writer fenced',
        'The ' + dst + ' host prepares to serve Place A',
        'Place A serves on the ' + dst + ' host',
      ][ph.p]; }
    case 7:
      if (!st.runs) return 'Illustration · one seed keeps the same sectors on both runs';
      if (!reduced && t - st.replay < 265) return 'Replaying the cut with the same seed…';
      return 'Replay ' + st.runs + ' · the same sectors survived both runs';
    default: return st.ceiling ? 'Bytes match · checking refuses the reach beyond its ceiling' : st.comment ? 'Comment edited · library root changed, function revision same' : 'Library root → recipe → native image · each edge verified';
  }
}
/* how present a layer is at count s: it comes in as the walk reaches its stop and steps back once
   the walk goes on (vis), and its own words show only at its own stop (own) */
const lvis = (s, L) => cl01(s - L + 1);
const lback = (s, L, f) => 1 - (f ?? .55) * cl01(s - L);
const lown = (s, L) => cl01(s - L + 1) * (1 - cl01(s - L));
function stackDraw(c, s, S, st, t, a, layer, packed, isolate) {
  const K = camK(c), ts = c.ts, wk = Math.max(.55, Math.min(1.35, ts / 92)), fs = stOf('fleet');
  const near = cl01((ts - 44) / 30);              /* the Place's inner detail reads only when it is drawn large */
  const side = s >= 5.5 ? fleetSide(fs, t) : 0, fph = s >= 5.5 ? fleetPhase(fs, t) : { p: 0, from: 0 };
  const A0 = side === 1 && S >= 6 ? EAST : [0, 0];
  const subscriberPaths = () => {
    const { k } = reactAt(stOf('reactive'), t);
    const [x, y] = K(1.5, .95);
    const origin = [x - 6, y + ts * .34 * ((k === 1 ? 3 : 1) + .7) / 4.4 + 2];
    return SUBSCRIBERS.map(w => {
      const [px, py] = K(...w);
      return [origin, [px - 6, py - ts * .14]];
    });
  };
  if (layer === 'ground') {
    /* the hosts (Fleet) */
    const hv = lvis(s, 6) * a;
    if (hv > .01) {
      slab(K, HOST_W[0], HOST_W[1], HOST_W[2], HOST_W[3], ts * .22, hv * .95, HILL, GROUND2);
      slab(K, HOST_E[0], HOST_E[1], HOST_E[2], HOST_E[3], ts * .22, hv * .95, HILL, GROUND2);
      outline(K, CTRL[0], CTRL[1], CTRL[2], CTRL[3], hv * .5);
      slab(K, CTRL[0], CTRL[1], CTRL[2], CTRL[3], ts * .12, hv, HILL, GROUND2);
    }
    /* the process and its two helper units (Packing) */
    const pv = lvis(s, 5) * a;
    if (pv > .01) {
      slab(K, PROC[0], PROC[1], PROC[2], PROC[3], ts * .14, pv * lback(s, 5, .2), GROUND, GROUND2, .4);
      HELP.forEach(H => { quad([K(H[0], H[1]), K(H[2], H[1]), K(H[2], H[3]), K(H[0], H[3])], pv * .9, MOSS, true); outline(K, H[0], H[1], H[2], H[3], pv * .35); });
      /* the slots: a Place where one lives, an outline where there is room */
      const full = new Set(RESIDENT.map(r => r[0] + ':' + r[1])); const nA = st.n || 0;
      SLOTS.forEach((row, h) => row.forEach(([U0, V0], k) => {
        const id = h + ':' + k, j = S === 5 ? ADDS.findIndex(r => r[0] === h && r[1] === k) : -1, ad = j >= 0 ? addedAt(st, t, j) : 0;
        if (h === 0 && k === 0) return;
        if (full.has(id) || ad > 0) { const f = full.has(id) ? 1 : ad; outline(K, U0, V0, U0 + 3, V0 + 2, pv * .5 * (1 - f), [3, 4]); quad([K(U0, V0), K(U0 + 3, V0), K(U0 + 3, V0 + 2), K(U0, V0 + 2)], pv * f, HILL, true); fold(K, U0, V0, U0 + 3, V0 + 2, pv * f * .85, wk, 900 + h * 40 + k * 7, [2, .4, .6]); }
        else outline(K, U0 + .15, V0 + .15, U0 + 2.85, V0 + 1.85, pv * .45, [3, 4]);
      }));
    }
    /* Place A: on the west host until a move lands it on the east */
    const fv = lvis(s, 1) * a;
    const moving = S >= 6 && fph.p >= 2 && fph.p < 4;
    const drawA = (O, al, ghost) => {
      if (al <= .01) return;
      const U0 = O[0], V0 = O[1];
      if (ghost) { outline(K, U0, V0, U0 + 3, V0 + 2, al * .6, [4, 4]); return; }
      quad([K(U0, V0), K(U0 + 3, V0), K(U0 + 3, V0 + 2), K(U0, V0 + 2)], al, HILL, true);
      fold(K, U0, V0, U0 + 3, V0 + 2, al * .9, wk * (s < 4.5 ? 1.25 : 1), 300, [2, .4, .6]);
    };
    if (S >= 6) {
      const west = [0, 0], east = EAST, src = fph.from ? east : west, dst = fph.from ? west : east;
      if (fph.p < 2) { drawA(src, fv, false); if (fph.p === 1) drawA(dst, fv * .8, true); }
      else if (fph.p < 4) { drawA(src, fv * .5, true); drawA(dst, fv * .6, false); }
      else { drawA(dst, fv, false); drawA(src, fv * .5, true); }
    } else drawA([0, 0], fv, false);
    /* inside Place A: the handler, the Store's table, the commit row */
    const inA = (U, V) => K(A0[0] + U, A0[1] + V), ia = a * (S >= 6 && moving ? .35 : 1);
    /* the handler: a small plinth between two posts */
    { const hv2 = lvis(s, 0) * ia * lback(s, 0, .35) * (s > 4.5 ? .6 + .4 * near : 1);
      if (hv2 > .01) { slab(inA, 2.3, .55, 2.85, 1.05, ts * .1, hv2, OAT, GROUND2, .5); const p0 = inA(2.3, .55), p1 = inA(2.85, .55); post(p0[0], p0[1], hv2, wk * 1.2); post(p1[0], p1[1], hv2, wk * 1.2); } }
    /* the Store: the items table as a short block, its rows on its face */
    { const sv = lvis(s, 2) * ia * lback(s, 2, .3);
      if (sv > .01) {
        const H2 = ts * .34, tier = S === 2 && st.tiered ? sm(reduced ? 1 : (t - st.tiered) / 30) : 0;
        slab(inA, .35, .3, 1.5, .95, H2, sv, BG, GROUND2, .45);
        if (near > .05) {
          const A = inA(.35, .95), B = inA(1.5, .95), rows = 4, hit = S >= 3 && S <= 4 ? reactAt(stOf('reactive'), t) : null;
          for (let r = 0; r < rows; r++) {
            const f = (r + .7) / (rows + .4), y0 = lerp(0, H2, f);
            const pulse = S === 3 && hit && hit.u >= 0 && hit.u < 60 && r === (hit.k ? 3 : 1) ? .5 + .5 * Math.sin(hit.u * .3) : 0;
            ctx.save(); ctx.globalAlpha = sv * near * (.32 + pulse * .6); ctx.strokeStyle = pulse ? RED : INK; ctx.lineWidth = pulse ? 2 : 1;
            ctx.beginPath(); ctx.moveTo(A[0] + 4, A[1] + y0 + 2); ctx.lineTo(B[0] - 4, B[1] + y0 + 2); ctx.stroke(); ctx.restore();
          }
        }
        if (tier > .01) {
          /* Tiered: sealed pages in packs behind the fold, a bounded cache on the table, a page coming up */
          slab(K, -.1, -1.75, 2.6, -.9, ts * .12, sv * tier, OAT, GROUND2, .45);
          for (let k = 0; k < 6; k++) { const U = .1 + k * .42; slab(K, U, -1.6, U + .3, -1.05, ts * .16, sv * tier * .9, BG, GROUND2, .6); }
          slab(inA, .55, .4, 1.05, .8, ts * .2, sv * tier, OAT, GROUND2, .6);
        }
      } }
    /* Durable: the commit row along the front of the table */
    { const dv = lvis(s, 4) * ia * lback(s, 4, .4);
      if (dv > .01) {
        const cut = S === 4 ? cutAt(st, t) : null, ph = S === 4 ? callPhase(4, st, t) : { ph: 'idle' }, cu = cut ? cut.u : -1;
        for (let k = 0; k < 6; k++) {
          const p = inA(.4 + k * .2, 1.35); let al = 1, hatch = false;
          if (k === 4) { al = cu >= 0 ? 1 : ph.ph === 'at' ? sm((ph.u - 90) / 10) : ph.ph === 'out' ? 1 : 0; hatch = cu >= 0; }
          if (k === 5) al = cu >= 0 ? 1 - sm(cu / 30) : 0;
          if (al <= .01) continue;
          const w = Math.max(5, ts * .13);
          if (hatch) { ctx.save(); ctx.globalAlpha = dv; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.roundRect(p[0] - w / 2, p[1] - w * .3, w, w * .6, w * .18); ctx.stroke(); ctx.restore(); }
          else stone(p[0], p[1], w, dv * al * (k === 5 ? .4 : .8));
        }
      } }
    /* the road: the call's way in to Place A's gate */
    { const rv = a * lvis(s, 0) * (s > 5.5 ? 1 - cl01(s - 5.5) : 1);
      if (rv > .01) dashed([K(...SPATH(S >= 5 || s > 4.5 ? D_FORK : D_START - .2)), K(...SPATH(.1))], rv * .5); }
    const rv = lown(s, 3) * a + (S === 4 ? .5 * lvis(s, 3) * a * (1 - cl01(s - 4)) : 0);
    if (rv > .01 && near > .05) {
      for (const points of subscriberPaths()) dashed(points, rv * .4);
    }
    return;
  }
  /* ---------- over the flock: tokens, gauges, routes, words ---------- */
  const lab = L => lown(s, L) * a;
  const inA = (U, V) => K(A0[0] + U, A0[1] + V), r = rend[REDI];
  /* the call: what it carries, and the bounds it runs under */
  if (!isolate) {
  if (S <= 4 && s < 5) {
    const ph = callPhase(S, st, t), cut = S === 4 ? cutAt(st, t) : null, cutting = cut && cut.u >= 0 && cut.u < 230;
    if (!cutting && r.a > .1) {
      const ret = ph.ph === 'out' || (ph.ph === 'at' && ph.u > 70 + ph.wait - 10), show = ph.ph !== 'idle';
      const bx = r.x + (r.face > 0 ? r.s * .55 : -r.s * .55), by = r.y - r.s * .95;
      ctx.save(); ctx.globalAlpha = a * (show ? 1 : .55); ctx.fillStyle = BG; ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.roundRect(bx - 6, by - 6, 12, 12, 2.5); ctx.fill(); ctx.stroke(); if (ret) { ctx.fillStyle = INK; ctx.fillRect(bx - 3, by - 3, 6, 6); } ctx.restore();
      note(ret ? 'Ok(x)' : 'x', bx, by - 17, a * (show || ph.ph === 'idle' ? .95 : 0), { size: MOB ? 11 : 12 });
    }
  }
  /* Handler */
  if (!(S === 4 && MOB)) { const p = inA(2.85, .8); note('compute', p[0] + ts * .5, p[1] - ts * .36, a * (lvis(s, 0) * (s < 4 ? 1 : 1 - cl01(s - 4))) * (s > 1 ? .7 : 1), { align: 'left', to: [p[0] + 2, p[1] - ts * .06] }); }
  /* Place: its name over the back corner, its bounds by the gate */
  { const la = lvis(s, 1) * a * (S >= 6 ? 1 : 1);
    if ((S <= 5 || s < 6) && !(MOB && [1,2,4].includes(S))) { const p = K(0, .7); note('Place A', p[0] - ts * .3, p[1] - ts * .3, la * (MOB ? 1 - cl01(s - 4) : s < 5 ? 1 : 1 - cl01(s - 5)), { align: 'right' }); }
    const gl = lab(1);
    if (gl > .01) {
      const G = K(...SPATH(-.9)), ph = callPhase(1, st, t), inside = ph.ph === 'at' ? sm((ph.u - 70) / 14) : ph.ph === 'in' ? sm((ph.u - 55) / 15) : ph.ph === 'out' ? 1 - sm((ph.u - 110) / 20) : 0;
      const w = Math.min(84, ts * .9), x = G[0] - ts * .1, y = G[1] - ts * .62 - 26;
      gauge(x, y, w, inside * .38, gl, 'bytes 65536'); gauge(x, y + 16, w, inside * (ph.ph === 'at' ? .2 + .3 * sm((ph.u - 70) / 30) : .5 * inside), gl, 'steps 1000');
    }
  }
  /* Store */
  { const la = lab(2), p = inA(.9, .3);
    if (la > .01) {
      const tier = st.tiered ? sm(reduced ? 1 : (t - st.tiered) / 30) : 0;
      note('items', p[0] - ts * .55, p[1] - ts * .78 - 6, la * (1 - tier * .2), { align: 'right', sub: 'key u64 · value u64', to: [p[0] - ts * .15, p[1] - ts * .2] });
      if (tier > .01) {
        const q = K(1.25, -1.75); note('packs', q[0] + ts * .55, q[1] - ts * .3, la * tier, { align: 'left', sub: 'sealed pages' });
        const cch = inA(.8, .4); note('cache', cch[0] + ts * .5, cch[1] - ts * .5, la * tier, { align: 'left', to: [cch[0] + 4, cch[1] - ts * .22] });
        if (!reduced) { const u = ((t - st.tiered) % 150) / 70; if (u < 1) { const A = K(.85, -1.35), B = inA(.8, .6), e = sm(u); stone(lerp(A[0], B[0], e), lerp(A[1], B[1], e) - Math.sin(e * Math.PI) * ts * .5 - ts * .25, Math.max(6, ts * .14), la * tier * Math.sin(e * Math.PI)); } }
      }
    }
  }
  { const la = lab(3);
    if (la > .01) {
      const ch = reactAt(st, t), tag = inA(1.6, 1.05);
      if (ch.u >= 30) { note('durable', tag[0] + ts * .35, tag[1] + ts * .1, la * sm((ch.u - 30) / 12) * (reduced ? 1 : 1 - sm((ch.u - 200) / 40)), { align: 'left' }); okMark(tag[0] + ts * .2, tag[1] + ts * .1, la * sm((ch.u - 30) / 12) * (reduced ? 1 : 1 - sm((ch.u - 200) / 40))); }
      if (ch.u >= 60 && ch.u < 110 && !reduced) {
        const f = sm((ch.u - 60) / 50);
        ctx.save(); ctx.globalAlpha = la; ctx.fillStyle = RED;
        for (const [start, end] of subscriberPaths()) {
          const [x, y] = along(start, end, f);
          ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      for (const w of SUBSCRIBERS) {
        const [x, y] = K(...w);
        note('subscriber', x + ts * .26, y - ts * .14, la * .9, { align: 'left' });
      }
    }
  }
  /* Durable: the commit marks, a cut and the reopened Store */
  { const la = lab(4);
    if (la > .01) {
      const ph = callPhase(4, st, t), cut = cutAt(st, t), cu = cut ? cut.u : -1, p = inA(1.4, 1.35);
      if (cu < 0 || cu >= 230) {
        const dur = ph.ph === 'at' ? sm((ph.u - 120) / 10) : ph.ph === 'out' ? 1 : 0, sent = ph.ph === 'out' ? 1 : ph.ph === 'at' ? sm((ph.u - 160) / 10) : 0;
        const q = inA(1.6, 1.35); okMark(q[0] + 4, q[1] - 2, la * dur); note('durable', q[0] + 16, q[1] - 2, la * dur, { align: 'left' });
        note('reply sent', q[0] + 16, q[1] + 16, la * sent, { align: 'left' });
        note('commits', inA(.3, 1.35)[0] - 12, inA(.3, 1.35)[1], la * .85, { align: 'right' });
      } else {
        const q = inA(1.25, 1.35);
        note('may survive', q[0] + ts * .3, q[1] + ts * .32, la * sm(cu / 20), { align: 'left', to: [q[0] - 2, q[1] + 3] });
        note(cu < 110 ? 'power cut' : 'reopened', inA(1.5, -.1)[0], inA(1.5, -.1)[1] - ts * .3, la * (cu < 110 ? sm(cu / 8) : sm((cu - 110) / 15)) * (1 - sm((cu - 200) / 30)), { col: cu < 110 ? RED : INK });
      }
    }
  }
  /* Packing: the helper units and their room */
  { const la = lab(5) * (packed ? .6 : 1);
    if (la > .01) {
      const p1 = K(HELP[0][0], HELP[0][3]), p2 = K(HELP[1][0], HELP[1][1]);
      note('helper 1', p1[0] - 8, p1[1] - 4, la, { align: 'right' });
      note('helper 2', p2[0] - 8, p2[1] - 4, la, { align: 'right' });
      /* the process is named at its right corner, or under its front corner where the screen ends first */
      const pr = K(PROC[2], PROC[1]);
      if (MOB || pr[0] + 8 + 80 > W - 12) { const pf = [[PROC[0], PROC[1]], [PROC[2], PROC[1]], [PROC[2], PROC[3]], [PROC[0], PROC[3]]].map(q => K(q[0], q[1])).reduce((m, q) => q[1] > m[1] ? q : m);
        if (pf[0] + 14 + 80 <= W - 8) note('one process', pf[0] + 14, pf[1] + 2, la * .9, { align: 'left' }); else note('one process', pf[0], pf[1] + 14, la * .9); }
      else note('one process', pr[0] + 8, pr[1] - 10, la * .9, { align: 'left' });
      RESIDENT.concat(ADDS).forEach(([h, k, nm], j) => {
        const [U0, V0] = SLOTS[h][k], add = j >= 3 ? addedAt(st, t, j - 3) : 1; const q = K(U0 + 1.5, V0 - .05);
        note(nm, q[0], q[1] - ts * .1 - 9, la * add);
      });
      if (!packed && st.n && !reduced) { const j = Math.min(2, st.n - 1), u = t - st.add; if (u < 60 && st.n <= 3) { const [h, k] = ADDS[j]; const q = K(SLOTS[h][k][0] + 1.5, SLOTS[h][k][1] + 1); ripple(q[0], q[1], ts * (.4 + u / 40), la * (1 - u / 60)); } }
    }
    if (packed) {
      const li = lab(5); const img = K(2.2, -5.6), X = img[0], Y = img[1] - 30;
      [[0, 0], [3.6, 0], [0, -2.8]].forEach(([U0, V0], j) => {
        const g2 = K(U0 + 1.5, V0 + .3); ctx.save(); ctx.globalAlpha = li * .6; ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(X, Y + 14); ctx.quadraticCurveTo(g2[0], Y + 40, g2[0], g2[1] - ts * .3); ctx.stroke(); ctx.restore();
        note('bindings', g2[0], g2[1] - ts * .3 - 9, li * .9, { size: MOB ? 10.5 : 11.5 });
      });
      tnode(X, Y, 'installed image', li, { bold: true, sub: 'native code, shared' });
    }
  }
  /* Fleet: the controller, the routes, tenure on each side */
  { const fv = lvis(s, 6) * a, la = lab(6);
    if (fv > .01) {
      const west = HOST_W, east = HOST_E, pW = K(west[0], west[3]), pE = K(east[0], east[3]);
      /* phone-wide the hosts are small: west host is lifted clear of the route into it, and east host
         is named under its own diamond so it never lands on the west one */
      note('west host', pW[0] - 8, pW[1] + ts * .1 - (MOB ? 11 : 0), fv * .9, { align: 'right' });
      if (MOB) { const eb = K(east[2], east[3]); note('east host', eb[0], eb[1] + 12, fv * .9); }
      else note('east host', pE[0] - 8, pE[1] + ts * .1, fv * .9, { align: 'right' });
      const cp = K((CTRL[0] + CTRL[2]) / 2, CTRL[1]);
      note('controller', cp[0], cp[1] - ts * .2 - 30, fv, { sub: 'fleet.places' });
      note(fph.p === 1 ? 'Permit saved' : fph.p === 2 ? 'Checking head' : 'A · head → ' + (side ? 'east' : 'west'), cp[0], cp[1] - ts * .2 + 2, fv * (fph.p === 3 && !reduced ? .55 + .45 * Math.sin((t - fs.m) * .3) : 1), { size: MOB ? 10.5 : 11.5, col: INK });
      /* routes: from the fork to each host's gate for Place A */
      const F = K(...FORK), GW = K(1.5, 2), GE = K(...GATE_E), BZ = K(...BEND);
      const live = servingHost(fph);
      const kindOf = sd => live === sd ? 'live' : fph.p >= 1 && fph.p < 4 && sd !== fph.from ? 'cand' : 'off';
      const ra = fv * (S >= 7 ? .5 : 1);
      routeLine([F, GW], ra, kindOf(0)); routeLine([F, BZ, GE], ra, kindOf(1), true);
      const ten = sd => sd === fph.from
        ? (fph.p < 2 ? 'Serving' : 'Fenced')
        : ['Vacant', 'Target', 'Claimed', 'Opening', 'Serving'][fph.p];
      const tW = K(3.1, -.2), tE = K(EAST[0] + 3.1, EAST[1] - .2);
      note(ten(0), tW[0] + 6, tW[1] - 6, la, { align: 'left', size: MOB ? 10.5 : 11.5, sub: MOB ? '' : 'tenure' });
      note(ten(1), Math.min(tE[0] + 6, W - 58), tE[1] - 6, la, { align: 'left', size: MOB ? 10.5 : 11.5, sub: MOB ? '' : 'tenure' });
      note('A', K(A0[0] + 1.5, A0[1] - .05)[0], K(A0[0] + 1.5, A0[1] - .05)[1] - ts * .1 - 9, fv * (S >= 6 ? 1 : 0));
      if (la > .01 && !MOB) {
        /* the legend: line and shape, so the routes read without colour (phone-wide the caption names the route) */
        const lx = K(HOST_E[0], HOST_E[3])[0] + 10, ly = K(HOST_E[2], HOST_E[3])[1] + ts * .22 + 22;
        [['live', 'live route'], ['cand', 'candidate'], ['off', 'unavailable']].forEach(([k, txt], j) => { const y = ly + j * 17; routeLine([[lx, y], [lx + 26, y]], la * .9, k); note(txt, lx + 34, y, la * .85, { align: 'left', size: MOB ? 10.5 : 11.5 }); });
      }
    }
  }
  }
  /* Simulation: the virtual clock, the torn write's sectors, and the same seed run twice */
  { const la = lab(7);
    if (la > .01) {
      const bot = isolate ? SBOX.y + Math.max(12, (SBOX.h - 120) / 2) : Math.max(...[[HOST_W[2], HOST_W[3]], qpt(FORK, BEND, GATE_E, .5)].map(p => K(p[0], p[1])[1])) + 30;
      const cxm = isolate ? SBOX.x + SBOX.w / 2 : (K(HOST_W[0], HOST_W[3])[0] + K(HOST_E[2], HOST_E[1])[0]) / 2;
      const Wd = Math.min(MOB ? W - 40 : 560, W - 40, isolate ? SBOX.w : W), x0 = cxm - Wd / 2, lw = MOB ? 44 : 52, sx = x0 + lw, sw = Wd - lw;
      const u = reduced ? 999 : t - (st.replay ?? 10), RUN = 150;
      /* the clock: write, cut, reopen */
      const ty = bot + 6, mk = [[.12, 'write'], [.52, 'cut'], [.82, 'reopen']];
      ctx.save(); ctx.globalAlpha = la * .5; ctx.fillStyle = INK; ctx.fillRect(sx, ty - .5, sw, 1); ctx.restore();
      mk.forEach(([f, txt]) => { const x = sx + sw * f; ctx.save(); ctx.globalAlpha = la * .8; ctx.fillStyle = txt === 'cut' ? RED : INK; ctx.fillRect(x - .75, ty - 5, 1.5, 10); ctx.restore(); note(txt, x, ty - 14, la, { size: MOB ? 10.5 : 11.5, col: txt === 'cut' ? RED : INK }); });
      note(MOB ? 'clock' : 'virtual clock', x0 + lw - 10, ty, la * .7, { align: 'right', size: MOB ? 10 : 11 });
      /* the sectors: four blocks of eight; block 1 is not rewritten */
      const gap = 6, cw = (sw - 3 * gap) / 32, chh = MOB ? 12 : 14;
      const kept = j => hh(9, j) < .45, rowY = compact() ? [ty + 28, ty + 48] : [ty + 40, ty + 40 + chh + 26];
      for (let run = 0; run < 2; run++) {
        const ru = u - run * RUN, f = cl01(ru / 110), ry = rowY[run];
        const clk = sx + sw * Math.min(.9, f * .9);
        if (ru >= 0 && ru < 120 && !reduced) { ctx.save(); ctx.globalAlpha = la; ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(clk, ty, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
        note('run ' + (run + 1), x0 + lw - 10, ry + chh / 2, la * (ru >= 0 || reduced ? .85 : .35), { align: 'right', size: MOB ? 10.5 : 11.5 });
        for (let blk = 0; blk < 4; blk++) for (let q = 0; q < 8; q++) {
          const j = blk * 8 + q, x = sx + blk * (8 * cw + gap) + q * cw;
          const order = blk === 0 ? q : blk >= 2 ? 8 + (blk - 2) * 8 + q : -1, wt = .12 + order / 24 * .4, wrote = order >= 0 && f > wt / .9, cutd = f >= .52 / .9;
          let fill = null, al = 1;
          if (blk === 1) fill = 'same';
          else if (!wrote && !(reduced || ru > 110)) fill = blk === 0 ? 'old' : 'none';
          else if (!cutd && !(reduced || ru > 110)) fill = 'flight';
          else fill = kept(j) ? 'new' : blk === 0 ? 'old' : 'none';
          if (ru < 0 && !reduced) { fill = blk === 1 ? 'same' : blk === 0 ? 'old' : 'none'; al = .5; }
          ctx.save(); ctx.globalAlpha = la * al;
          if (fill === 'new') { ctx.fillStyle = INK; ctx.fillRect(x + .5, ry, cw - 1, chh); }
          else if (fill === 'flight') { ctx.fillStyle = INK; ctx.globalAlpha = la * .25; ctx.fillRect(x + .5, ry, cw - 1, chh); }
          else if (fill === 'old' || fill === 'same') { ctx.fillStyle = GROUND2; ctx.fillRect(x + .5, ry, cw - 1, chh); }
          else { ctx.strokeStyle = INK; ctx.globalAlpha = la * al * .3; ctx.lineWidth = 1; ctx.strokeRect(x + 1, ry + .5, cw - 2, chh - 1); }
          ctx.restore();
        }
      }
      /* the blocks: old contents and new */
      const lbl = compact() ? [['0x33'], ['0x22'], ['0x44'], ['0x55']] : MOB ? [['0x11→0x33'], ['0x22 · same'], ['0x44'], ['0x55']] : [['0x11 → 0x33'], ['0x22 · unchanged'], ['0x44'], ['0x55']];
      for (let blk = 0; blk < 4; blk++) { const x = sx + blk * (8 * cw + gap) + 4 * cw; note(lbl[blk][0], x, rowY[0] - 12, la * .85, { size: MOB ? 10 : 11 }); }
      const same = reduced || u > RUN + 115;
      if (same) { const x = sx + sw + 8, y = (rowY[0] + rowY[1] + chh) / 2; okMark(Math.min(W - 14, x + 4), y, la); }
      const ly = rowY[1] + chh + 18;
      [['new', 'sector kept'], ['old', 'old contents'], ['none', 'not on disk']].forEach(([k, txt], j) => {
        const x = MOB ? x0 + j * Wd / 3 : sx + j * 130; ctx.save(); ctx.globalAlpha = la;
        if (k === 'new') { ctx.fillStyle = INK; ctx.fillRect(x, ly - 5, 8, 10); } else if (k === 'old') { ctx.fillStyle = GROUND2; ctx.fillRect(x, ly - 5, 8, 10); } else { ctx.strokeStyle = INK; ctx.globalAlpha = la * .3; ctx.strokeRect(x + .5, ly - 4.5, 7, 9); }
        ctx.restore(); note(txt, x + 13, ly, la * .8, { align: 'left', size: MOB ? 10 : 11 });
      });
    }
  }
  /* Packages: library root, recipe, native image, each edge checked; and the two edits */
  { const la = lab(8);
    if (la > .01) {
      const topY = Math.min(...[[HOST_W[0], HOST_W[1]], [HOST_E[2], HOST_E[1]], [CTRL[0], CTRL[1] - 1.4]].map(p => K(p[0], p[1])[1]));
      const ny = isolate ? SBOX.y + SBOX.h / 2 - 18 : topY - (MOB ? 104 : 84), hx = K(4, -4.1);
      const bx = MOB || !SBOX ? { x: 16, w: W - 32 } : SBOX, span = Math.min(460, bx.w - (MOB ? 112 : 130)), x2 = Math.min(bx.x + bx.w - (MOB ? 56 : 66), Math.max(hx[0] + 40, bx.x + (MOB ? 56 : 66) + span)), xs = [x2 - span, x2 - span / 2, x2];
      const u = reduced ? 999 : t - (st.trace ?? 10), cyc = 200, uu = reduced ? 999 : u % (cyc + 140);
      /* a node centred under the root, slid right until it clears the edge of the screen */
      const inBox = (x, txt) => { ctx.save(); ctx.font = '600 ' + (MOB ? 11.5 : 12.5) + 'px Geist, system-ui, sans-serif'; const w = ctx.measureText(txt).width + 22; ctx.restore(); return Math.max(x, bx.x + w / 2 + (MOB ? 0 : 8)); };
      const edgeOk = e => reduced || uu > 30 + e * 60 + 50 || u > cyc + 140;
      /* edges: root → recipe → image, a dot checking back from the image */
      for (let e = 0; e < 2; e++) {
        const A = xs[e] + (MOB ? (e ? 36 : 52) : e ? 40 : 52), B = xs[e + 1] - (MOB ? (e ? 54 : 36) : e ? 52 : 40);
        ctx.save(); ctx.globalAlpha = la * .8; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(A, ny); ctx.lineTo(B, ny); ctx.stroke();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(B, ny); ctx.lineTo(B - 7, ny - 4); ctx.lineTo(B - 7, ny + 4); ctx.closePath(); ctx.fill(); ctx.restore();
        okMark((A + B) / 2, ny - 18, la * (edgeOk(1 - e) ? 1 : 0));
        if (e === 0 && st.ceiling) note('bytes match', (A + B) / 2, ny + 18, la, { size: MOB ? 10.5 : 11.5 });
      }
      if (!reduced && u <= cyc + 140) for (let e = 1; e >= 0; e--) { const k = 1 - e, f = cl01((uu - 30 - k * 60) / 50); if (f > 0 && f < 1) { const A = xs[e + 1] - 50, B = xs[e] + 50, x = lerp(A, B, sm(f)); ctx.save(); ctx.globalAlpha = la; ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, ny, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } }
      /* phone-wide the three nodes keep their names and drop the second lines, which the words carry */
      tnode(xs[0], ny, 'library root', la, { bold: !!st.comment, sub: st.comment ? 'changed' : MOB ? '' : 'canonical contents' });
      tnode(xs[1], ny, 'recipe', la, { sub: MOB ? '' : 'lock records root' });
      tnode(xs[2], ny, 'native image', la, { sub: MOB ? '' : 'runs on a host' });
      /* the image goes down to the host it runs on */
      if (!isolate) { ctx.save(); ctx.globalAlpha = la * .5; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(xs[2], ny + 22); ctx.lineTo(xs[2], ny + 46); ctx.lineTo(hx[0], hx[1] - 10); ctx.stroke(); ctx.restore(); }
      if (st.comment) { const y = ny + (MOB ? 44 : 50); tnode(inBox(xs[0], 'function revision · same'), y, 'function revision · same', la * sm(reduced ? 1 : (t - st.comment) / 20), { fill: HILL }); }
      if (st.ceiling) {
        const y = ny + (MOB ? 46 : 54), x = inBox(xs[0] + 8, 'check · reaches beyond its ceiling') - 8, ca = la * sm(reduced ? 1 : (t - st.ceiling) / 20);
        ctx.save(); ctx.globalAlpha = ca * .8; ctx.strokeStyle = RED; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, ny + 22); ctx.lineTo(x, y - 18); ctx.stroke(); ctx.restore();
        const n = tnode(x + 8, y, 'check · reaches beyond its ceiling', ca, { col: RED });
        noMark(x + 8 - n.w / 2, y - n.h / 2, ca);
      }
    }
  }
}
['handler', 'places', 'store', 'reactive', 'durable', 'packing', 'fleet', 'simulation', 'packages'].forEach((v, S) => { SC[v] = stackScene(S); });

/* ---------- second readings of two language stops ---------- */
/* Content-addressed, revisions: two definitions, each on its patch under a fixed nameplate, each
   with a revision tag. Editing the callee's body gives it a new revision, and so its caller too;
   editing a comment leaves both where they were. */
const SC_REV = (g) => {
  const b = g.box, ids = [], st = stOf('local_rev');
  const cw = Math.max(25, Math.min(b.w / (MOB ? 2.6 : 3.4), (b.h - (MOB ? 106 : 120)) / 1.1, 220 * VS)), ch = cw * .5, s = Math.min(cw * .32, 42 * VS);
  const gap = MOB ? (W - 32) * .5 : Math.min(b.w * .46, cw * 1.6), cx = b.x + b.w / 2, y = b.y + (compact() ? 53 : MOB ? 78 : 92) + s;
  const P = [[cx - gap / 2, y], [cx + gap / 2, y + ch * .2]], NAMES = ['quad', 'twice'];
  const slots = P.map((p, k) => ({ x: p[0], y: p[1], s, a: 1, rx: cw * .1, ry: ch * .1, slot: k }));
  /* each press: which edit, when; a definition's revision is a count of the edits that reached it */
  const revs = t => { const r = [0, 0]; for (const e of st.log || []) { const u = reduced ? 999 : t - e[1]; if (e[0] === 'callee') { if (u >= 34) r[1]++; if (u >= 96) r[0]++; } } return r; };
  const last = t => { const L = st.log || []; return L.length ? { k: L[L.length - 1][0], u: reduced ? 999 : t - L[L.length - 1][1] } : null; };
  /* the revision, drawn: a small seeded grid of cells, so a change reads without any digest */
  const glyph = (x, y, r, k, a, mark) => {
    const n = 4, c = MOB ? 4 : 5;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = BG; ctx.strokeStyle = INK; ctx.lineWidth = mark ? 1.6 : 1; ctx.beginPath(); ctx.roundRect(x - n * c / 2 - 5, y - n * c / 2 - 5, n * c + 10, n * c + 10, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; for (let q = 0; q < n * n; q++) if (hh(k * 977 + r * 131 + 7, q) > .5) ctx.fillRect(x - n * c / 2 + (q % n) * c + .5, y - n * c / 2 + Math.floor(q / n) * c + .5, c - 1, c - 1);
    ctx.restore();
  };
  return {
    slots, redSlot: 0, ids, key: 130, start: 0,
    ext: [b.y + 8, P[1][1] + ch * .45 + (compact() ? 38 : 64) + CAPH],
    cap: t => { const L = last(t); return !L ? 'Two definitions · each name has a revision' : L.k === 'callee' ? 'Edit callee · both revisions change, names stay' : 'Edit comment · both revisions stay'; },
    pose(i, l, t) {
      const L = last(t), g2 = graze(i * 7 + 3, gT);
      const hop = L && l.slot === 1 && L.u >= 0 && L.u < 26 ? Math.sin(L.u / 26 * Math.PI) * s * .2 : 0;
      return { x: l.x + g2[0] * l.rx, y: l.y + g2[1] * l.ry - g2[3] - hop, face: l.slot ? -1 : 1, hd: g2[4] };
    },
    ground(t, a) {
      P.forEach(p => patch(p[0], p[1], cw * .44, ch * .44, a));
      /* quad names twice: the call runs from the caller to the callee */
      const A = [P[0][0] + cw * .3, P[0][1] - s * .5], B = [P[1][0] - cw * .3, P[1][1] - s * .5];
      ctx.save(); ctx.globalAlpha = a * .7 * SHK; ctx.strokeStyle = SHADE; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      const ang = Math.atan2(B[1] - A[1], B[0] - A[0]); ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0] - 8 * Math.cos(ang - .4), B[1] - 8 * Math.sin(ang - .4)); ctx.lineTo(B[0] - 8 * Math.cos(ang + .4), B[1] - 8 * Math.sin(ang + .4)); ctx.closePath(); ctx.fill(); ctx.restore();
      note('calls', (A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 12, a * .8, { size: MOB ? 10.5 : 11.5 });
    },
    over(t, a) {
      const r = revs(t), L = last(t);
      P.forEach((p, k) => {
        const plate = [p[0], p[1] - s * 1.25 - 40];
        tnode(plate[0], plate[1], NAMES[k], a, { sub: compact() ? '' : 'name and signature fixed', subA: .6 });
        ctx.save(); ctx.globalAlpha = a * .5; ctx.fillStyle = INK; ctx.fillRect(plate[0] - .75, plate[1] + 20, 1.5, s * .5); ctx.restore();
        const gx = p[0], gy = p[1] + ch * .45 + 24, changed = L && L.k === 'callee' && ((k === 1 && L.u >= 34) || (k === 0 && L.u >= 96));
        const flip = L && L.k === 'callee' ? (k === 1 ? L.u - 34 : L.u - 96) : 999;
        glyph(gx - 30, gy, r[k], k, a * (flip >= 0 && flip < 10 ? flip / 10 : 1), changed);
        const word = !L ? 'revision' : changed ? 'changed' : L.k === 'callee' && !changed ? 'revision' : 'same';
        note(word, gx - 30 + 22, gy, a * .9, { align: 'left', size: MOB ? 11 : 12 });
      });
      if (L && !reduced) {
        if (L.u >= 0 && L.u < 70) note(L.k === 'callee' ? 'body edited' : 'comment edited', P[1][0] + cw * .32, P[1][1] - s * .2, a * sm(L.u / 10) * (1 - sm((L.u - 50) / 20)), { align: 'left' });
        if (L.k === 'callee' && L.u >= 40 && L.u < 96) { const f = sm((L.u - 40) / 50), A = [P[1][0] - cw * .3, P[1][1] - s * .5], B = [P[0][0] + cw * .3, P[0][1] - s * .5]; ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(lerp(A[0], B[0], f), lerp(A[1], B[1], f), 3.4, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      }
    },
  };
};
/* Fast, the run: a block of 32 byte lanes comes up against the byte it looks for; each lane that
   matches sets its bit in the mask. Under it, the run track from Build, rams in file. */
const SC_RUN = (g) => {
  const b = g.box, ids = [], L = 3, RUNP = 300;
  const s = Math.min(38 * VS, b.w / 12, MOB ? 26 : 38);
  const small = b.h < 235;
  const Wd = Math.min(b.w - 72, MOB ? 340 : 520), x0 = b.x + b.w / 2 - Wd / 2 + 28, cw = Wd / 32, chh = small ? 10 : Math.max(12, Math.min(20, cw * 1.25));
  const y0 = b.y + 12, yc = y0 + chh + (small ? 12 : 30), ym = yc + (small ? 12 : 30);
  const bytes = Array.from({ length: 32 }, (x, j) => hh(3, j) < .2), slope = small ? .03 : .1, TW = Wd, D = ym + chh + (small ? 31 : 56 + s);
  const tA = [x0, D - slope * TW / 2], tB = [x0 + TW, D + slope * TW / 2];
  const runAt = (k, t) => { const d = ((t / RUNP + k / L) % 1 + 1) % 1; return [lerp(tA[0], tB[0], d), lerp(tA[1], tB[1], d), d]; };
  const slots = []; for (let k = 0; k < L; k++) { const q = runAt(k, 0); slots.push({ x: q[0], y: q[1], s, a: 1, rx: 0, ry: 0, slot: k }); }
  const CYC = 220;
  return {
    slots, redSlot: 0, ids, key: 150, start: 0,
    ext: [y0 - (small ? 4 : 22), tB[1] + (small ? 4 : 14) + CAPH],
    cap: () => 'One block of 32 byte lanes · matches become a bit mask',
    pose(i, l, t) { const p = runAt(l.slot, t), edge = sm(p[2] / .05) * sm((1 - p[2]) / .05); return { x: p[0], y: p[1] - Math.abs(Math.sin(t * .2 + l.slot)) * 1.6, face: 1, a: edge }; },
    ground(t, a) {
      const hw = MOB ? 6 : 8;
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = OAT; ctx.beginPath(); ctx.moveTo(tA[0], tA[1] - hw); ctx.lineTo(tB[0], tB[1] - hw); ctx.lineTo(tB[0], tB[1] + hw); ctx.lineTo(tA[0], tA[1] + hw); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a * .22; ctx.strokeStyle = PEAT_D; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(tA[0], tA[1] - hw); ctx.lineTo(tB[0], tB[1] - hw); ctx.moveTo(tA[0], tA[1] + hw); ctx.lineTo(tB[0], tB[1] + hw); ctx.stroke(); ctx.restore();
      post(tA[0], tA[1] + 1, a * .85, MOB ? 1.5 : 1.9); post(tB[0], tB[1] + 1, a * .85, MOB ? 1.5 : 1.9);
    },
    over(t, a) {
      const u = reduced ? 999 : t % CYC, slide = reduced ? 1 : sm(u / 50), cmp = reduced ? 1 : sm((u - 60) / 30), bit = j => reduced ? 1 : sm((u - 95 - j * 1.6) / 10), fade = reduced ? 1 : 1 - sm((u - 200) / 18);
      const off = (1 - slide) * -40;
      note('block', x0 - 10, y0 + chh / 2, a * .8, { align: 'right', size: MOB ? 10.5 : 11.5 });
      note('compare', x0 - 10, yc, a * .8, { align: 'right', size: MOB ? 10.5 : 11.5 });
      note('mask', x0 - 10, ym + chh / 2, a * .8, { align: 'right', size: MOB ? 10.5 : 11.5 });
      for (let j = 0; j < 32; j++) {
        const x = x0 + j * cw + off, m = bytes[j];
        ctx.save(); ctx.globalAlpha = a * slide * fade; ctx.fillStyle = m && cmp > .5 ? INK : GROUND2; ctx.fillRect(x + .5, y0, cw - 1, chh); ctx.restore();
        const bx = x0 + j * cw, bv = m ? bit(j) * fade : 0;
        ctx.save(); ctx.globalAlpha = a * .3 * SHK; ctx.strokeStyle = SHADE; ctx.lineWidth = 1; ctx.strokeRect(bx + 1, ym + .5, cw - 2, chh - 1); ctx.restore();
        if (bv > .01) { ctx.save(); ctx.globalAlpha = a * bv; ctx.fillStyle = INK; ctx.fillRect(bx + 1, ym + .5, cw - 2, chh - 1); ctx.restore(); }
      }
      /* the compare bar: one line the block passes over */
      ctx.save(); ctx.globalAlpha = a * (.35 + .5 * cmp * fade); ctx.fillStyle = INK; ctx.fillRect(x0, yc - 1, Wd, 2); ctx.restore();
      note('run', tA[0] - 10, tA[1], a * .85, { align: 'right' });
    },
  };
};
SC.safe = SC_OWN;
SC.local = g => (vkey('local') === 'local_rev' ? SC_REV : SC_CHECK)(g);
SC.fast = g => (vkey('fast') === 'fast' ? SC_BUILD : SC_RUN)(g);

/* ---------- who goes where ----------
   The flock sets off together and arrives together, each sheep on a straight line. Places are
   matched to sheep so that the summed distance is least (Hungarian method): two crossing paths
   could always be swapped for a shorter pair, so the least total has no crossings, and on one
   shared clock no two of them meet. The red sheep keeps its own place, so its line may cut
   across others; it takes its own stretch of the clock, chosen from a small fixed set as the
   one that keeps it furthest from every other sheep. All of it is pure in the positions. */
function hungarian(a) {
  const n = a.length, INF = 1e18, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(INF), used = new Uint8Array(n + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) { const cur = a[i0 - 1][j - 1] - u[i0] - v[j]; if (cur < minv[j]) { minv[j] = cur; way[j] = j0; } if (minv[j] < delta) { delta = minv[j]; j1 = j; } }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const ans = new Array(n); for (let j = 1; j <= n; j++) ans[p[j] - 1] = j - 1; return ans;
}
function assign(sc, from) {
  const rof = new Array(N), rs = sc.rs; rof[rs] = REDI;
  const slotsLeft = []; for (let s = 0; s < N; s++) if (s !== rs) slotsLeft.push(s);
  if (!from) { const k = sc.g.vi * 13; slotsLeft.forEach((s, j) => rof[s] = ORD[(k + j) % ORD.length]); return rof; }
  const rams = []; for (let i = 0; i < N; i++) if (i !== REDI) rams.push(i);
  const cost = rams.map(r => slotsLeft.map(s => Math.hypot(from[r].x - sc.all[s].x, from[r].y - sc.all[s].y)));
  const m = hungarian(cost);
  rams.forEach((r, j) => rof[slotsLeft[m[j]]] = r);
  return rof;
}
function bindScene(sc, rof) {
  sc.rof = rof; sc.L = new Array(N);
  rof.forEach((ram, si) => sc.L[ram] = sc.all[si]);
  sc.ids.length = 0; for (let k = 0; k < sc.slots.length; k++) sc.ids.push(rof[k]);
}

/* ---------- engine: fixed-step ticks, so every run of the page is the same run ---------- */
/* The isolated crossing and the walking tour share one set of typed SVG paths.
   Keep the route in the coordinates of the engraving. Counter-scale each ram
   when a tall or wide viewport stretches that engraving. */
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motion.matches;
function crossing() {
  const svg = $('range'), flock = $('flock'), leader = $('leader'), stride = $('stride');
  const route = $('track'), length = route.getTotalLength();
  const field = [
    [713,731,24],
    [763,740,31],
    [817,700,25,-1],
    [863,721,36],
    [892,670,26],
    [940,641,22],
    [1016,716,40],
    [1080,685,29,-1],
    [1115,639,25],
    [1167,706,37],
    [1198,657,33],
    [1239,676,28,-1],
    [1274,630,24],
    [1348,660,38],
    [1392,642,27],
    [1356,559,20],
    [1412,539,17],
    [1459,547,20,-1],
    [1523,502,15],
    [1251,529,16],
    [879,586,14],
    [933,566,16],
    [970,552,15,-1]
  ];
  function shape(parent, tag, attrs) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent.append(node);
    return node;
  }
  // Match the neck seam used by the guided walk. Only the head moves when grazing.
  const defs = svg.querySelector('defs');
  for (const [id, d] of [
    ['ramHead', 'M-200 -200H175V96L64.5 150H-200Z'],
    ['ramBody', 'M-200 150H64.5L175 96V-200H500V500H-200Z']
  ]) shape(shape(defs, 'clipPath', {id}), 'path', {d});
  const rams = field.map(([x, y, h, direction = 1]) => {
    const group = shape(flock, 'g', {});
    const shadow = shape(group, 'ellipse', {cx: 15, cy: -2, rx: 100, ry: 16});
    const body = shape(group, 'g', {});
    const mark = shape(body, 'g', {transform: 'scale(' + direction + ' 1) translate(-128 -241)'});
    const glyph = shape(mark, 'use', {href: '#animal', transform: 'translate(128 241) scale(.475) translate(-314 -555)'});
    return {group, shadow, body, mark, glyph, x, y, h, direction, homeX: x, homeY: y};
  });
  const lead = {group: leader, shadow: leader.querySelector('ellipse'), body: stride, direction: 1};
  const animals = [...rams, lead];
  let aspect = 1, elapsed = motion.matches ? 4100 : 0;
  let visible = false, frame, last, timer, grazing = 0;
  function place(ram, scale) {
    ram.group.setAttribute('transform', 'translate(' + ram.x + ' ' + ram.y + ') scale(' + scale / aspect + ' ' + scale * aspect + ')');
  }
  function walk() {
    const u = elapsed / 4100, t = u * u * (3 - 2 * u);
    const point = route.getPointAtLength(length * t);
    lead.x = point.x;
    lead.y = point.y;
    lead.h = 22 + t * 24;
    place(lead, lead.h / 46);
    const step = Math.sin(Math.PI * 18 * t);
    stride.setAttribute('transform', 'translate(0 ' + -Math.abs(step) * 5 + ') rotate(' + 3 * step + ')');
    route.setAttribute('stroke-dashoffset', String(-54 * t));
  }
  function layout() {
    if (!svg.clientWidth || !svg.clientHeight) return;
    aspect = Math.sqrt(svg.clientWidth / (svg.clientHeight * 2));
    for (const ram of rams) place(ram, ram.h / 225);
    walk();
  }
  // A few steps along the contour, then a long pause. Reserve a clear patch
  // before turning, so the flock keeps its spacing and the gate stays open.
  const moving = new Set();
  function wander(ram) {
    if (moving.has(ram) || ram.bite || ram.body.getAnimations().length) return;
    const sign = ram.x === ram.homeX ? -ram.direction : Math.sign(ram.homeX - ram.x);
    for (const dir of [sign, -sign]) {
      const x = ram.homeX + dir * ram.h * (.65 + Math.random() * .65);
      const y = ram.homeY - .27 * (x - ram.homeX);
      if (Math.abs(x - ram.x) < ram.h * .5) continue;
      if (x > 893 && x < 992 && y > 640) continue;
      if (rams.some(other => other !== ram &&
        Math.hypot((moving.has(other) ? other.toX : other.x) - x, (moving.has(other) ? other.toY : other.y) - y) < (ram.h + other.h) * .75)) continue;
      ram.direction = -dir;
      ram.mark.setAttribute('transform', 'scale(' + ram.direction + ' 1) translate(-128 -241)');
      ram.fromX = ram.x;
      ram.toX = x;
      ram.toY = y;
      ram.steps = Math.ceil(3 * Math.abs(x - ram.x) / ram.h);
      ram.progress = 0;
      moving.add(ram);
      if (!frame) frame = requestAnimationFrame(tick);
      return true;
    }
  }
  function tick(now) {
    const dt = last ? Math.min(64, now - last) : 0;
    last = now;
    if (elapsed < 4100) {
      elapsed = Math.min(4100, elapsed + dt);
      walk();
    }
    for (const ram of moving) {
      if (ram.body.getAnimations().length) continue; // land after a tap before taking another step
      ram.progress = Math.min(1, ram.progress + dt / (ram.steps * 520));
      const u = ram.progress, t = u * u * (3 - 2 * u);
      ram.x = ram.fromX + (ram.toX - ram.fromX) * t;
      ram.y = ram.homeY - .27 * (ram.x - ram.homeX);
      place(ram, ram.h / 225);
      const step = Math.sin(Math.PI * ram.steps * t);
      ram.body.setAttribute('transform', 'translate(0 ' + -Math.abs(step) * 11 + ') rotate(' + 3 * step + ')');
      if (u === 1) {
        moving.delete(ram);
        ram.body.removeAttribute('transform');
      }
    }
    frame = elapsed < 4100 || moving.size ? requestAnimationFrame(tick) : null;
    if (!frame) last = 0;
  }
  function graze() {
    const ram = rams[(6 + 7 * grazing++) % rams.length];
    if (!moving.has(ram) && !ram.bite && !ram.body.getAnimations().length) {
      const low = 'translate(-43px, 66px) translate(86px, 85px) rotate(-26deg) translate(-86px, -85px)';
      // Keep the original, unbroken silhouette between bites.
      const torso = shape(ram.mark, 'g', {'clip-path':'url(#ramBody)'});
      const head = shape(ram.mark, 'g', {'clip-path':'url(#ramHead)'});
      head.append(ram.glyph.cloneNode());
      torso.append(ram.glyph);
      const bite = head.animate({transform:['none', low, low, 'none'], offset:[0,.31,.73,1]},
        {duration:2300, easing:'ease-in-out'});
      ram.bite = bite;
      bite.onfinish = bite.oncancel = () => {
        ram.mark.replaceChildren(ram.glyph);
        ram.bite = null;
      };
    }
    // Try a neighbour if the first choice has no room to move.
    const first = 8 + 11 * (grazing - 1);
    for (let i = 0; i < rams.length; i++) {
      if (wander(rams[(first + i) % rams.length])) break;
    }
    timer = setTimeout(graze, 1550 + grazing % 3 * 480);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = null;
    clearTimeout(timer);
    last = 0;
    if (motion.matches) {
      elapsed = 4100;
      walk();
      for (const ram of moving) ram.body.removeAttribute('transform');
      moving.clear();
    }
    if (!visible || document.hidden || motion.matches) {
      for (const a of svg.getAnimations({subtree:true})) a.cancel();
      return;
    }
    if (elapsed < 4100 || moving.size) frame = requestAnimationFrame(tick);
    timer = setTimeout(graze, 1350);
  }
  // Distances are in screen pixels so even the small rams have a forgiving touch area.
  function nearest(event) {
    const box = svg.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    return animals.map(ram => {
      const height = ram.h * aspect * box.height / 800;
      return {ram, distance: Math.hypot(x - ram.x * box.width / 1600, y - ram.y * box.height / 800 + height / 2)};
    }).sort((a,b) => a.distance - b.distance);
  }
  function greet(ram, delay, strength) {
    const {shadow, body} = ram;
    if (motion.matches) {
      shadow.animate({opacity:[.85,.85,.18]}, {duration:480});
      return;
    }
    if (body.getAnimations().length) return;
    ram.bite?.cancel();
    const lift = (ram === lead ? 16 : 85) * strength;
    const jump = 'translateY(-' + lift + 'px) rotate(' + (-6 * ram.direction) + 'deg)';
    const timing = {duration:420, delay};
    body.animate([
      {transform:'scale(1.05,.92)', offset:.13, easing:'cubic-bezier(.15,.7,.4,1)'},
      {transform:jump, offset:.5, easing:'cubic-bezier(.6,0,.9,.45)'},
      {transform:'scale(1.05,.94)', offset:.86},
      {transform:'none'}
    ], timing);
    shadow.animate({opacity:[.18,.06,.18]}, timing);
  }
  let down, hovered;
  svg.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) down = e; });
  svg.addEventListener('pointercancel', () => { down = null; });
  svg.addEventListener('pointerleave', () => { down = hovered = null; });
  svg.addEventListener('pointerup', e => {
    const start = down;
    down = null;
    if (!start || start.pointerId !== e.pointerId || Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY) > 10) return;
    const near = nearest(e);
    if (near[0].distance > 48) return;
    near.slice(0, 5).forEach(({ram, distance}, i) => {
      if (!i || (!motion.matches && distance < 145)) greet(ram, i * 75, 1 - .12 * i);
    });
  });
  svg.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const {ram, distance} = nearest(e)[0];
    const over = distance < 24 ? ram : null;
    svg.classList.toggle('over-ram', !!over);
    if (over && hovered !== over && !motion.matches) greet(over, 0, .6);
    hovered = over;
  });
  layout();
  new ResizeObserver(layout).observe(svg);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(svg);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
}


/* wind.webp holds how far each point of land.webp may lean: nothing at a root or a fence post, most at
   the tip of a spruce. Rebuild it when the engraving changes. */
const WIND_MAP = '/wind.webp?v=8533f4799b2e';
const WIND_VERT = `
attribute vec4 at;
varying vec2 p;
varying vec2 lean;
void main() {
  p = at.xy;
  lean = at.zw;
  gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.);
}`;
const WIND_FRAG = `
precision highp float;
uniform sampler2D land, wind;
uniform vec3 sky, ridge, ink;
uniform float cloud, dark, brushY;
varying vec2 p;
varying vec2 lean;
float hash(vec2 c) { return fract(sin(dot(c, vec2(41.3, 289.1))) * 9371.7); }
float noise(vec2 c) {
  vec2 i = floor(c), f = fract(c);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float w = texture2D(wind, p).r, lever = w * w * 400.;
  float b = lean.x + lean.y * (1. - smoothstep(.14, .26, abs(p.y - brushY)));
  float a = texture2D(land, p - vec2(b, -.08 * b * b) * lever * .055 / vec2(3200., 1600.)).a;
  vec3 c = mix(mix(sky, ridge, min(1., p.y / .68)), ink, max(0., (p.y - .68) / .32));
  float edge = p.x + .3 * (p.y - .5) - cloud;
  float n = noise(vec2(edge * 7., p.y * 5.)) * .65 + noise(vec2(edge * 17., p.y * 11.)) * .35;
  float s = 1. - smoothstep(.03, .2, abs(edge) + .16 * (n - .4));
  c = mix(c, ink, .6 * s * (1. - dark));
  a = mix(a + a * (1. - a) * .9 * s, a * (1. - .55 * s), dark);
  gl_FragColor = vec4(c * a, a);
}`;
function weather() {
  const plate = $('plate'), earth = plate.querySelector('.earth'), range = $('range');
  const COLS = 128, GUST = 7.6, STEP_S = 1 / 120;
  const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  // Each column of the hill is a damped spring. The gust pushes on them all, a pointer on those nearby.
  const wind = new Float32Array(COLS + 1), windV = new Float32Array(COLS + 1);
  const brush = new Float32Array(COLS + 1), brushV = new Float32Array(COLS + 1);
  const mesh = new Float32Array((COLS + 1) * 8);
  let canvas, gl, at, land, art, reach, visible = false, failed = false, loading = false;
  let raf = 0, timer = 0, last = 0, spare = 0, gust = -1, brushY = .7, brushTo = .7, slow = 0, px = 0;

  function program() {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, WIND_VERT], [gl.FRAGMENT_SHADER, WIND_FRAG]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    at = Object.fromEntries(['land', 'wind', 'sky', 'ridge', 'ink', 'cloud', 'dark', 'brushY'].map(k => [k, gl.getUniformLocation(pr, k)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const loc = gl.getAttribLocation(pr, 'at');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
    gl.uniform1i(at.land, 0); gl.uniform1i(at.wind, 1);
    return true;
  }
  function upload(unit, format, source) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, source);
  }
  function inks() {
    const css = getComputedStyle(document.documentElement);
    for (const k of ['sky', 'ridge', 'ink']) {
      const v = parseInt(css.getPropertyValue('--' + k).trim().slice(1), 16);
      gl.uniform3f(at[k], (v >> 16) / 255, (v >> 8 & 255) / 255, (v & 255) / 255);
    }
    gl.uniform1f(at.dark, document.documentElement.dataset.theme === 'dark' ? 1 : 0);
  }
  // Scale the engraving to the screen once, so a still frame samples exact texels.
  function size() {
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(plate.clientWidth * d), h = Math.round(plate.clientHeight * d);
    if (!w || !h || canvas.width === w && canvas.height === h && land) return;
    canvas.width = w; canvas.height = h;
    land = document.createElement('canvas');
    land.width = w; land.height = h;
    const c = land.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(art, 0, 0, w, h);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, gl.UNSIGNED_BYTE, land);
    land.width = land.height = 1;
    paint();
  }
  function paint() {
    for (let i = 0; i <= COLS; i++) for (let j = 0; j < 2; j++) mesh.set([i / COLS, j, wind[i], brush[i]], i * 8 + j * 4);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
    gl.uniform1f(at.cloud, gust < 0 ? -9 : (gust - 1.9) / 3.6);
    gl.uniform1f(at.brushY, brushY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, (COLS + 1) * 2);
  }
  const push = (t, x) => {
    const u = t - .5 - 3.3 * x;
    return sm(u / .9) * (1 - sm((u - 1.5) / 1.5)) * (.82 + .2 * Math.sin(5.1 * u + 9 * x) + .12 * Math.sin(8.7 * u - 14 * x));
  };
  function step() {
    if (gust >= 0 && (gust += STEP_S) >= GUST) gust = -1;
    brushY += (brushTo - brushY) * .06;
    let energy = 0;
    for (let i = 0; i <= COLS; i++) {
      const x = i / COLS, k = 58 + 16 * Math.sin(i * .9) + 9 * Math.sin(i * 2.3), damp = 3.1;
      windV[i] += ((gust < 0 ? 0 : push(gust, x)) * k - wind[i] * k - windV[i] * damp) * STEP_S;
      wind[i] += windV[i] * STEP_S;
      brushV[i] += (-brush[i] * k - brushV[i] * damp) * STEP_S;
      brush[i] += brushV[i] * STEP_S;
      energy = Math.max(energy, Math.abs(wind[i]) + Math.abs(windV[i]) * .1, Math.abs(brush[i]) + Math.abs(brushV[i]) * .1);
    }
    return gust >= 0 || energy > .012;
  }
  function tick(now) {
    const dt = last ? now - last : 1000 / 60;
    last = now;
    // A device that cannot keep up gets the still engraving back.
    slow = dt > 40 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 20) return retire();
    let busy = true;
    for (spare += Math.min(50, dt) / 1000; spare >= STEP_S && busy; spare -= STEP_S) busy = step();
    if (!busy) for (const a of [wind, windV, brush, brushV]) a.fill(0);
    paint();
    if (busy) raf = requestAnimationFrame(tick);
    else { raf = 0; if (!timer) rest(); }
  }
  const wake = () => { if (!raf) { last = spare = 0; raf = requestAnimationFrame(tick); } };
  function rest(ms = 9000 + Math.random() * 6000) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; gust = 0; wake(); }, ms);
  }
  function halt() { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; }
  function retire() { failed = true; halt(); plate.classList.remove('windy'); canvas?.remove(); }
  async function start() {
    if (loading || failed) return;
    loading = true;
    try {
      const [, src] = /url\("?([^")]+)/.exec(getComputedStyle(earth).maskImage);
      const [a, map] = await Promise.all([picture(src), picture(WIND_MAP)]);
      art = a;
      canvas = document.createElement('canvas');
      canvas.id = 'weather';
      canvas.addEventListener('webglcontextlost', retire);
      gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true });
      if (!gl || !program()) return retire();
      upload(1, gl.RGB, map);
      upload(0, gl.ALPHA);
      const small = document.createElement('canvas');
      small.width = 400; small.height = 200;
      const c = small.getContext('2d', { willReadFrequently: true });
      c.drawImage(map, 0, 0, 400, 200);
      reach = c.getImageData(0, 0, 400, 200).data;
      inks();
      earth.after(canvas);
      size();
      plate.classList.add('windy');
      new ResizeObserver(size).observe(plate);
      sync();
    } catch { retire(); }
  }
  function sync() {
    if (failed) return;
    if (!visible || document.hidden || motion.matches) {
      if (!gl) return;
      halt();
      gust = -1;
      for (const a of [wind, windV, brush, brushV]) a.fill(0);
      paint();
    } else if (!gl) idle(start);
    else if (!raf && !timer) rest(2600);
  }
  function rustle(e, force) {
    if (!reach || failed || motion.matches) return;
    const box = range.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    if (x < 0 || x >= 1 || y < 0 || y >= 1 || reach[4 * (400 * Math.floor(y * 200) + Math.floor(x * 400))] < 20) return;
    brushTo = y;
    if (!raf) brushY = y;
    for (let i = 0; i <= COLS; i++) brushV[i] = Math.max(-9, Math.min(9, brushV[i] + force * Math.exp(-(((i / COLS - x) / .028) ** 2))));
    wake();
  }
  range.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !e.buttons) rustle(e, Math.max(-3, Math.min(3, (e.clientX - px) * .3)));
    px = e.clientX;
  });
  range.addEventListener('pointerdown', e => { if (e.isPrimary) rustle(e, 7); });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(plate);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  addEventListener('hirsel:theme', () => { if (gl && !failed) { inks(); paint(); } });
}


/* scenes on their way out, each on its own clock, fading from the alpha it had when it was left:
   a second step taken mid-walk fades what is on screen from where it stood, never re-shows it */
let scene = null, fading = [], view = null;
/* tr is the walk's progress on the tick clock; trR is where it stands at the moment a frame is drawn,
   between two ticks, so a walk is as smooth as the display. TRn: this walk's length in ticks */
let gT = 0, sT = 0, tr = 1, trR = 1, arr = -1, refit = false;
const TR = 104;
let TRn = TR;
/* a walk takes longer the further it goes: a step along a trail is quick, the cover's walk in and
   out is the hero move, and a jump of several stops takes longest */
function walkLen(from, to) {
  const d = Math.abs(PAN(to) - PAN(from || 'hill')), far = d > 1 ? Math.min(120, 96 + 8 * d) : 0;
  return from === null || from === 'hill' || to === 'hill' ? Math.max(TR, far) : far || 84;
}
const rend = Array.from({ length: N }, () => ({ x: 0, y: 0, s: 0, a: 0, face: 1, hd: 0 }));
let snap = null, hop = new Float32Array(N);
/* a finished trail: the red ram gives its arrival hop once more, on the global clock */
let hopAt = -1;

/* the canvases are sized only when the stage's size or density changes */
function resize() {
  const stage = document.getElementById('heroStage'), d = Math.min(2, window.devicePixelRatio || 1);
  const w = stage ? stage.clientWidth : innerWidth, h = stage ? stage.clientHeight : innerHeight;
  if (d === DPR && w === W && h === H) return false;
  DPR = d; W = w; H = h; capTxt = null;
  MOB = W <= 700; STACK = W <= 900; VS = Math.max(1, Math.min(1.3, W / 1220, H / 795));
  for (const c of [hcv, cv]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  hillAt = ''; strips = null;
  return true;
}
function build(v) {
  const g = geom(v); let sc = SC[v](g); sc.g = g;
  if (sc.ext) sc = fit(v, g, sc);
  sc.all = sc.slots.concat(ridgeSlots(sc.g, N - sc.slots.length));
  if (sc.redSlot >= 0) sc.rs = sc.redSlot;
  else { let best = -1, bd = 1e9; sc.all.forEach((l, j) => { if (j >= sc.slots.length && l.a > 0) { const d = Math.abs(l.x - W * (MOB ? .5 : .62)); if (d < bd) { bd = d; best = j; } } }); sc.rs = best; }
  return sc;
}
const progOf = (i, T) => ease(i === REDI ? cl01((T - rw[0]) / (rw[1] - rw[0])) : cl01(T));
/* one step of a move: along the line, bowed a little to one side where two sheep would otherwise
   brush, with a size that shrinks early and grows late, so sheep are small wherever the flock is
   close-packed */
const bv = Array.from({ length: N }, () => [0, 0]);
function moveTo4(i, T, o, qx, qy, qs, qa, out, at) {
  const e = progOf(i, T), shrink = qs < o.s, es = ease(shrink ? cl01(T / .6) : cl01((T - .4) / .6)), b = Math.sin(e * Math.PI);
  out[at] = lerp(o.x, qx, e) + bv[i][0] * b; out[at + 1] = lerp(o.y, qy, e) - b * hop[i] + bv[i][1] * b; out[at + 2] = lerp(o.s, qs, es); out[at + 3] = lerp(o.a, qa, shrink ? es : e);
}
const M4 = new Float64Array(4);
function moveAt(i, T, o, qx, qy, qs, qa) { moveTo4(i, T, o, qx, qy, qs, qa, M4, 0); return M4; }
function pathAt(i, T) { const q = scene.L[i]; return moveAt(i, T, snap[i], q.x, q.y, q.s, q.a); }
const RW = [[0, 1], [0, .7], [.3, 1], [.15, .85]], KS = 60;
let rw = RW[0];
/* every sheep's walk sampled at KS + 1 steps: [x, y, size, alpha] at (k·N + j)·4 */
const TB = new Float64Array((KS + 1) * N * 4);
function table(rows) {
  for (const j of rows) { const o = snap[j], q = scene.L[j]; for (let k = 0; k <= KS; k++) moveTo4(j, k / KS, o, q.x, q.y, q.s, q.a, TB, (k * N + j) * 4); }
}
const ALL = Array.from({ length: N }, (_, j) => j);
function plan() {
  for (let i = 0; i < N; i++) { const o = snap[i], q = scene.L[i]; hop[i] = Math.min(6, Math.hypot(q.x - o.x, q.y - o.y) * .02); bv[i][0] = bv[i][1] = 0; }
  /* the red sheep: its own stretch of the clock */
  table(ALL); let best = -1e9, bw = RW[0];
  for (const w of RW) {
    rw = w; let m = 9;
    for (let k = 1; k < KS; k++) {
      const A = pathAt(REDI, k / KS), ax = A[0], ay = A[1], as = A[2]; if (A[3] < .2) continue;
      for (let j = 1; j < N; j++) { const o = (k * N + j) * 4, bs = TB[o + 2]; if (TB[o + 3] < .2 || Math.max(as, bs) < 15) continue; m = Math.min(m, Math.hypot(ax - TB[o], ay - TB[o + 1]) / ((as + bs) / 2)); }
    }
    const v = Math.min(m, 1.1) - (w[1] - w[0] < 1 ? .04 : 0);
    if (v > best + 1e-6) { best = v; bw = w; }
  }
  rw = scene.from ? RW[0] : bw;
  /* then any pair that would still brush each bows gently away from the other. A pair whose walks,
     each swept out by its hop and its largest bow and grown by half its size, never overlap can never
     brush, so only the rest is looked at */
  const rel = [], bx = [];
  for (let i = 0; i < N; i++) {
    const o = snap[i], q = scene.L[i]; if (!(Math.max(o.s, q.s) >= 15 && Math.max(o.a, q.a) > .2)) continue;
    const sm2 = Math.max(o.s, q.s), r = sm2 * 2 + sm2 / 2;
    rel.push(i); bx.push([Math.min(o.x, q.x) - r, Math.max(o.x, q.x) + r, Math.min(o.y, q.y) - 6 - r, Math.max(o.y, q.y) + r]);
  }
  const pairs = [];
  for (let p = 0; p < rel.length; p++) for (let r = p + 1; r < rel.length; r++) { const A = bx[p], B = bx[r]; if (A[0] < B[1] && B[0] < A[1] && A[2] < B[3] && B[2] < A[3]) pairs.push(rel[p], rel[r]); }
  const moved = new Uint8Array(N); let rows = [REDI];
  for (let pass = 0; pass < 24; pass++) {
    table(rows); moved.fill(0); let any = false;
    for (let pi = 0; pi < pairs.length; pi += 2) {
      const i = pairs[pi], j = pairs[pi + 1], i0 = i * 4, j0 = j * 4, i1 = (KS * N + i) * 4, j1 = (KS * N + j) * 4;
      const fl = Math.min(.9, Math.hypot(TB[i0] - TB[j0], TB[i0 + 1] - TB[j0 + 1]) / ((TB[i0 + 2] + TB[j0 + 2]) / 2 || 1), Math.hypot(TB[i1] - TB[j1], TB[i1 + 1] - TB[j1 + 1]) / ((TB[i1 + 2] + TB[j1 + 2]) / 2 || 1));
      let m = 9, mk = 0;
      for (let k = 1; k < KS; k++) {
        const a = (k * N + i) * 4, b = (k * N + j) * 4; if (TB[a + 3] < .2 || TB[b + 3] < .2 || Math.max(TB[a + 2], TB[b + 2]) < 15) continue;
        const d = Math.hypot(TB[a] - TB[b], TB[a + 1] - TB[b + 1]) / ((TB[a + 2] + TB[b + 2]) / 2); if (d < m) { m = d; mk = k; }
      }
      if (m >= fl - .02) continue;
      any = true;
      const a = (mk * N + i) * 4, b = (mk * N + j) * 4, Sz = (TB[a + 2] + TB[b + 2]) / 2; let ux = TB[a] - TB[b], uy = TB[a + 1] - TB[b + 1], ul = Math.hypot(ux, uy);
      if (ul < 1e-3) { const dx = scene.L[i].x - snap[i].x, dy = scene.L[i].y - snap[i].y, dl = Math.hypot(dx, dy) || 1; ux = -dy / dl; uy = dx / dl; } else { ux /= ul; uy /= ul; }
      const push = (fl - m) * Sz * .75 + 1;
      /* whichever is further from either end of its walk gives way more: the bow costs it least */
      const si = Math.sin(progOf(i, mk / KS) * Math.PI), sj = Math.sin(progOf(j, mk / KS) * Math.PI), f = push / Math.max(.1, si + sj);
      bv[i][0] += ux * f; bv[i][1] += uy * f; bv[j][0] -= ux * f; bv[j][1] -= uy * f; moved[i] = moved[j] = 1;
    }
    for (const i of rel) { const q = scene.L[i], lim = Math.max(snap[i].s, q.s) * 2, l = Math.hypot(bv[i][0], bv[i][1]); if (l > lim) { bv[i][0] *= lim / l; bv[i][1] *= lim / l; } }
    if (!any) break;
    rows = []; for (let i = 0; i < N; i++) if (moved[i]) rows.push(i);
  }
}
const siteTitle = document.title;
function setView(v, fromUrl = false, again = false) {
  if (v === view && !again) return;
  const from = view, wasHill = view === null || view === 'hill';
  const nowHill = v === 'hill';
  /* a walk along the stack keeps its one drawing: the camera and the count ease, nothing fades */
  const along = !fromUrl && !reduced && !(MOB && (['simulation','packages'].includes(from) || ['simulation','packages'].includes(v))) && scene && scene.view && trailOf(v) === 'stack' ? scene.view() : null;
  if (!wasHill && !nowHill && !again && !reduced) leave();
  if (leanD.open) leanD.close();
  view = v;
  document.title = nowHill ? siteTitle : COPY[v][0] + ' · ' + TNAME[trailOf(v)] + ' tour | Hirsel';
  if (!fromUrl && !again) {
    const target = location.pathname + location.search + (nowHill ? '' : '#' + trailOf(v) + '/' + v);
    history.pushState(null, '', target);
  }
  if (!again) for (const k of variants(v)) ST[k] = {};
  renderDom(v, again);
  if (nowHill) {
    for (const el of leaving) el.remove();
    leaving = [];
    scene = null;
    clearTimeout(sayT); $('status').textContent = '';
    $('cap').hidden = true;
    capTxt = null;
    syncClock();
    if (!wasHill) {
      $('walkIn').focus({ preventScroll: true });
    }
    return;
  }
  if (!again) {
    const trail = trailOf(v), stops = TRAILS[trail];
    say(TNAME[trail] + ' trail. ' + COPY[v][0] + ', ' + (stops.indexOf(v) + 1) + ' of ' + stops.length + '.');
  }
  if (wasHill || fromUrl || document.activeElement === document.body) $('pTitle').focus({preventScroll: true});
  if (wasHill) {
    window.scrollTo(0, 0);
    if (SKY !== null && ansSig() !== skyAns) SKY = null;
  }
  const instant = wasHill || fromUrl || reduced;
  if (instant) fading = [];
  else if (along) fading = [];
  else {
    const e0 = ease(Math.min(1, trR)), og = 1 - sm(e0 * 1.6), oo = 1 - sm(e0 * 1.5);
    fading = fading.map(f => ({ ...f, g: f.g * og, o: f.o * oo })).filter(f => f.g > .01 || f.o > .01);
    if (scene) fading.push({ sc: scene, t: sT, g: sm((e0 - .35) / .65) * (arr >= 0 ? sm(arr / 54) : 1), o: sm((e0 - .5) / .5) * (arr >= 0 ? sm((arr - 40) / 40) : 1) });
  }
  snap = rend.map(r => ({ ...r }));
  scene = build(v);
  scene.from = along;
  bindScene(scene, assign(scene, wasHill ? null : snap));
  panA = pan; rbA = rb; panB = scene.g.pTo; rbB = scene.g.rTo;
  sT = wasHill ? (scene.start || 0) : 0; tr = trR = instant ? 1 : 0; TRn = walkLen(from, v);
  arr = wasHill && !reduced ? 54 : -1;
  if (instant) { pan = panB; rb = rbB; strips = null; }
  else { plan(); if (panA !== panB || rbA !== rbB) makeStrips(); else strips = null; }
  if (reduced) still();
  else if (instant) { pose(); draw(); syncClock(); }
  /* the click's own work is not walked off as catch-up ticks: the walk starts on the next frame */
  last = null; acc = 0;
}
/* the words being left fade where they stand (opacity only, quicker than words arrive) while the
   new ones come in behind the walk: a copy of what was on screen, inert, over the live element */
let leaving = [];
function leave() {
  for (const c of leaving) c.remove(); leaving = [];
  const from = [$('panel')];
  for (const el of txtEls) if (el.getAnimations().some(an => an.id === 'txt' && an.playState === 'running')) el.dataset.xo = getComputedStyle(el).opacity;
  for (const el of from) {
    if (el.hidden || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    const c = el.cloneNode(true);
    for (const n of [c, ...c.querySelectorAll('[id]')]) { if (n.id === 'bPrev' || n.id === 'bNext') n.style.justifyContent = n.id === 'bPrev' ? 'flex-start' : 'flex-end'; n.removeAttribute('id'); }
    for (const n of [c, ...c.querySelectorAll('[data-xo]')]) if (n.dataset.xo !== undefined) { n.style.opacity = n.dataset.xo; delete n.dataset.xo; }
    c.removeAttribute('aria-live'); c.setAttribute('aria-hidden', 'true'); c.inert = true; c.classList.add('leaving');
    if (el.scrollTop) c.scrollTop = el.scrollTop;
    el.after(c); leaving.push(c);
    c.animate([{ opacity: getComputedStyle(c).opacity }, { opacity: 0 }], { duration: 120, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'forwards' }).onfinish = () => { c.remove(); leaving = leaving.filter(x => x !== c); };
  }
  for (const el of txtEls) delete el.dataset.xo;
}
/* the theme switch repaints the hill in the other palette: new grain, and every cached layer dropped */
addEventListener('hirsel:theme', e => {
  setPalette(e.detail); grain();
  hillAt = ''; strips = null;
  if (scene) draw();
});
function still() {
  /* reduced motion: advance the seeded scene to its telling moment and draw one frame */
  sT = scene.key || 0; gT = 0;
  tr = trR = 1; pose(); draw();
}
function pose() {
  const moving = trR < 1 && snap;
  for (let i = 0; i < N; i++) {
    const l = scene.L[i]; let p = scene.pose && !l.ridge ? scene.pose(i, l, sT) : null;
    if (!p) { const g2 = graze(i * 7 + 3, gT); p = { x: l.x + g2[0] * l.rx, y: l.y + g2[1] * l.ry - g2[3], face: g2[2], hd: g2[4] }; }
    const s = p.s ?? l.s, a = (p.a ?? 1) * l.a, r = rend[i];
    /* heads stay up under reduced motion, for a red ram the view does not let graze, and through a sheep's part in its scene */
    let hd = reduced || (i === REDI && !scene.redGrazes) ? 0 : p.hd || 0;
    if (hd && scene.calm && !l.ridge) hd *= scene.calm(i, l, sT);
    if (moving) {
      const e = progOf(i, trR), o = snap[i];
      r.face = Math.abs(p.x - o.x) > 4 && e > 0 && e < 1 ? (p.x > o.x ? 1 : -1) : (e >= 1 ? p.face : o.face);
      const m = moveAt(i, trR, o, p.x, p.y, s, a); r.x = m[0]; r.y = m[1]; r.s = m[2]; r.a = m[3];
      /* a walk between views: heads come up as it starts and may go down again once it has settled */
      r.hd = Math.max(o.hd * (1 - sm(trR / .12)), hd * sm((trR - .85) / .15));
    } else { r.x = p.x; r.y = p.y; r.s = s; r.a = a; r.face = p.face; r.hd = hd; }
    if (arr >= 0) arrive(i, r);
    if (i === REDI && hopAt >= 0) { const u = (gT - hopAt) / 22; if (u >= 1 || u < 0) hopAt = -1; else if (u > 0) r.y -= Math.sin(u * Math.PI) * r.s * .16; }
  }
}
/* arrival: the flock comes over the brow and settles, nearest the ridge first, in a seeded wave;
   the red ram comes last and gives one small hop as it lands. Pure in (sheep, arrival tick). */
const ARR_D = 30, ARR_RED = 74, ARR_END = ARR_RED + ARR_D + 26;
function arrive(i, r) {
  const top = rb, d = i === REDI ? ARR_RED : 6 + cl01((r.y - top) / Math.max(1, H - top)) * 42 + hh(i, 9) * 16;
  const f = cl01((arr - d) / ARR_D), e = 1 - Math.pow(1 - f, 3);
  r.a *= e; r.y -= (1 - e) * Math.max(6, r.s * .3); r.hd *= e * e;
  if (i === REDI) { const u = (arr - d - ARR_D) / 22; if (u > 0 && u < 1) r.y -= Math.sin(u * Math.PI) * r.s * .16; }
}
function draw() {
  const e = ease(Math.min(1, trR));
  if (trR < 1) { pan = lerp(panA, panB, e); rb = lerp(rbA, rbB, e); } else { pan = panB; rb = rbB; }
  hillLayer();
  ctx.clearRect(0, 0, W, H);
  const ga = arr >= 0 ? sm(arr / 54) : 1, sa = (scene.from ? 1 : sm((e - .35) / .65)) * ga, fg = f => f.g * (1 - sm(e * 1.6));
  if (trR < 1) for (const f of fading) f.sc.ground?.(f.t, fg(f));
  scene.ground?.(sT, sa);
  const order = rend.map((r, i) => i).sort((p, q) => rend[p].y - rend[q].y);
  for (const i of order) { const r = rend[i]; sheep(r.x, r.y, r.s, r.face, i === REDI, r.a, r.hd); }
  if (trR < 1) for (const f of fading) f.sc.over && f.sc.over(f.t, f.o * (1 - sm(e * 1.5)));
  const oa = (scene.from ? 1 : sm((e - .5) / .5)) * (arr >= 0 ? sm((arr - 40) / 40) : 1);
  scene.over && scene.over(sT, oa);
  caption(oa);
}
/* the scene's caption: one line under the drawing, saying what it shows now */
let capTxt = null, capAt = '', capOp = null, captionHeight = 0;
function caption(a) {
  const el = $('cap'), txt = scene.cap ? scene.cap(sT) : '';
  if (txt !== capTxt) { capTxt = txt; el.textContent = txt; el.hidden = !txt; captionHeight = el.offsetHeight; }
  if (!txt) return;
  /* the place is written only when it moves; a fade writes only the opacity */
  const b = scene.g.box, x = Math.round(b.x + b.w / 2);
  const y = Math.round(Math.min(scene.ext[1] - CAPH + 10, STACK ? scene.g.pn.top - 10 - captionHeight : H - 26)), at = x + ',' + y, op = a >= .99 ? '' : a.toFixed(2);
  if (at !== capAt) { capAt = at; el.style.left = x + 'px'; el.style.top = y + 'px'; }
  if (op !== capOp) { capOp = op; el.style.opacity = op; }
}
function tick() {
  gT++; sT++;
  if (tr < 1) {
    tr = Math.min(1, tr + 1 / TRn);
    if (tr >= 1) { if (refit) { refit = false; rebuild(); } }
  }
  if (arr >= 0 && ++arr > ARR_END) { arr = -1; }
  if (tr < 1) for (const f of fading) f.t++;
}
let last = null, acc = 0, frameId = 0, trDrawn = -1;
const STEP = 1000 / 60;
/* ticks change the state; a frame draws it, at the walk's place between ticks. A frame that brings
   no tick and no new walk position (every other frame at 120 Hz, at rest) draws nothing */
function advance(now) {
  if (last === null) last = now;
  acc += Math.min(120, now - last); last = now;
  let n = 0; while (acc >= STEP && n < 8) { tick(); acc -= STEP; n++; }
  trR = tr < 1 ? Math.min(1, tr + acc / STEP / TRn) : 1;
  if (!n && trR === trDrawn) return;
  trDrawn = trR; pose(); draw();
}
/* The engraving is static outside a requested replay. Only a visible tour
   runs the canvas clock. Reduced motion shows the key frame of each stop. */
function frame(now) {
  advance(now);
  frameId = requestAnimationFrame(frame);
}
function syncClock() {
  cancelAnimationFrame(frameId);
  last = null;
  acc = 0;
  if (scene && !reduced && !document.hidden) frameId = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', syncClock);
motion.addEventListener('change', () => {
  reduced = motion.matches;
  syncClock();
  for (const el of leaving) el.remove();
  leaving = [];
  if (scene) {
    renderDom(view, true);
    if (reduced) { arr = -1; still(); }
  }
});

/* ---------- page ---------- */
const $ = id => document.getElementById(id);
/* In words, in code or as a quiz: words on every load, then the reader's choice holds from view to view */
let reading = 'words', sayT = 0;
const list = $('list'), listBtns = () => [...list.querySelectorAll('ol button')], leanD = $('lean');
/* the stops whose run can be wound back and walked again */
const REPLAYS = { deterministic: DET };
/* words arrive as the flock settles: the old text fades where it stands and the new rises in behind
   the walk. The motion is the compositor's (opacity and transform), so it holds while the canvas works */
const EASE = 'cubic-bezier(.16,1,.3,1)';
let txtEls = [];
function textIn(els, d0, step, dur) {
  for (const el of txtEls) for (const an of el.getAnimations()) if (an.id === 'txt') an.cancel();
  txtEls = []; if (reduced) return;
  els.filter(Boolean).forEach((el, k) => {
    const d = Array.isArray(d0) ? d0[k] : d0 + k * step;
    const an = el.animate([{ opacity: .48, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { delay: d * STEP, duration: (dur || 30) * STEP, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'backwards' });
    an.id = 'txt'; txtEls.push(el);
  });
}
/* a view's words into a panel: the live one, or the hidden stand-in that measures them. A stop read
   two ways shares its heading, text and code cells between both variants. */
const wordsOf = (v, k) => VCOPY[k] ? VCOPY[k] : [COPY[v][1], COPY[v][2]];
/* words with `code` marks: the marked runs become <code>, the rest stays text */
function inl(el, s) {
  el.replaceChildren(...s.split('`').map((t, j) => { if (!(j % 2)) return document.createTextNode(t); const c = document.createElement('code'); c.textContent = t; return c; }));
  return el;
}
function bodyOf(words) {
  const d = document.createElement('div');
  for (const part of [].concat(Array.isArray(words) ? words : [words])) {
    if (typeof part === 'string') { d.append(inl(document.createElement('p'), part)); continue; }
    const h = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p');
    h.className = 'half'; b.textContent = part[0]; inl(p, part[1]); h.append(b, p); d.append(h);
  }
  return d;
}
function fillPanel(root, v, measure) {
  const q = sel => root.querySelector(sel), ks = variants(v), cur = vkey(v);
  const on = (el, k) => { el.dataset.k = k; el.classList.toggle('on', k === cur); return el; };
  q('h1').replaceChildren(...ks.map(k => { const sp = document.createElement('span'); sp.className = 'vt'; sp.textContent = wordsOf(v, k)[0]; return on(sp, k); }));
  const vw = q('.views'); vw.hidden = !SUB[v];
  vw.replaceChildren(...(SUB[v] || []).map(([lab, k]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = lab; b.dataset.k = k; b.setAttribute('aria-pressed', k === cur ? 'true' : 'false'); return b; }));
  q('.body').replaceChildren(...ks.map(k => { const d = bodyOf(wordsOf(v, k)[1]); d.className = 'bv'; return on(d, k); }));
  /* a trail's last stop hands over to the other trail, and points out to the docs, packages, gallery and blog */
  const nx = nextOf(v), over = trailOf(nx) !== trailOf(v), label = 'Walk the ' + TNAME[trailOf(nx)].toLowerCase();
  const ho = q('.handoff'); if (ho) { ho.hidden = !over; ho.querySelector('button').textContent = label + ' →'; }
  q('.det').hidden = !REPLAYS[v] || reduced;
  /* the snippets: one line per span, its tokens set as text; a caption over it where it needs one,
     and under it where the excerpt lives in the public source */
  q('.code').replaceChildren(...ks.map(k => {
    const d = document.createElement('div'), c = CODE[k], hl = CODE_HL[k] || [], pre = document.createElement('pre');
    if (CCAP[k]) { const p = document.createElement('p'); p.className = 'ccap'; p.textContent = CCAP[k]; d.append(p); }
    pre.replaceChildren(...c.src.map((l, j) => { const sp = document.createElement('span'), no = c.no.includes(j); sp.append(...codeLine(l, hl[j], no)); if (no) sp.className = 'no'; return sp; }));
    d.append(pre);
    if (SRC[k]) { const p = document.createElement('p'); p.className = 'src'; p.append(...SRC[k].map(([lab, path]) => { const a = document.createElement('a'); a.href = new URL(path, SRC_AT).href; a.textContent = lab; a.rel = 'noopener'; return a; })); d.append(p); }
    d.className = 'cv'; return on(d, k);
  }));
  fillActs(root, v);
  fillQuiz(root, v);
  root.dataset.r = reading;
  if (!measure) fitCode(root);
  root.querySelectorAll('.deep button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === reading ? 'true' : 'false'));
}
/* the quiz: the stop’s check (CHECKS, from tools/checks/questions.json) on the shared core. The
   question is one per stop, whichever reading of the stop is open. The trail's last unanswered
   stop also keeps room for the line that says the trail is done, so answering moves nothing. */
const answered = v => !!CHECKS[v] && CK.has(CHECKS[v].id);
const DONE_LINE = { stack: 'Every stop on the stack, answered.', language: 'Every stop on the language trail, answered.' };
let quizW = null;
function fillQuiz(root, v) {
  const fs = root.querySelector('.quiz'), d = CHECKS[v], live = root === $('panel'), t = trailOf(v);
  fs.replaceChildren(); if (live) quizW = null;
  if (!d) return;
  /* the panel already speaks when the stop changes; an answer is said once, through #status */
  fs.setAttribute('aria-live', 'off');
  const line = TRAILS[t].every(s => s === v || answered(s)) ? DONE_LINE[t] : '';
  const w = CK.wire(fs, live ? { ...d, line, onMark: ok => marked(v, ok), announce: say } : { ...d, line });
  if (live) quizW = w;
}
function marked(v, ok) {
  paintMarks();
  const t = trailOf(v);
  if (!ok || !TRAILS[t].every(answered)) return '';
  if (!reduced) hopAt = gT;
  return DONE_LINE[t];
}
function paintMarks() {
  for (const b of listBtns()) {
    const on = answered(b.dataset.v), sr = b.querySelector('.sr');
    b.classList.toggle('done', on); if (sr) sr.textContent = on ? ', answered' : '';
  }
  const t = trailOf(view), tally = $('tally');
  tally.hidden = !t || reading !== 'quiz';
  if (!t) return;
  const L = TRAILS[t], i = L.indexOf(view);
  tally.textContent = L.filter(answered).length + ' / ' + L.length;
  $('bNow').setAttribute('aria-label', COPY[view][0] + ', ' + (i + 1) + ' of ' + L.length + ' on the ' + TNAME[t] + ' trail' + (answered(view) ? ', answered' : '') + '. All stops');
}
/* the controls a scene answers to: native buttons; a switch shows whether it is on */
const ACT_LABEL = {
  cut: k => stOf(k).runs ? 'Replay cut' : 'Cut power',
  add: k => (stOf(k).n || 0) >= 3 ? 'Start over' : 'Add a Place',
  move: k => reduced
    ? ['Move Place A', 'Claim the Store head', 'Prepare to serve', 'Start serving', 'Move Place A'][stOf(k).k || 0]
    : 'Move Place A',
};
function fillActs(root, v) {
  const k = vkey(v), A = ACTS[k] || [], box = root.querySelector('.acts');
  box.hidden = !A.length;
  box.replaceChildren(...A.map(([lab, name, sw]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.a = name; b.textContent = ACT_LABEL[name] ? ACT_LABEL[name](k) : lab;
    if (sw) b.setAttribute('aria-pressed', stOf(k)[name] ? 'true' : 'false');
    if (name === 'lean') b.setAttribute('aria-haspopup', 'dialog');
    return b;
  }));
}
/* CODE_HL holds the precomputed highlight ranges. A line is
   split, never rewritten: its pieces join back to exactly the line. Shell transcripts are not
   Hirsel: the prompt and the comment step back, the rest is plain ink. On the one refused line the
   code itself is underlined in red and its comment is red; a refused transcript line is all red. */
function codeLine(l, hl, no) {
  const out = [], put = (to, t, c) => { if (!t) return; if (!c) { to.push(document.createTextNode(t)); return; } const e = document.createElement('span'); e.className = c; e.textContent = t; to.push(e); };
  if (!hl) {
    if (!l.startsWith('$ ')) { put(out, l, no ? 'out' : ''); return out; }
    const h = l.indexOf(' #'); put(out, '$', 'p');
    put(out, h > 0 ? l.slice(1, h) : l.slice(1)); if (h > 0) put(out, l.slice(h), 'c');
    return out;
  }
  /* the line as pieces [from, to, class], gaps plain; a refused line is cut again where its code
     starts and ends, and the pieces between go inside one underlined span */
  const cuts = new Set([0, l.length]), cm = hl.find(r => r[2] === 'c');
  for (const [a, n] of hl) cuts.add(a).add(a + n);
  const lo = l.length - l.trimStart().length, hi = l.slice(0, cm ? cm[0] : l.length).trimEnd().length;
  if (no) cuts.add(lo).add(hi);
  const at = [...cuts].sort((a, b) => a - b);
  let x = null;
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i], r = hl.find(r => r[0] <= a && a < r[0] + r[1]);
    if (no && a >= lo && a < hi) { if (!x) { x = document.createElement('span'); x.className = 'x'; out.push(x); } const y = []; put(y, l.slice(a, at[i + 1]), r ? r[2] : ''); x.append(...y); }
    else put(out, l.slice(a, at[i + 1]), r ? r[2] : '');
  }
  return out;
}
/* Long code wraps at the same readable size as short examples. */
function fitCode(root) {
  const box = root.querySelector('.code');
  const reads = [root.querySelector('.body'), box, root.querySelector('.quiz')];
  reads.forEach(el => { el.style.maxHeight = ''; });
  /* the panel has a ceiling (stacked, its max-height; beside the scene, the room under the ridge): a reading taller than the room left under the heading and the
     switch scrolls inside its slot, so the heading never scrolls away */
  if (root === $('panel')) {
    const cap = STACK ? parseFloat(getComputedStyle(root).maxHeight) : H - 16 - (+root.dataset.by || 16), over = cap ? root.scrollHeight - cap : 0;
    if (over > 0) { const room = Math.max(100, root.querySelector('.slot').offsetHeight - over + 2); reads.forEach(el => { el.style.maxHeight = room + 'px'; }); }
  }
  reads.forEach(fadeMore);
}
function fadeMore(el) { el.classList.toggle('more', el.scrollTop + el.clientHeight < el.scrollHeight - 1); }
function renderDom(v, quiet) {
  const hill = v === 'hill', t = trailOf(v), c = COPY[v];
  document.documentElement.classList.toggle('walk-mode', !hill);
  document.body.classList.toggle('in-walk', !hill);
  if (!hill) resize();
  $('wm').hidden = hill; $('land').hidden = !hill; $('about').hidden = !hill;
  for (const id of ['tiles', 'serving', 'proofs']) if ($(id)) $(id).hidden = !hill;
  if ($('homeFooter')) $('homeFooter').hidden = !hill;
  $('panel').hidden = hill; $('bar').hidden = hill;
  listBtns().forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (!hill) {
    fillPanel($('panel'), v);
    const pv = prevOf(v), nx = nextOf(v), over = trailOf(nx) !== t, L = TRAILS[t], i = L.indexOf(v);
    $('bName').textContent = (SHORT[v] || c[0]) + ' · ' + (i + 1) + ' of ' + L.length;
    $('bPrev').disabled = !pv; $('bPrev').setAttribute('aria-label', pv ? 'Back to ' + COPY[pv][0] : 'Back');
    $('bNext').classList.toggle('over', over); $('bNext').setAttribute('aria-label', over ? 'On to the ' + TNAME[trailOf(nx)] + ' trail' : 'On to ' + COPY[nx][0]);
  }
  $('det').hidden = !REPLAYS[v] || reduced;
  paintMarks();
  if (quiet) return;
  if (!hill) textIn([$('pTitle'), $('slot')], 0, 2, 12);
}
const SHORT = { local: 'Content-addressed', authority: 'Authority' };
/* walking: on along the trail, back to the hill from its first stop, and over to the other trail past its last */
function nextOf(v) { const t = trailOf(v); if (!t) return ENTRY.stack; const L = TRAILS[t], i = L.indexOf(v); return i < L.length - 1 ? L[i + 1] : TRAILS[otherTrail(t)][0]; }
function prevOf(v) { const t = trailOf(v); if (!t) return null; const L = TRAILS[t], i = L.indexOf(v); return i > 0 ? L[i - 1] : 'hill'; }
function go(d) { const n = d > 0 ? nextOf(view) : prevOf(view); if (n) setView(n); }
/* Keep both trails within a single keyboard-accessible list. */
for (const [trail, stops] of Object.entries(TRAILS)) {
  const section = document.createElement('section'), heading = document.createElement('h3'), ol = document.createElement('ol');
  heading.textContent = TNAME[trail];
  for (const [index, v] of stops.entries()) {
    const li = document.createElement('li'), button = document.createElement('button');
    const number = document.createElement('i'), sr = document.createElement('span');
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1);
    sr.className = 'sr';
    button.type = 'button';
    button.dataset.v = v;
    button.append(number, COPY[v][0], sr);
    li.append(button);
    ol.append(li);
  }
  section.append(heading, ol);
  $('listItems').append(section);
}

crossing();
weather();
const h0 = location.hash.slice(1), v0 = viewOfHash(h0);
setView('hill', true);
if (v0 && !document.getElementById(h0)) setView(v0, true);
const rebuild = () => {
  if (!scene) return;
  resize();
  const keepT = sT, rof = scene.rof.slice();
  renderDom(view, true);
  scene = build(view);
  /* the red ram keeps the red place, wherever the new layout put it */
  const was = rof.indexOf(REDI); if (was !== scene.rs) { rof[was] = rof[scene.rs]; rof[scene.rs] = REDI; }
  bindScene(scene, rof);
  panB = pan = scene.g.pTo; rbB = rb = scene.g.rTo; fading = []; tr = trR = 1; sT = keepT; strips = null;
  if (reduced) still(); else { pose(); draw(); }
};
addEventListener('resize', rebuild);
/* headings reflow when the web fonts arrive; re-measure the panel and landing block then */
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fontGen++; if (tr >= 1) rebuild(); else refit = true; });

$('wm').setAttribute('aria-keyshortcuts', 'Escape');
$('wm').addEventListener('click', () => setView('hill'));
// With no script the same link leads into the server-rendered feature list.
$('walkIn').setAttribute('href', '#stack/' + ENTRY.stack);
$('handBtn').addEventListener('click', () => go(1));
$('bPrev').addEventListener('click', () => go(-1));
$('bNext').addEventListener('click', () => go(1));
/* the whole list: opened from where you are, closed by Escape, the cross, a tap outside or a choice */
let opener = null;
function openList(from) {
  opener = from; from.setAttribute('aria-expanded', 'true'); list.showModal();
  (list.querySelector('ol button[aria-current]') || listBtns()[0]).focus();
}
list.addEventListener('close', () => {
  if (!opener) return; opener.setAttribute('aria-expanded', 'false');
  const back = opener; opener = null;
  if (document.activeElement === $('pTitle')) return;
  if (back && back.offsetParent) back.focus({ preventScroll: true });
});
$('bNow').addEventListener('click', e => openList(e.currentTarget));
$('listX').addEventListener('click', () => list.close());
list.addEventListener('click', e => { const r = list.getBoundingClientRect(); if (e.target === list && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) list.close(); });
$('listItems').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; list.close(); setView(b.dataset.v); $('pTitle').focus({preventScroll:true}); });
/* Safe's Lean proof, in a card over the stop: its words, the Hirsel function, the theorem and where
   both live; closed by Escape, the cross or a tap outside, and focus goes back to the pill */
let leanFrom = null;
function openLean(from) {
  $('leanT').textContent = LEAN[0]; $('leanP').textContent = LEAN[1];
  const block = (cap, lines) => {
    const d = document.createElement('div'), p = document.createElement('p'), pre = document.createElement('pre');
    p.className = 'ccap'; p.textContent = cap; pre.replaceChildren(...lines); d.append(p, pre); return d;
  };
  const c = CODE.safe_lean, hl = CODE_HL.safe_lean || [];
  const fn = c.src.map((l, j) => { const sp = document.createElement('span'); sp.append(...codeLine(l, hl[j], false)); return sp; });
  const thm = LEAN_THM.map(toks => {
    const sp = document.createElement('span');
    sp.append(...toks.map(t => { if (typeof t === 'string') return document.createTextNode(t); const e = document.createElement('span'); e.className = t[0]; e.textContent = t[1]; return e; }));
    return sp;
  });
  const src = document.createElement('p'); src.className = 'src';
  src.append(...SRC.safe_lean.map(([lab, path]) => { const a = document.createElement('a'); a.href = SRC_AT + path; a.textContent = lab; a.rel = 'noopener'; return a; }));
  $('leanCode').replaceChildren(block(CCAP.safe_lean, fn), block('The theorem Lean checks', thm), src);
  leanFrom = from; from.setAttribute('aria-expanded', 'true'); leanD.showModal();
}
leanD.addEventListener('close', () => {
  const b = leanFrom; leanFrom = null; if (!b) return;
  b.setAttribute('aria-expanded', 'false'); if (b.isConnected && b.offsetParent) b.focus({ preventScroll: true });
});
$('leanX').addEventListener('click', () => leanD.close());
leanD.addEventListener('click', e => { const r = leanD.getBoundingClientRect(); if (e.target === leanD && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) leanD.close(); });
/* replay: wind the run back and play it again over the prints already on the ground */
$('replayBtn').addEventListener('click', () => {
  const run = REPLAYS[view]; if (!run) return;
  sT = run.rewindFrom(sT);
  /* the mark turns back once, as the run does */
  const ic = $('replayBtn').querySelector('svg'); if (ic && ic.animate) ic.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], { duration: 700, easing: EASE });
});
/* Fit the scene to the visible reading when its height changes. */
$('deep').addEventListener('click', e => {
  const b = e.target.closest('button[data-r]'); if (!b || b.dataset.r === reading) return;
  reading = b.dataset.r;
  rebuild();
});
/* marks set in another tab: the open question and every mark follow */
CK.prune(Object.values(CHECKS).map(d => d.id));
CK.on(() => { if (quizW) quizW.sync(); paintMarks();  });
/* a stop's second reading: its words, code and scene change together, the walk stays where it is */
$('views').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
  SUBV[view] = SUB[view].findIndex(x => x[1] === b.dataset.k);
  for (const k of variants(view)) ST[k] = {};
  setView(view, false, true);
  $('views').querySelector('[data-k="' + b.dataset.k + '"]').focus({ preventScroll: true });
  say(b.textContent + '. ' + (scene.cap ? scene.cap(sT) : ''));
});
/* the scene's controls: each sets a time on the scene clock, which the scene reads back */
function act(name) {
  const k = vkey(view), st = stOf(k), T = sT + .001;
  switch (k + ':' + name) {
    case 'handler:call': case 'places:call': st.call = T; break;
    case 'store:tiered': st.tiered = st.tiered ? 0 : T; break;
    case 'reactive:change': st.k = st.change === undefined ? 1 : 1 - (st.k || 0); st.change = T; break;
    case 'durable:cut': st.runs = (st.runs || 0) + 1; st.cut = T; break;
    case 'packing:add': if ((st.n || 0) >= 3) st.n = 0; else { st.n = (st.n || 0) + 1; st.add = T; } break;
    case 'fleet:move':
      if (reduced) { if ((st.k || 0) >= 4) { st.side0 = 1 - (st.side0 || 0); st.k = 1; } else st.k = (st.k || 0) + 1; }
      else { if (st.m !== undefined && T - st.m < FLEET_T[3] + 10) return; if (st.m !== undefined) st.side0 = 1 - (st.side0 || 0); st.m = T; }
      break;
    case 'simulation:replay': st.runs = (st.runs || 0) + 1; st.replay = T; break;
    case 'packages:comment': st.comment = st.comment ? 0 : T; st.ceiling = 0; break;
    case 'packages:ceiling': st.ceiling = st.ceiling ? 0 : T; st.comment = 0; break;
    case 'local_rev:callee': case 'local_rev:comment': st.log = (st.log || []).concat([[name, T]]); break;
    default: return;
  }
  fillActs($('panel'), view);
  const b = $('acts').querySelector('[data-a="' + name + '"]'); if (b) b.focus({ preventScroll: true });
  say(scene.cap ? scene.cap(sT) : '');
  if (reduced) { pose(); draw(); }
}
$('acts').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b) return; if (b.dataset.a === 'lean') openLean(b); else act(b.dataset.a); });
/* what a control did, said once for a screen reader */
function say(t) { const el = $('status'); el.textContent = ''; clearTimeout(sayT); sayT = setTimeout(() => { el.textContent = t; }, 60); }
let ptrFocus = null;
$('panel').addEventListener('pointerdown', e => { ptrFocus = e.target.closest('button,a'); });
$('panel').addEventListener('keydown', e => { if (e.key === 'Tab') ptrFocus = null; });
[$('pBody'), $('code'), $('quiz')].forEach(el => el.addEventListener('scroll', () => fadeMore(el), { passive: true }));
addEventListener('hashchange', () => { const h = viewOfHash(location.hash.slice(1)); if (list.open) list.close(); setView(h || 'hill', true); });
addEventListener('keydown', e => {
  swiped = false;
  if (leanD.open || $('cmdk')?.open) return;
  if (list.open) {
    /* up and down walk the list; everything else is the dialog's own (Tab, Escape) */
    const B = listBtns(), k = B.indexOf(document.activeElement), d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); B.at(e.key === 'Home' ? 0 : -1).focus(); return; }
    if (d) { e.preventDefault(); B[(k + d + B.length) % B.length].focus(); }
    return;
  }
  if (e.target.closest && e.target.closest('input,textarea')) return;
  /* a panel control pressed with the pointer lets go of focus when the keys walk on, so the walk
     does not light a keyboard ring on a button the reader never reached by keyboard */
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && ptrFocus && document.activeElement === ptrFocus) ptrFocus.blur();
  if (e.key === 'Escape' && view !== 'hill') { setView('hill'); return; }
  if (view === 'hill') return;
  if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === 's') { e.preventDefault(); openList($('bNow')); return; }
  /* 1 to 4 answer the open question; focus moves to the option only if it is already in the question */
  if (reading === 'quiz' && CK.key(e, $('quiz'))) return;
  if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1);
});
/* swipe: a sideways stroke walks one view, left on and right back, through the same go() as every
   other control. A stroke must commit sideways early (otherwise it is the panel's scroll), go far
   enough or fast enough, and not start in the edge band where a phone's own back gesture lives. */
const SW = { EDGE: 24, SLOP: 10, FAR: .18, MIN: 56, FLICK: 28, VEL: .35 };
let sw = null, swiped = false;
const touching = new Set(), vv = window.visualViewport, zoomed = () => !!vv && vv.scale > 1.01;
if (vv) vv.addEventListener('resize', () => document.documentElement.classList.toggle('zoomed', zoomed()));
addEventListener('pointerdown', e => {
  swiped = false; if (view === 'hill' || e.pointerType === 'mouse') return;
  touching.add(e.pointerId);
  if (touching.size > 1 || list.open || leanD.open || zoomed() || e.clientX < SW.EDGE || e.clientX > innerWidth - SW.EDGE) { sw = null; return; }
  sw = { id: e.pointerId, x: e.clientX, y: e.clientY, lock: '', pts: [[e.clientX, e.timeStamp]] };
}, true);
addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.lock && Math.hypot(dx, dy) > SW.SLOP) sw.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
  if (sw.lock === 'y') { sw = null; return; }
  sw.pts.push([e.clientX, e.timeStamp]); if (sw.pts.length > 6) sw.pts.shift();
}, true);
const endTouch = e => {
  touching.delete(e.pointerId);
  if (!sw || e.pointerId !== sw.id) return;
  const s = sw; sw = null;
  if (e.type !== 'pointerup' || s.lock !== 'x' || list.open || leanD.open) return;
  const dx = e.clientX - s.x, dy = e.clientY - s.y;
  if (Math.abs(dx) < Math.abs(dy) * 1.2) return;
  /* speed over the last few samples, in the stroke's own direction */
  const p0 = s.pts.find(p => e.timeStamp - p[1] <= 100) || s.pts[0], v = (e.clientX - p0[0]) / Math.max(1, e.timeStamp - p0[1]);
  const far = Math.abs(dx) >= Math.max(SW.MIN, innerWidth * SW.FAR), flick = Math.abs(dx) >= SW.FLICK && Math.abs(v) >= SW.VEL && Math.sign(v) === Math.sign(dx);
  if (!far && !flick) return;
  if (getSelection && String(getSelection()).length) return;
  swiped = true; go(dx < 0 ? 1 : -1);
};
/* once a stroke is ours, the browser makes no scroll or fling of it, so the next tap is a plain tap */
addEventListener('touchmove', e => { if (sw && sw.lock === 'x' && e.cancelable) e.preventDefault(); }, { passive: false });
addEventListener('pointerup', endTouch, true);
addEventListener('pointercancel', endTouch, true);
/* the tap a stroke ends on is not also a press */
addEventListener('click', e => { if (swiped) { swiped = false; e.preventDefault(); e.stopPropagation(); } }, true);
/* the wheel: one notch or one trackpad stroke walks one view, through the same go(). Deltas add up
   until they pass a step; then the wheel is held until the walk has landed and the wheel has been
   quiet a moment, so a stroke's long inertial tail never walks on past the next view. A wheel over
   anything that can still scroll that way scrolls it instead; pinch zoom (ctrlKey) and sideways
   strokes are the browser's. */
const WH = { STEP: 60, QUIET: 350, LINE: 40, GAP: 200 };
let whAcc = 0, whAt = -1e9, whHeld = false;
function scrollsFurther(el, dy) {
  for (let n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) {
    if (n.scrollHeight <= n.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
    if (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0) return true;
  }
  return false;
}
addEventListener('wheel', e => {
  if (view === 'hill' || e.ctrlKey || list.open || leanD.open) return;
  const k = e.deltaMode === 1 ? WH.LINE : e.deltaMode === 2 ? innerHeight : 1, dx = e.deltaX * k, dy = e.deltaY * k;
  if (!dy || Math.abs(dx) >= Math.abs(dy)) return;
  const t = e.timeStamp, gap = t - whAt; whAt = t;
  if (scrollsFurther(e.target, dy)) { whAcc = 0; return; }
  if (whHeld) { if (tr < 1 || gap < WH.QUIET) return; whHeld = false; }
  if (gap > WH.GAP || Math.sign(dy) !== Math.sign(whAcc)) whAcc = 0;
  whAcc += dy;
  if (Math.abs(whAcc) < WH.STEP) return;
  const d = whAcc > 0 ? 1 : -1; whAcc = 0; whHeld = true; go(d);
}, { passive: true });

// The first list comes from this server's actual lockfile. The other shelves
// use the registry snapshot from this build and never contact it from the page.
async function mountLibraries() {
  const panel = document.querySelector('#ecosystem .lib-browser');
  if (!panel) return;
  const response = await fetch('/ecosystem.json');
  if (!response.ok) return;
  const index = await response.json();
  if (!Array.isArray(index) || !index.length) return;
  const shelves = {
    'This site': [],
    Agents: ['lash@1', 'llm@1', 'mcp@1', 'jsonschema@1'],
    Data: ['analytics@2', 'parquet@1', 'postgres@1', 'sqlite@1'],
    Games: ['physics@1', 'gfx@1', 'voxel@1', 'netcode@1'],
    Media: ['media_container@1', 'video_transcode@1', 'webrtc_sfu@1', 'opus_native@1'],
    All: index,
  };
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const locked = panel.querySelector('#siteLibraries'), results = make('ul'), tools = make('div');
  const group = make('div'), query = make('input'), status = make('span');
  tools.className = 'lib-tools';
  group.className = 'lib-shelves';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Browse packages');
  query.type = 'search';
  query.autocomplete = 'off';
  query.placeholder = 'Search ' + index.length + ' packages';
  query.setAttribute('aria-label', 'Search all registry packages');
  status.className = 'sr-only';
  status.setAttribute('role', 'status');
  results.className = 'lib-list';
  results.setAttribute('aria-label', 'Registry packages');
  const symbols = new Map(index.map(row => [row.identity, row]));
  const arrow = locked.querySelector('svg');
  const row = entry => {
    const item = make('li'), a = make('a');
    const parts = entry.identity.split('/').map(encodeURIComponent).join('/').replace(/%40/g, '@');
    a.href = 'https://pkg.hirsel.ai/p/' + parts + '/' + encodeURIComponent(entry.version);
    a.append(make('code', entry.identity), make('span', entry.description), make('span', entry.version));
    if (arrow) a.append(arrow.cloneNode(true));
    item.append(a);
    return item;
  };
  let active = 'This site';
  function paint() {
    const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const selected = terms.length ? 'All' : active;
    for (const b of group.children) b.setAttribute('aria-pressed', String(b.textContent === selected));
    locked.hidden = selected !== 'This site';
    results.hidden = !locked.hidden;
    results.replaceChildren();
    results.scrollTop = 0;
    if (!locked.hidden) {
      status.textContent = 'Showing this server’s dependencies';
      return;
    }
    const rows = selected === 'All' ? index.filter(p => {
      const match = (p.identity + ' ' + p.description + ' ' + p.version + ' ' + p.authority_verdict).toLowerCase();
      return terms.every(t => match.includes(t));
    }) : shelves[selected].map(id => symbols.get('hirsel.ai/' + id)).filter(Boolean);
    status.textContent = rows.length + (rows.length === 1 ? ' package' : ' packages');
    if (!rows.length) {
      results.append(make('li', 'No matching packages. Try a name like “decimal” or a task like “video”.'));
    } else results.append(...rows.map(row));
  }
  for (const name of Object.keys(shelves)) {
    const button = make('button', name);
    button.type = 'button';
    button.onclick = () => {active = name; query.value = ''; paint();};
    group.append(button);
  }
  query.oninput = paint;
  tools.append(group, query, status);
  panel.prepend(tools);
  locked.after(results);
  paint();
}
mountLibraries().catch(() => { /* The server-rendered list and registry link remain usable. */ });
