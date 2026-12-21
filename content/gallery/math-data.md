+++
title   = "Math, data & indexes"
group   = "compute"
order   = 20
status  = "library"
kicker  = "library · hirsel.ai/math@1 · Store search & vector"
summary = "`hirsel.ai/math` covers vectors, matrices and quaternions; LU, Cholesky and QR; FFT plans; statistics and distributions. It binds `authority: []` and its audit reports `pure`. On top of Store's B+tree and projectors, standalone packages add transactional BM25 (`hirsel-lang/search`) and vector search (`hirsel-lang/vector`), alongside `std.omap` in the standard library."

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
caption = "Cross product from the hirsel.ai/math README, compiled with authority: []."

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
label = "hirsel-lang/search"
href  = "https://github.com/hirsel-lang/search"

[[links]]
label = "hirsel-lang/vector"
href  = "https://github.com/hirsel-lang/vector"

[[links]]
label = "std.omap"
href  = "/docs/std/omap/"
+++
