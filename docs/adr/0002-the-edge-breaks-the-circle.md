# 0002: The edge breaks the circle

**Problem.** Messages go round: edge, inbound stream, actor, outbound stream, edge. Every channel is bounded
and every thread waits when the next channel is full. If all are full and all wait, that is for ever.

**Rule.** The edge never waits for the plant without emptying the wire first. `Plant.offer` does not wait: it
says no, the edge keeps that one message, and reads nothing more from the network until it has been taken.
Emptying the wire always succeeds, because the outbox holds one message for each topic and there is a fixed
number of topics. So the outbound side always moves, then the actors, then the inbound side.

**Pressure goes back to the server.** While the edge holds a message it does not call `Client.next`, TCP fills
up, and the server queues or drops by its own rules. Nothing is dropped here. Keep-alive also stands still for
that time, which is milliseconds.

**Stopping** goes the same way round. The edge closes `readings`; the stream sends its last averages and closes the
mailboxes; the actors empty them and end; `reports` and then `wire` are closed; the edge sees `End`. If the edge
leaves early instead, all channels are closed at once, and every thread that waits wakes up.
