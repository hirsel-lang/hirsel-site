+++
title   = "Backend wire clients"
group   = "network"
order   = 30
status  = "library"
enter   = false
kicker  = "library · postgres · mcp · grpc · s3 · smtp · proto · ssh · certs · quic · h3 · redis"
summary = "Clients for the services a backend talks to, each a package whose dependency row names exactly what it reaches. SMTP needs `Net`, `Clock` and a `Secret` for credentials; the Protobuf runtime needs nothing."

[visual]
kind    = "code"
lang    = "hcfg"
code    = '''
dependencies: [
    ("std", Toolchain(package: "std", major: 1, authority: [])),
    ("smtp", Published(package: "hirsel.ai/smtp", major: 2, root: "<content root>",
        locator: Archive("smtp.hpkg"), authority: [Net, Clock, Secret])),
],
'''
caption = "SMTP dependency row from the hirsel-lang/smtp README (v0.5.2-pre hirsel.hcfg syntax; hirsel.hdata on main)."

[[proof]]
value  = "TLS + SCRAM"
label  = "PostgreSQL client with streaming rows"
source = "[postgres README](https://github.com/hirsel-lang/postgres#readme)"

[[proof]]
value  = "10 MiB"
label  = "MCP stdio read buffer ceiling"
source = "[mcp README](https://github.com/hirsel-lang/mcp#readme)"

[[proof]]
value  = "[]"
label  = "authority of the Protobuf runtime"
source = "[proto README](https://github.com/hirsel-lang/proto#readme)"

[[proof]]
value  = "RESP2 + RESP3"
label  = "Redis package on pkg.hirsel.ai"
source = "[hirsel.ai/redis@1](https://pkg.hirsel.ai/p/hirsel.ai/redis@1)"

[[links]]
label = "postgres"
href  = "https://github.com/hirsel-lang/postgres"

[[links]]
label = "mcp"
href  = "https://github.com/hirsel-lang/mcp"

[[links]]
label = "grpc"
href  = "https://github.com/hirsel-lang/grpc"

[[links]]
label = "s3"
href  = "https://github.com/hirsel-lang/s3"

[[links]]
label = "smtp"
href  = "https://github.com/hirsel-lang/smtp"

[[links]]
label = "proto"
href  = "https://github.com/hirsel-lang/proto"

[[links]]
label = "ssh"
href  = "https://github.com/hirsel-lang/ssh"

[[links]]
label = "certs"
href  = "https://github.com/hirsel-lang/certs"

[[links]]
label = "quic"
href  = "https://github.com/hirsel-lang/quic"

[[links]]
label = "h3"
href  = "https://github.com/hirsel-lang/h3"

[[links]]
label = "redis (pkg)"
href  = "https://pkg.hirsel.ai/p/hirsel.ai/redis@1"
+++
