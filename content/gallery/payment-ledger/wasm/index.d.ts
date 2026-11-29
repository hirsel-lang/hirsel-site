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
export type Arg0_1 = number;
export type Value0 = Uint8Array;
export type Arg1_0 = Uint8Array;
export type Value1 = boolean;
export type Arg2_0 = Uint8Array;
export type Arg2_1 = bigint;
export type Arg2_2 = number;
export type Arg2_3 = number;
export type Arg2_4 = number;
export type Arg2_5 = bigint;
export type Value2 = Uint8Array;
export type Arg3_0 = number;
export type Value3 = Uint8Array;
export type Arg4_0 = Uint8Array;
export type Arg4_1 = number;
export type Value4 = Uint8Array;
export type Arg5_0 = Uint8Array;
export type Value5Def0 = { tag: "NoReply" } | { tag: "Reply"; value: Value5Def1 };
export type Value5Def1 = { "request": Value5Def2; "outcome": Value5Def3 };
export type Value5Def2 = { "request_id": bigint; "debit": number; "credit": number; "amount": bigint };
export type Value5Def3 = { tag: "Posted"; value: bigint } | { tag: "Declined"; value: Value5Def4 };
export type Value5Def4 = { tag: "InvalidAmount" } | { tag: "UnknownAccount" } | { tag: "SelfTransfer" } | { tag: "InsufficientFunds" } | { tag: "ConflictingPayload" };
export type Value5 = Value5Def0;
export type Arg6_0 = Uint8Array;
export type Arg6_1 = number;
export type Value6Def0 = { "host": number; "epoch": bigint; "active": boolean; "posted": bigint; "cash": bigint; "clearing": bigint; "reserve": bigint; "pending": bigint; "memory": bigint; "nvme": bigint; "remote": bigint };
export type Value6 = Value6Def0;
export type Arg7_0 = Uint8Array;
export type Arg7_1 = number;
export type Arg7_2 = number;
export type Value7 = Uint8Array;
export type Arg8_0 = Uint8Array;
export type Value8Def0 = { "tick": bigint; "host_a": boolean; "host_b": boolean; "host_c": boolean; "merchants": number; "packets": number };
export type Value8 = Value8Def0;
export type Arg9_0 = Uint8Array;
export type Arg9_1 = number;
export type Value9Def0 = { "event": Value9Def1; "shard": number; "source": number; "target": number; "born": bigint };
export type Value9Def1 = { tag: "Woke" } | { tag: "Submitted" } | { tag: "Booked" } | { tag: "BusinessRefusal"; value: Value9Def2 } | { tag: "Replayed" } | { tag: "ReplyLost" } | { tag: "Moved" } | { tag: "Fenced" } | { tag: "HostDown" } | { tag: "NoRoute" } | { tag: "Flushed"; value: bigint } | { tag: "Spilled"; value: Value9Def3 } | { tag: "Slept" };
export type Value9Def2 = { tag: "InvalidAmount" } | { tag: "UnknownAccount" } | { tag: "SelfTransfer" } | { tag: "InsufficientFunds" } | { tag: "ConflictingPayload" };
export type Value9Def3 = { tag: "Memory" } | { tag: "LocalNvme" } | { tag: "RemoteObject" };
export type Value9 = Value9Def0;
export type Arg10_0 = Uint8Array;
export type Arg10_1 = number;
export type Arg10_2 = number;
export type Arg10_3 = bigint;
export type Arg10_4 = bigint;
export type Value10 = Uint8Array;
export type Arg11_0 = Uint8Array;
export type Arg11_1 = number;
export type Value11 = Uint8Array;
export type Arg12_0 = Uint8Array;
export type Value12 = Uint8Array;
export type Arg13_0 = Uint8Array;
export type Arg13_1 = bigint;
export type Arg13_2 = number;
export type Arg13_3 = number;
export type Arg13_4 = number;
export type Arg13_5 = bigint;
export type Value13 = Uint8Array;
export interface Binding { readonly call: { "browser": { "burst_transfers": (arg0: Arg0_0, arg1: Arg0_1, limits: Limits) => Outcome<Value0>; "conservation": (arg0: Arg1_0, limits: Limits) => Outcome<Value1>; "drop_reply_and_retry": (arg0: Arg2_0, arg1: Arg2_1, arg2: Arg2_2, arg3: Arg2_3, arg4: Arg2_4, arg5: Arg2_5, limits: Limits) => Outcome<Value2>; "init_world": (arg0: Arg3_0, limits: Limits) => Outcome<Value3>; "kill_host": (arg0: Arg4_0, arg1: Arg4_1, limits: Limits) => Outcome<Value4>; "last_reply": (arg0: Arg5_0, limits: Limits) => Outcome<Value5>; "merchant": (arg0: Arg6_0, arg1: Arg6_1, limits: Limits) => Outcome<Value6>; "move_shard": (arg0: Arg7_0, arg1: Arg7_1, arg2: Arg7_2, limits: Limits) => Outcome<Value7>; "overview": (arg0: Arg8_0, limits: Limits) => Outcome<Value8>; "packet_at": (arg0: Arg9_0, arg1: Arg9_1, limits: Limits) => Outcome<Value9>; "send_stale_write": (arg0: Arg10_0, arg1: Arg10_1, arg2: Arg10_2, arg3: Arg10_3, arg4: Arg10_4, limits: Limits) => Outcome<Value10>; "spill_cold_tier": (arg0: Arg11_0, arg1: Arg11_1, limits: Limits) => Outcome<Value11>; "step_tick": (arg0: Arg12_0, limits: Limits) => Outcome<Value12>; "submit_transfer": (arg0: Arg13_0, arg1: Arg13_1, arg2: Arg13_2, arg3: Arg13_3, arg4: Arg13_4, arg5: Arg13_5, limits: Limits) => Outcome<Value13> } }; readonly raw: { "browser": { "burst_transfers": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "conservation": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "drop_reply_and_retry": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "init_world": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "kill_host": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "last_reply": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "merchant": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "move_shard": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "overview": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "packet_at": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "send_stale_write": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "spill_cold_tier": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "step_tick": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array>; "submit_transfer": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array> } } }
