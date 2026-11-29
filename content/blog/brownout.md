+++
title     = "Brownout: a robot's brain on a step budget"
lede      = "Build a robot whose brain has to fit on its chip. Every brain runs inside the arena process, metered in steps and bytes, and a brain that faults stalls its own bot and nothing else."
published = 2026-11-29
kind      = "live demo"
tags      = ["live demo", "runtime limits", "simulation"]
gallery   = "brownout"

[hero]
src     = "../gallery/img/brownout/brownout-hero.webp"
alt     = "A 3D arena floor with about sixty small robots, sparks and electric arcs, a HUD across the top and six robot drop cards along the bottom."
caption = "The public arena with 60 AI bots. The HUD read P50 299 µs, P99 476 µs and MAX 519 µs per tick as captured: one moment on the live server, not a benchmark."
source  = "brownout.hirsel.ai, captured 2026-11-29"

[[proof]]
value  = "60 Hz"
label  = "physics"
source = "Brownout README"

[[proof]]
value  = "30 Hz"
label  = "ECU per bot"
source = "Brownout README"

[[proof]]
value  = "1.5 s"
label  = "actuator cut after a fault"
source = "Brownout README"

[[proof]]
value  = "0"
label  = "containers"
source = "live HUD, brownout.hirsel.ai, 2026-11-29"
+++
## One box

Brownout is a multiplayer robot arena. The server, the simulation and the robots' brains are all Hirsel, and every brain runs inside the arena process.[^box] The live HUD says it in one line: `0 containers · 0 Wasm · 1 Hirsel box`. Physics runs at 60 Hz, and each bot's electronic control unit (ECU) runs its brain at 30 Hz.

[^box]: From the Brownout README: "The server, simulation and brains are 100% pure Hirsel. Each brain runs inside the arena process with zero containers and zero Wasm."

Holding the high-voltage pad in the middle earns points and halves your step budget. The place worth holding is the place where your brain gets the least time to think.

## Spend 100 points

A design fits one core and up to 23 other parts on a 7 × 5 × 2 grid. Structural cells connect face to face to the core, and wheels and devices bolt onto that structure. The chip comes out of the same 100 points, and the chip sets what one ECU tick may spend:

| Chip tier | Points | Steps per tick | Bytes per tick |
| --- | ---: | ---: | ---: |
| T0 | 0 | 500 | 4,096 |
| T1 | 8 | 2,000 | 16,384 |
| T2 | 18 | 8,000 | 65,536 |

A bigger chip buys more steps and more memory for every tick, and costs the armour or weapon those points would have bought.

![Six robot drop cards: Wedge 67 of 100, Flipper 72, Drum 84, Bar 70 and Axe 73, each on chip T1 with 2,000 steps, and Plow 100 of 100 on chip T0 with 500 steps.](img/brownout/drop-cards.webp "The six premades on the live drop cards, set in a grid here: points spent out of 100, chip tier and steps per tick. | brownout.hirsel.ai, captured 2026-11-29") {wide}

Six premades ship with the arena. Five carry a T1 chip. Plow carries T0 and spends its points on six wheels, steel armour and an EMP that cuts a rival's step budget.[^roster]

[^roster]: Chip tiers from each premade's `blueprint.json` in the Brownout source; point totals from the live drop cards on 2026-11-29. The README's premade table predates the current roster.

## Inside a brain tick

Each bot supplies two functions: `boot()`, which makes its starting memory, and a pure `tick(pilot, sense, memory)`, which returns a command and the next memory. The arena calls `tick` once per ECU slot, like this:

```hirsel
pub fn run(mut mem: Mem, p: botapi.abi.Pilot, s: botapi.abi.Sense, steps: u64, cap: u64) -> Outcome {
    match mem {
        Wedge(m) => {
            let r = bound bytes cap { bound steps steps { isolate(fn() -> (botapi.abi.Cmd, wedge.brain.Memory) { wedge.brain.tick(p, s, m) }) } }
            match settle(take r) { Ok((cmd, next)) => { mem = Wedge(next); Outcome(cmd: cmd, fault: OK, site: 0) }, Error(f) => faulted(f) }
        }, // the same arm for every other premade
    }
}
```

`bound bytes cap` caps what the call may allocate. `bound steps steps` caps how many steps it may take. `isolate` turns a failure inside the call into a value the arena can match on.[^spec] When the tick succeeds, the new memory replaces the old. When it faults, the bot's actuators are cut for 90 physics ticks (1.5 s), and the brain keeps the memory it had before the failed tick.

[^spec]: The rules behind these three constructs are in the [Budgets](/docs/spec/budgets/), [Memory](/docs/spec/memory/) and [Capabilities](/docs/spec/capabilities/) chapters of the spec.

Three hostile brains ship with the arena to prove that the fence holds. One divides by zero, one asks for 8 GiB, and one never returns:

```hirsel
pub fn tick(pilot: botapi.abi.Pilot, s: botapi.abi.Sense, m: Memory) -> (botapi.abi.Cmd, Memory) {
    let mut k: u64 = m.n
    while true { k = int.wrapping_add(k, 1) }
    (botapi.abi.idle(), Memory(n: k))
}
```

`bound steps` ends that tick with `OutOfTime`. `bound bytes` refuses the 8 GiB request with `Capacity`, and `isolate` catches the division failure.[^gremlins]

[^gremlins]: From the comments in the three gremlin brains, `bots/gremlin_loop`, `bots/gremlin_oom` and `bots/gremlin_div`. The memory gremlin would be turned away at the door by Brownout's static profile for touching `list`; it is linked in anyway to show that the runtime fence holds without that check.

A brain you write yourself also passes a source checker before it runs. The checker accepts up to 32 KiB of source, rejects call cycles and function values, and allows only modules without host capabilities.[^checker]

[^checker]: The Brownout README, "Inside a brain tick". `./brownout check` runs the same checker locally and prints the chassis plan, part costs and any ECU refusal.

## Proof you can run

`brownout drill` runs six deterministic drills. The one that matters here is `containment`. It places three hostile ECUs (a loop, a division by zero and an oversized allocation) among four premades for ten seconds of simulated time. It runs that scene twice: once with the gremlins live, and once with idle brains in the same chassis. The drill passes only if the four premades stay bit-for-bit identical in position and velocity across the two arenas on every tick, and each gremlin faults with its own kind of fault.[^drill] In the drill's own words, a neighbour cannot tell a gremlin from a brick.

[^drill]: `containment` in Brownout's `src/drill.hirsel`. `hirsel test` and `brownout drill` run the same drills.

```sh
./brownout drill                  # all six drills
./brownout drill self_right       # the flipper arm rights an inverted chassis
./brownout bench --bots 60 --ticks 600
```

`brownout bench` reports the median, p99 and worst tick time in microseconds. The numbers on the HUD in Fig. 1 come from the live server at one moment. Run the bench on your own machine to get numbers you can compare.

## Play it

The arena is live at [brownout.hirsel.ai](https://brownout.hirsel.ai/). Spawn a premade to take its pilot link, or switch to auto and watch the same brain fight with its radar.
