+++
title     = "Brownout: a robot's brain on a step budget"
lede      = "A multiplayer robot arena where every bot's code runs inside the server process on a step and byte budget, with no containers or Wasm."
published = 2026-11-29
kind      = "live demo"
tags      = ["runtime limits", "simulation"]
gallery   = "brownout"

[hero]
src     = "../gallery/img/brownout/brownout-hero.webp"
alt     = "A 3D arena floor with about sixty small robots, sparks and electric arcs, a HUD across the top and six robot drop cards along the bottom."
caption = "The public arena with 60 AI bots. The HUD read P50 299 µs, P99 476 µs and MAX 519 µs per tick at capture (one live snapshot, not a benchmark)."
source  = "brownout.hirsel.ai, captured 2026-11-29"

[[proof]]
value  = "60 Hz"
label  = "physics"
source = "[Brownout README](https://github.com/hirsel-lang/brownout#readme)"

[[proof]]
value  = "30 Hz"
label  = "ECU per bot"
source = "[Brownout README](https://github.com/hirsel-lang/brownout#readme)"

[[proof]]
value  = "1.5 s"
label  = "actuator cut after a fault"
source = "[Brownout README](https://github.com/hirsel-lang/brownout#readme)"

[[proof]]
value  = "0"
label  = "containers"
source = "live HUD, brownout.hirsel.ai, 2026-11-29"

[[next]]
label = "Brownout on GitHub"
href  = "https://github.com/hirsel-lang/brownout"
+++
## One process

Brownout runs its server, 60 Hz physics, and 30 Hz bot controllers inside a single Hirsel process, with no containers and no Wasm.[^box] Holding the center high-voltage pad scores for your team, at a steep price: the pad halves your bot's step budget on every tick.

[^box]: [hirsel-lang/brownout](https://github.com/hirsel-lang/brownout): the live HUD prints `0 containers · 0 Wasm · 1 Hirsel box`.

## Spend 100 points

Each chassis fits one core and up to 23 parts on a 7 × 5 × 2 grid out of a 100-point budget. Because your ECU chip comes from the same pool, heavier logic trades directly against armour and weapons:

| Chip tier | Cost | Steps per tick | Bytes per tick |
| --- | ---: | ---: | ---: |
| T0 | 0 | 500 | 4,096 |
| T1 | 8 | 2,000 | 16,384 |
| T2 | 18 | 8,000 | 65,536 |

![Six robot drop cards: Wedge 67 of 100, Flipper 72, Drum 84, Bar 70 and Axe 73, each on chip T1 with 2,000 steps, and Plow 100 of 100 on chip T0 with 500 steps.](img/brownout/drop-cards.webp "The six built-in bots on the live drop cards, arranged in a grid: points spent out of 100, chip tier, and steps per tick. | brownout.hirsel.ai, captured 2026-11-29") {wide}

Five of the six built-in bots pick T1. Plow drops to T0 so it can afford six wheels, steel armour, and an EMP that halves a rival's step allowance.[^roster]

[^roster]: Chip tiers from `bots/*/blueprint.json`; build totals from the live drop cards on 2026-11-29.

## Inside a brain tick

Each bot implements `boot()` for initial state and a pure `tick(pilot, sense, memory)` returning its next command and updated memory. The arena runs every brain inside a tight resource fence:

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

`bound bytes` caps memory allocation and `bound steps` caps CPU work for that call; `isolate` catches any fault as an ordinary `Error` value so a bad bot never takes down the server.[^spec] When a bot faults, it keeps its previous state and loses its actuators for 90 physics ticks (1.5 s). The same fence pattern applies to running untrusted plugins and AI-generated code. See [Why Hirsel fits AI-written and untrusted code](/blog/hirsel-for-agents/).

[^spec]: See the [Budgets](/docs/spec/budgets/), [Memory](/docs/spec/memory/), and [Capabilities](/docs/spec/capabilities/) chapters of the spec.

To prove the fence holds under hostility, the repository ships three gremlin bots: an infinite loop, an 8 GiB allocation, and a divide-by-zero.

```hirsel
pub fn tick(pilot: botapi.abi.Pilot, s: botapi.abi.Sense, m: Memory) -> (botapi.abi.Cmd, Memory) {
    let mut k: u64 = m.n
    while true { k = int.wrapping_add(k, 1) }
    (botapi.abi.idle(), Memory(n: k))
}
```

Those trip `OutOfTime`, `Capacity`, and a division fault inside `isolate`.[^gremlins] Player-submitted code also clears a static gate before compiling: at most 32 KiB of source, no call cycles or function values, and zero host capabilities.[^checker]

[^gremlins]: `bots/gremlin_loop`, `bots/gremlin_oom`, and `bots/gremlin_div`. Static checks would reject `gremlin_oom` for touching `list`; it is linked directly to prove the runtime fence holds on its own.
[^checker]: Checked locally with `./brownout check`, which prints the chassis plan, part costs, and any refusal.

## Proof you can run

`brownout drill containment` runs ten seconds of simulated time twice with four premades alongside the three gremlins, once with the hostile code active and once swapped for idle brains. It passes only if every premade stays bit-for-bit identical in position and velocity on every tick and all three gremlins hit their expected faults.[^drill]

[^drill]: `src/drill.hirsel`; `hirsel test --all` and `brownout drill` run the same six deterministic drills.

```sh
./brownout drill                  # all six drills
./brownout drill self_right       # the flipper arm rights an inverted chassis
./brownout bench --bots 60 --ticks 600
```

`brownout bench` prints tick times (median, p99, max in microseconds) if you want local numbers instead of the single HUD snapshot in Fig. 1.

## Play it

The arena is live at [brownout.hirsel.ai](https://brownout.hirsel.ai/), and the source is at [github.com/hirsel-lang/brownout](https://github.com/hirsel-lang/brownout). Spawn a built-in bot to drive it yourself, or flip on auto and watch it fight on radar.
