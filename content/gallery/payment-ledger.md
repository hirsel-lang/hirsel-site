+++
title   = "Double-entry payment ledger"
group   = "live"
order   = 15
status  = "live"
kicker  = "live · runs in your browser · hirsel-lang/systems"
summary = "Six merchant Places on three hosts, compiled to a 463,652-byte Wasm module that runs in the tab and imports nothing. Drop a reply and retry it, move a shard, send a write from a stale epoch, kill a host or spill a cold tier; the page checks the conservation invariant after every step."

[visual]
kind    = "diagram"
name    = "payment-ledger"
caption = "Each merchant shard has one owner host. M3 moved to host-b at epoch 2, so a write from host-a at epoch 1 is fenced. host-c was killed and its shards moved at epoch 2. Segments spill from memory to local NVMe to remote object storage."

[[proof]]
value  = "463,652 B"
label  = "compute.wasm"
source = "[hirsel-lang/systems@7782c72](https://github.com/hirsel-lang/systems/tree/7782c72f017c12306241820ba8a4f749944f11f4)"

[[proof]]
value  = "0"
label  = "Wasm imports"
source = "[hirsel-lang/systems@7782c72](https://github.com/hirsel-lang/systems/tree/7782c72f017c12306241820ba8a4f749944f11f4)"

[[proof]]
value  = "14"
label  = "exported Hirsel functions"
source = "[hirsel-lang/systems@7782c72](https://github.com/hirsel-lang/systems/tree/7782c72f017c12306241820ba8a4f749944f11f4)"

[[proof]]
value  = "90,000"
label  = "minor units, conserved"
source = "[hirsel-lang/systems@7782c72](https://github.com/hirsel-lang/systems/tree/7782c72f017c12306241820ba8a4f749944f11f4)"

[[links]]
label = "Operate the ledger"
href  = "/gallery/payment-ledger/"
live  = true

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/systems"
+++
