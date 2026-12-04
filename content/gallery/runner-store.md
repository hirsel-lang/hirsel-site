+++
title   = "Runner and Store"
group   = "platform"
order   = 10
status  = "library"
kicker  = "store@1 · runner@1 · platform"
summary = "Durable state alongside HTTP/1.1, WebSockets, live diff subscriptions, typed Rooms and scheduled jobs, in one binary. The Store is a copy-on-write B+tree with a checksummed journal, snapshot reads and tiered pages, archived to S3-compatible storage."
post    = "runner-and-store"

[visual]
kind    = "diagram"
name    = "runner-store"
caption = "One binary holds the Runner routes and the Store. Clients connect over HTTP and WebSockets; S3-compatible storage holds the archive."

[[links]]
label = "Store in the cookbook"
href  = "/docs/cookbook/#sec-4-store-typed-table-secondary-index-and-transactions"

[[links]]
label = "HTTP spec"
href  = "/docs/spec/http/"

[[links]]
label = "Launch spec"
href  = "/docs/spec/launch/"
+++
