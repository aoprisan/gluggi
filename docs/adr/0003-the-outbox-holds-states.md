# 0003: The outbox holds states, not messages

**Problem.** skeyti says honestly that the outcome of a publish can be `Unknown`. Sending again may publish twice, and
not sending may lose it. Queues also grow while the network is away.

**Rule.** Everything we publish is the whole, retained state of a topic, never a change. Then a second copy does no
harm, and a newer message makes an older one worthless. The outbox has one slot for each topic with the newest
message, whether it is due, and the publish on its way.

**One on its way for each topic.** With two, a cut could lose the newer and make us repeat the older. The next one waits
for the outcome of the last. If that is not `Acknowledged`, the topic is due again with the newest message, which
may not be the one that was lost.

**A new connection repeats everything**, because a server without persistence forgets what it retained when it
is restarted, and nothing in MQTT 3.1.1 tells. This costs two small messages for each zone.

**Checked.** `outbox_tests.blood` runs the real outbox over every interleaving with cuts before and after arrival and
a server that forgets: once settled the server has the newest state, and it never goes back to an older one.

**What it cannot do.** Events, such as "the vent was opened three times", would need a queue instead.
