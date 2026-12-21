+++
title   = "Double-entry payment ledger"
group   = "live"
order   = 15
status  = "live"
kicker  = "live · runs in your browser · hirsel-lang/systems"
summary = "The textbook thirteen-box payment system, rebuilt as one Hirsel Place per merchant: the receipt check, the double-entry posting and the journal append commit in one transaction. Marketplace splits cross merchants with reservation@1 holds and a coordination@1 checkout, and fleet_kernel@1 runs failover and fencing. It runs in your tab as a {{wasm_bytes}}-byte Wasm module with no imports, so you can lose a settlement reply, kill the checkout's host and send stale writes while the page checks that money is conserved."

[visual]
kind    = "diagram"
name    = "payment-ledger"
caption = "Each merchant shard has one owner host. M3 moved to host-b at epoch 2, so a write from host-a at epoch 1 is fenced. host-c was killed and its shards moved at epoch 2. Segments spill from memory to local NVMe to remote object storage."

[[proof]]
value  = "{{wasm_bytes}} B"
label  = "compute.wasm"
source = "[hirsel-lang/systems@d9943f8c](https://github.com/hirsel-lang/systems/tree/d9943f8cc7df0b72a7d1f0426244ca4ebc3bc5c4)"

[[proof]]
value  = "0"
label  = "Wasm imports"
source = "[hirsel-lang/systems@d9943f8c](https://github.com/hirsel-lang/systems/tree/d9943f8cc7df0b72a7d1f0426244ca4ebc3bc5c4)"

[[proof]]
value  = "{{wasm_entries}}"
label  = "SDK entries"
source = "[hirsel-lang/systems@d9943f8c](https://github.com/hirsel-lang/systems/tree/d9943f8cc7df0b72a7d1f0426244ca4ebc3bc5c4)"

[[proof]]
value  = "90,000"
label  = "minor units, conserved"
source = "[hirsel-lang/systems@d9943f8c](https://github.com/hirsel-lang/systems/tree/d9943f8cc7df0b72a7d1f0426244ca4ebc3bc5c4)"

[[links]]
label = "Operate the ledger"
href  = "/gallery/payment-ledger/#controls"
live  = true

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/systems"
+++
