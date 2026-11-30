+++
title   = "JavaScript & TypeScript VM"
group   = "live"
order   = 17
status  = "live"
kicker  = "live · Code Mode VM · hirsel-lang/js"
summary = "Built for agent Code Mode: instead of burning a dozen sequential tool calls, a model runs one short JS or TypeScript script in a sandboxed VM and returns plain JSON. Written in 21,066 lines of pure Hirsel and compiled to a single 7,496,096-byte Wasm32 module with zero imports, every run executes deterministically under hard step, memory, and call-depth budgets."

[visual]
kind    = "code"
lang    = "ts"
code    = """
let s = "hirsel";
for (;;) {
  s = s + s;               // doubles every turn
  console.log(s.length);
}
// → LimitError · ChargedBytes, before memory is spent
"""
caption = "Memory-bomb preset: the VM bills every allocation against the byte budget before allocating."

[[proof]]
value  = "7,496,096 B"
label  = "compute.wasm"
source = "[hirsel-lang/js@d5fe58e5](https://github.com/hirsel-lang/js/tree/d5fe58e5041dd6a7db3fc0e11f8a8f3ef74dd88e)"

[[proof]]
value  = "0"
label  = "Wasm imports"
source = "[hirsel-lang/js@d5fe58e5](https://github.com/hirsel-lang/js/tree/d5fe58e5041dd6a7db3fc0e11f8a8f3ef74dd88e)"

[[proof]]
value  = "21,066"
label  = "lines of Hirsel in the VM"
source = "[hirsel-lang/js@d5fe58e5](https://github.com/hirsel-lang/js/tree/d5fe58e5041dd6a7db3fc0e11f8a8f3ef74dd88e)"

[[links]]
label = "Open the playground"
href  = "/gallery/js/"
live  = true

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/js/tree/d5fe58e5041dd6a7db3fc0e11f8a8f3ef74dd88e"
+++
