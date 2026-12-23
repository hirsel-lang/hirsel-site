+++
title   = "Durable workflow & job engine"
group   = "live"
order   = 16
status  = "live"
kicker  = "live · runs in your browser · hirsel-lang/systems"
summary = "Crash the worker after a charge. Recover the receipt, then retry one failed delivery. The {{wasm_bytes}}-byte Wasm module runs the real order decisions and reservation@1 quota logic in your browser. It simulates the worker journal, message delivery and payment service. An independent audit checks for duplicate charges, incorrect slot counts and lost work after every interruption."

[visual]
kind    = "diagram"
name    = "workflow-engine"
caption = "The worker died after the PSP committed the charge. The provider holds a receipt under the original key, the step journal says Started with no result, and Runner parks the run in doubt with its PSP slot still active. Recovery looks the receipt up instead of charging again."

[[proof]]
value  = "{{wasm_bytes}} B"
label  = "compute.wasm"
source = "[hirsel-lang/systems@abfd3f5f](https://github.com/hirsel-lang/systems/tree/abfd3f5f066bfbec55b8ba5af99d212f48391b84)"

[[proof]]
value  = "0"
label  = "Wasm imports"
source = "[hirsel-lang/systems@abfd3f5f](https://github.com/hirsel-lang/systems/tree/abfd3f5f066bfbec55b8ba5af99d212f48391b84)"

[[proof]]
value  = "{{wasm_entries}}"
label  = "SDK entries"
source = "[hirsel-lang/systems@abfd3f5f](https://github.com/hirsel-lang/systems/tree/abfd3f5f066bfbec55b8ba5af99d212f48391b84)"

[[proof]]
value  = "8,558"
label  = "states model-checked, four oracles on every edge"
source = "[hirsel-lang/systems@abfd3f5f](https://github.com/hirsel-lang/systems/tree/abfd3f5f066bfbec55b8ba5af99d212f48391b84)"

[[links]]
label = "Crash the worker"
href  = "/gallery/workflow-engine/#faultK"
live  = true

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/systems/tree/abfd3f5f066bfbec55b8ba5af99d212f48391b84"
+++
