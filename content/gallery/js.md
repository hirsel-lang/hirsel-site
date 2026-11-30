+++
title   = "JavaScript & TypeScript VM"
group   = "live"
order   = 17
status  = "live"
kicker  = "live · runs in your browser · hirsel-lang/js"
summary = "A JavaScript and TypeScript bytecode VM written in 21,066 lines of Hirsel: lexer, parser, compiler and garbage-collected heap. `hirsel sdk ts --target wasm32` compiles it to a 7,496,096-byte Wasm module with no imports, and the playground runs it in a Web Worker. Write closures, generics or a JSON pipeline, or try an infinite loop, a memory bomb or unbounded recursion. Each run returns JSON or a typed LimitError for steps, bytes or depth, and the same run always charges the same steps."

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
caption = "The memory-bomb preset. The VM charges every allocation against the byte budget before making it."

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
