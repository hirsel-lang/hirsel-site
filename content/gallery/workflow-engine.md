+++
title   = "Durable workflow & job engine"
group   = "live"
order   = 16
status  = "live"
kicker  = "live · runs in your browser · hirsel-lang/systems"
summary = "Crash the worker after the charge. Recover the receipt, then redrive one failed delivery. One Hirsel Place runs keyed durable steps with runner@1, a three-slot PSP quota with reservation@1, and fanout, a dead-letter queue and a versioned status outbox with coordination@1, so there is no workflow cluster, Redis queue or webhook sidecar. It runs in your tab as a {{wasm_bytes}}-byte Wasm module with no imports, and an independent audit checks every cut for duplicate effects, slot accounting, monotone partner versions and lost obligations."

[visual]
kind    = "diagram"
name    = "workflow-engine"
caption = "The worker died after the PSP committed the charge. The provider holds a receipt under the original key, the step journal says Started with no result, and Runner parks the run in doubt with its PSP slot still active. Recovery looks the receipt up instead of charging again."

[[proof]]
value  = "{{wasm_bytes}} B"
label  = "compute.wasm"
source = "[hirsel-lang/systems@dfb2e883](https://github.com/hirsel-lang/systems/tree/dfb2e88387083e1339db084359c5d4e77c61b123)"

[[proof]]
value  = "0"
label  = "Wasm imports"
source = "[hirsel-lang/systems@dfb2e883](https://github.com/hirsel-lang/systems/tree/dfb2e88387083e1339db084359c5d4e77c61b123)"

[[proof]]
value  = "{{wasm_entries}}"
label  = "SDK entries"
source = "[hirsel-lang/systems@dfb2e883](https://github.com/hirsel-lang/systems/tree/dfb2e88387083e1339db084359c5d4e77c61b123)"

[[proof]]
value  = "8,558"
label  = "states model-checked, four oracles on every edge"
source = "[hirsel-lang/systems@dfb2e883](https://github.com/hirsel-lang/systems/tree/dfb2e88387083e1339db084359c5d4e77c61b123)"

[[links]]
label = "Crash the worker"
href  = "/gallery/workflow-engine/"
live  = true

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/systems/tree/dfb2e88387083e1339db084359c5d4e77c61b123"
+++
