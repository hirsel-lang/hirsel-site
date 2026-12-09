+++
title   = "Runner and Store"
group   = "platform"
order   = 10
status  = "library"
kicker  = "store@1 · runner@1 · platform@1"
summary = "One binary holds HTTP/1.1, WebSockets, live diff subscriptions, typed Rooms, and scheduled jobs. Store adds a pure-Hirsel copy-on-write B+tree with a checksummed journal, MVCC snapshots, tiered pages, projectors, and direct S3-compatible Bucket Places."
post    = "runner-and-store"

[visual]
kind    = "diagram"
name    = "runner-store"
caption = "Runner and Store live in one binary behind one fenced writer. Clients connect over HTTP or WebSockets, and durable history sits on local disk (Directory, log@1) or directly on S3 (Bucket, objects@1)."

[[links]]
label = "Place Store guide"
href  = "/docs/place-store/"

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
