export type Option<T> = {tag:'None'} | {tag:'Some'; value:T};
export type Result<T,E> = {tag:'Ok'; value:T} | {tag:'Error'; value:E};
export interface Limits {bytes:bigint; steps:bigint}
export type Cause = {site:number} & (
  {kind:'Overflow'|'Bounds'|'Division'|'Unwrap'|'Cancelled'|'Stack'} |
  {kind:'Fail'; message:string} | {kind:'Capacity'; requested:bigint; available:bigint} |
  {kind:'OutOfTime'; steps:bigint});
export type BoundaryError = {kind:'WireLimit'} |
  {kind:'Truncated'|'Invalid'|'Utf8'|'Duplicate'|'Trailing'|'Schema'|'Value'|'CountOverflow'; offset:bigint};
export type Outcome<T> = {tag:'Returned'; value:T} | {tag:'Failed'; causes:Cause[]} |
  {tag:'Refused'; error:BoundaryError} | {tag:'Stopped'; reason:'HostMemory'};
export interface LoadOptions {crypto?:Pick<Crypto,'subtle'|'getRandomValues'>}
export function load(source:Uint8Array|ArrayBuffer|Response, options?:LoadOptions):Promise<Binding>;
export type Arg0_0 = Uint8Array;
export type Value0Def0 = { "zero_duplicate_effects": boolean; "quota_conservation": boolean; "monotone_partner_versions": boolean; "no_lost_obligations": boolean; "checked_cut": bigint; "duplicates": bigint; "held_terms": bigint; "active_terms": bigint; "admission_count": bigint; "state_count": bigint; "first_failure": Option<Value0Def1> };
export type Value0Def1 = { "tick": bigint; "job": bigint; "key": string; "expected": string; "observed": string };
export type Value0 = Value0Def0;
export type Arg1_0 = Uint8Array;
export type Value1 = Uint8Array;
export type Arg2_0 = Uint8Array;
export type Value2 = Uint8Array;
export type Arg3_0 = Uint8Array;
export type Value3 = Uint8Array;
export type Arg4_0 = Uint8Array;
export type Value4 = Uint8Array;
export type Value5 = Uint8Array;
export type Arg6_0 = Uint8Array;
export type Value6 = Uint8Array;
export type Arg7_0 = Uint8Array;
export type Arg7_1 = bigint;
export type Value7 = Uint8Array;
export type Arg8_0 = Uint8Array;
export type Value8Def0 = { "tick": bigint; "now_ms": bigint; "next_due_ms": Option<bigint>; "focus_job": Option<bigint>; "quota": Value8Def1; "jobs": Array<Value8Def2>; "events": Array<Value8Def17>; "controls": Array<Value8Def18>; "script": Value8Def19 };
export type Value8Def1 = { "free": bigint; "held": bigint; "active": bigint; "capacity": bigint };
export type Value8Def2 = { "id": bigint; "status": string; "job": Value8Def3; "psp_charges": bigint; "provider_receipt": Option<Value8Def9> };
export type Value8Def3 = { "id": bigint; "terms": Value8Def4; "ordinal": bigint; "slot": string; "work": Value8Def5; "step_id": Option<Value8Def6>; "attempt": bigint; "journal": Value8Def8; "hold": Option<Value8Def10>; "terminal_outcome": Option<string>; "provider_key": Uint8Array; "sends": bigint; "lookups": bigint; "charge_receipt": Option<Value8Def9>; "targets": Array<Value8Def11>; "tracking": Option<Uint8Array>; "partner": Value8Def13 };
export type Value8Def4 = { "namespace": Uint8Array; "job": bigint; "product": Uint8Array; "account": Uint8Array; "token": Uint8Array; "currency": Uint8Array; "amount": bigint };
export type Value8Def5 = { tag: "Dispatch" } | { tag: "Confirm" } | { tag: "Start" } | { tag: "Send" } | { tag: "Reply" } | { tag: "Reopen" } | { tag: "ReleaseDoubt" } | { tag: "Lookup" } | { tag: "Fold" } | { tag: "Deliver" } | { tag: "Parked" } | { tag: "Done" };
export type Value8Def6 = { "run": Value8Def7; "index": bigint };
export type Value8Def7 = { "store_hi": bigint; "store_lo": bigint; "branch": number; "version": bigint; "index": bigint };
export type Value8Def8 = { tag: "Empty" } | { tag: "Started"; value: Uint8Array } | { tag: "Finished"; values: [Uint8Array, Value8Def9] };
export type Value8Def9 = { "terms": Value8Def4; "key": Uint8Array; "approved": boolean };
export type Value8Def10 = { tag: "InDoubt"; value: Value8Def6 } | { tag: "Request"; values: [bigint, bigint, Uint8Array, Uint8Array] } | { tag: "Deadline" };
export type Value8Def11 = { "name": string; "receiver_key": Uint8Array; "generation": bigint; "sends": bigint; "attempts": bigint; "acks": bigint; "applies": bigint; "disposition": Value8Def12; "due_ms": bigint; "reason": Option<string>; "receipt": Option<Uint8Array>; "dead_history": Array<string> };
export type Value8Def12 = { tag: "Due" } | { tag: "Sent" } | { tag: "Applied" } | { tag: "Acked" } | { tag: "DLQ" };
export type Value8Def13 = { "high_water": bigint; "pending": Option<Value8Def14>; "flight": Option<Value8Def14>; "delayed": Option<Value8Def14>; "last_attempt": Option<Value8Def14>; "sink": Option<Value8Def14>; "disposition": Value8Def15; "ack": Option<Value8Def14>; "drain": boolean; "staged": Array<Value8Def14>; "comparisons": Array<Value8Def16>; "writes": Array<Value8Def14> };
export type Value8Def14 = { "version": bigint; "value": string };
export type Value8Def15 = { tag: "Waiting" } | { tag: "Applied" } | { tag: "Replayed" } | { tag: "Stale" } | { tag: "Conflict" };
export type Value8Def16 = { "sent": Value8Def14; "before": Option<Value8Def14>; "after": Option<Value8Def14> };
export type Value8Def17 = { "tick": bigint; "job": bigint; "kind": string; "before": Value8Def5; "after": Value8Def5 };
export type Value8Def18 = { "id": string; "eligible": boolean; "reason": string };
export type Value8Def19 = { tag: "Happy" } | { tag: "Crash" } | { tag: "Poison" } | { tag: "Stale" } | { tag: "Burst" } | { tag: "Drift" };
export type Value8 = Value8Def0;
export type Arg9_0 = Uint8Array;
export type Value9 = Uint8Array;
export interface Binding { readonly call: { "browser": { "audit": (state: Arg0_0, limits: Limits) => Outcome<Value0>; "burst_six": (state: Arg1_0, limits: Limits) => Outcome<Value1>; "change_payload_on_replay": (state: Arg2_0, limits: Limits) => Outcome<Value2>; "crash_psp": (state: Arg3_0, limits: Limits) => Outcome<Value3>; "deliver_stale_webhook": (state: Arg4_0, limits: Limits) => Outcome<Value4>; "init_world": (limits: Limits) => Outcome<Value5>; "poison_analytics": (state: Arg6_0, limits: Limits) => Outcome<Value6>; "redrive_analytics": (state: Arg7_0, expected_generation: Arg7_1, limits: Limits) => Outcome<Value7>; "stage_view": (state: Arg8_0, limits: Limits) => Outcome<Value8>; "step_tick": (state: Arg9_0, limits: Limits) => Outcome<Value9> } }; readonly raw: { "browser": { "audit": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "burst_six": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "change_payload_on_replay": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "crash_psp": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "deliver_stale_webhook": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "init_world": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "poison_analytics": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "redrive_analytics": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "stage_view": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "step_tick": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array> } } }
