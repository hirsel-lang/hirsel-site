+++
title   = "Brownout"
group   = "live"
order   = 10
status  = "live"
kicker  = "live · brownout.hirsel.ai"
summary = "A multiplayer robot arena. Every bot's brain runs inside the arena process, on a step and byte budget it buys out of its 100-point build, and a brain that overruns has its actuators cut for 1.5 s while the match runs on."
post    = "brownout"

[visual]
kind    = "screenshot"
src     = "img/brownout/brownout-hero.webp"
alt     = "A 3D arena floor with about sixty small robots, sparks and electric arcs, a HUD across the top and six robot drop cards along the bottom."
caption = "The public arena with 60 AI bots. The HUD shows the server's physics rate and tick times, as captured."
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
value  = "0"
label  = "containers"
source = "live HUD, brownout.hirsel.ai, 2026-11-29"

[[proof]]
value  = "0"
label  = "Wasm modules"
source = "live HUD, brownout.hirsel.ai, 2026-11-29"

[[links]]
label = "Play it live"
href  = "https://brownout.hirsel.ai/"
live  = true
+++
