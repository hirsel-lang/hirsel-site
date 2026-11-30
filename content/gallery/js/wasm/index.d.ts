export type Option<T> = {tag:'None'} | {tag:'Some'; value:T};
export type Result<T,E> = {tag:'Ok'; value:T} | {tag:'Error'; value:E};
export interface Limits {bytes:bigint; steps:bigint}
export type Cause = {site:number} & (
  {kind:'Overflow'|'Bounds'|'Division'|'Cancelled'|'Stack'} |
  {kind:'Unwrap'; message:string} | {kind:'Fail'; message:string} |
  {kind:'Capacity'; requested:bigint; available:bigint} |
  {kind:'OutOfTime'; steps:bigint});
export type BoundaryError = {kind:'WireLimit'} |
  {kind:'Truncated'|'Invalid'|'Utf8'|'Duplicate'|'Trailing'|'Schema'|'Value'|'CountOverflow'; offset:bigint};
export type Outcome<T> = {tag:'Returned'; value:T} | {tag:'Failed'; causes:Cause[]} |
  {tag:'Refused'; error:BoundaryError} | {tag:'Stopped'; reason:'HostMemory'};
export interface LoadOptions {crypto?:Pick<Crypto,'subtle'|'getRandomValues'>}
export function load(source:Uint8Array|ArrayBuffer|Response, options?:LoadOptions):Promise<Binding>;
export type Arg0_0 = string;
export type Arg0_1Def0 = { "steps": bigint; "charged_bytes": bigint; "source_bytes": bigint; "depth": number; "calls": number; "wire_bytes": bigint; "result_bytes": bigint; "log_bytes": bigint; "log_count": number; "diagnostic_bytes": bigint; "diagnostic_frames": number };
export type Arg0_1 = Arg0_1Def0;
export type Value0Def0 = { "value_json": Option<Uint8Array>; "logs": Array<Value0Def1>; "error": Option<Value0Def2>; "usage": Value0Def9; "truncation": Value0Def10 };
export type Value0Def1 = { "level": string; "text": string };
export type Value0Def2 = { "kind": Value0Def3; "name": string; "message": string; "site": Option<Value0Def4>; "stack": Array<Value0Def5>; "limit": Option<Value0Def6>; "child": Option<Value0Def7> };
export type Value0Def3 = { tag: "Input" } | { tag: "Syntax" } | { tag: "Runtime" } | { tag: "Serialization" } | { tag: "Tool" } | { tag: "Limit" } | { tag: "Unresolved" } | { tag: "Deadline" } | { tag: "Cancelled" } | { tag: "Revoked" } | { tag: "Incompatible" } | { tag: "Diverged" } | { tag: "Interrupted" } | { tag: "Internal" };
export type Value0Def4 = { "file": string; "line": number; "column": number; "start_byte": number; "end_byte": number };
export type Value0Def5 = { "function": string; "site": Value0Def4; "is_async": boolean };
export type Value0Def6 = { tag: "Source" } | { tag: "Steps" } | { tag: "ChargedBytes" } | { tag: "Depth" } | { tag: "ResultBytes" } | { tag: "Calls" } | { tag: "Wire" };
export type Value0Def7 = { "id": bigint; "name": string; "status": Value0Def8 };
export type Value0Def8 = { tag: "Failed" } | { tag: "Denied" } | { tag: "Gone" } | { tag: "InDoubt" };
export type Value0Def9 = { "steps": bigint; "peak_bytes": bigint; "result_bytes": bigint; "log_bytes": bigint; "calls": number };
export type Value0Def10 = { "logs": boolean; "diagnostic": boolean };
export type Value0 = Value0Def0;
export interface Binding { readonly call: { "js": { "evaluate": (source: Arg0_0, $limits: Arg0_1, limits: Limits) => Outcome<Value0> } }; readonly raw: { "js": { "evaluate": (encodedTuple: Uint8Array, limits: Limits) => Outcome<Uint8Array> } } }
