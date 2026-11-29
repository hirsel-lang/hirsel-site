+++
title   = "Backend wire clients"
group   = "network"
order   = 30
status  = "library"
enter   = false
kicker  = "library · nats · redis · dns · smtp · websocket · proto · postgres · mcp"
summary = "Clients for the services a backend talks to, each a package whose dependency row names exactly what it reaches. Redis needs `Net`, `Clock` and a `Secret` for its password; the Protobuf runtime needs nothing."

[visual]
kind    = "code"
lang    = "hcfg"
code    = '''
dependencies: [
    ("std", Toolchain(package: "std", major: 1, authority: [])),
    ("redis", Published(package: "hirsel.ai/redis", major: 1, root: "@REDIS_ROOT@",
        locator: Archive("redis.hpkg"), authority: [Net, Clock, Secret])),
],
'''
caption = "The Redis example's dependency rows, from redis/examples/consumer/hirsel.hcfg.in."

[[proof]]
value  = "RESP2 + RESP3"
label  = "Redis, bounded decoder"
source = "[redis README](https://github.com/hirsel-lang/redis#readme)"

[[proof]]
value  = "RFC 6455"
label  = "WebSocket client"
source = "[websocket README](https://github.com/hirsel-lang/websocket#readme)"

[[proof]]
value  = "2 MiB"
label  = "Postgres frame body limit"
source = "[postgres README](https://github.com/hirsel-lang/hirsel/tree/main/core/programs/postgres)"

[[proof]]
value  = "[]"
label  = "authority of the Protobuf runtime"
source = "[proto README](https://github.com/hirsel-lang/proto#readme)"

[[links]]
label = "nats"
href  = "https://github.com/hirsel-lang/nats"

[[links]]
label = "redis"
href  = "https://github.com/hirsel-lang/redis"

[[links]]
label = "dns"
href  = "https://github.com/hirsel-lang/dns"

[[links]]
label = "smtp"
href  = "https://github.com/hirsel-lang/smtp"

[[links]]
label = "websocket"
href  = "https://github.com/hirsel-lang/websocket"

[[links]]
label = "proto"
href  = "https://github.com/hirsel-lang/proto"

[[links]]
label = "postgres"
href  = "https://github.com/hirsel-lang/hirsel/tree/main/core/programs/postgres"

[[links]]
label = "mcp"
href  = "https://github.com/hirsel-lang/hirsel/tree/main/core/programs/mcp"
+++
