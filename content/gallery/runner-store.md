+++
title   = "Runner and Store"
group   = "platform"
order   = 10
status  = "library"
kicker  = "store@1 · runner@1 · platform@1"
summary = "Durable state alongside HTTP/1.1, WebSockets, live diff subscriptions, typed Rooms and scheduled jobs, in one binary. Store is a pure-Hirsel copy-on-write B+tree with a checksummed journal, MVCC snapshots, tiered pages, projectors and direct S3-compatible Bucket Places."
post    = "runner-and-store"

[visual]
kind    = "diagram"
name    = "runner-store"
caption = "One binary holds the Runner routes and the Store. Clients connect over HTTP and WebSockets; local disks or S3-compatible object storage hold the durable history."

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
