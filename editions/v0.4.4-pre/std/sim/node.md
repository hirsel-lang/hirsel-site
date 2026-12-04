# Simulated nodes

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[Simulated UDP](https://hirsel.ai/docs/v0.4.4-pre/std/sim/udp.md). [Simulation network](https://hirsel.ai/docs/v0.4.4-pre/std/sim/net.md).

A `Node` records the provider links one simulated node uses and the tasks
it runs, so that a test can crash the node while its peers keep running.

```hirsel
pub opaque type Node
pub fn node() -> Node
pub fn sends_udp(mut machine: Node, n: Net, own: Ip, peer: Ip)
pub fn connects_tcp(mut machine: Node, n: Net, own: Ip, peer: Ip)
pub fn runs(mut machine: Node, take task: Task[()])
pub fn crash(take machine: Node) -> Result[(), NetError] waits
```

`sends_udp` records a `sim.udp` link
between the node's `own` IP and `peer`, and `connects_tcp` a `sim.net`
link. `runs` hands the node a task.

`crash` first cuts every recorded link in both directions, in the order the
links were added: a UDP link with
`sim.udp.link(.., Cut)` and a TCP link with `sim.net.cut(.., Break)`. A
request still in flight on the node is therefore never applied, and nothing
its tasks do while stopping reaches a peer. It then cancels every task and
joins them all, which drops the node's volatile state. Peer nodes and the
services keep running. `crash` returns the first error a provider gave for a
cut; the tasks are stopped either way.
A simulator outside std, such as the bucket of `hirsel.ai/s3`, cuts its own links before `crash`.
