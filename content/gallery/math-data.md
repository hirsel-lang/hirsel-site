+++
title   = "Math, data & indexes"
group   = "compute"
order   = 20
status  = "library"
kicker  = "library · hirsel.ai/math@1.0.0 · in-tree indexes"
summary = "`hirsel.ai/math` covers vectors, matrices and quaternions; LU, Cholesky and QR; FFT plans; statistics and distributions. It binds `authority: []` and its audit reports `pure`. In the Hirsel tree, `search` (transactional BM25), `vector`, `spatial` and `omap` back the Store's indexes."

[visual]
kind    = "code"
lang    = "hirsel"
code    = '''
fn z_axis() -> math.Vec3 {
    let x = math.vec3.new(1.0, 0.0, 0.0)
    let y = math.vec3.new(0.0, 1.0, 0.0)
    math.vec3.cross(x, y)
}
'''
caption = "The README's example, wrapped in a function."

[[proof]]
value  = "[]"
label  = "authority in the binding row"
source = "[math README](https://github.com/hirsel-lang/math#readme)"

[[proof]]
value  = "pure"
label  = "packed audit"
source = "[math README](https://github.com/hirsel-lang/math#readme)"

[[proof]]
value  = "0 bytes"
label  = "allocation bound per transform, once a plan owns its scratch"
source = "[math README](https://github.com/hirsel-lang/math#readme)"

[[links]]
label = "Package page"
href  = "https://pkg.hirsel.ai/p/hirsel.ai/math@1"

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/math"

[[links]]
label = "search, vector, spatial, omap"
href  = "https://github.com/hirsel-lang/hirsel/tree/main/core/programs"
+++
