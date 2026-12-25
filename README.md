# gluggi

A sample application for Blood: actors hold the state, streams feed them and carry off what they say, and
both ends of it are MQTT.

It opens and closes the vents of a greenhouse, and is made of three packages:

| | |
|---|---|
| [leikari](https://github.com/aoprisan/leikari) | one supervised actor for each zone, which owns that zone's state |
| [kvisl](https://github.com/aoprisan/kvisl) | the inbound stream (averages) and the outbound stream (changes only) |
| [skeyti](https://github.com/aoprisan/skeyti) | the MQTT connection |

**Experimental.** Blood is early pre-alpha, and so are these packages. Do not use it to control real equipment.

The name: Icelandic for "window".

**New to Blood?** [`learn/`](learn) is a short course with animations and exercises, made for
<https://aoprisan.github.io/gluggi/>.

## How it fits together

![A message comes from the MQTT server to the edge, goes through the inbound stream to its zone's actor, and what the actor says goes through the outbound stream and the outbox back to the server.](docs/architecture.svg)

A row of cells is a bounded channel with room for 64. The dashed arrow is a direct call, not a message. In short:

```text
             temperature                                              state, vent
MQTT --> edge ----------> [average per zone and window] --> actor --> [only changes] --> outbox --> MQTT
           \____________________ target, reset _____________/
```

- **The edge** (`edge.blood`) is one thread with the MQTT client. It turns messages into values and refuses what makes no sense.
- **The inbound stream** (`plant.blood`) takes the readings of all zones through one channel, averages them for
  each zone and window with `tumbling_fold_by_live`, and `send_by` puts each average into its zone's mailbox.
- **An actor** (`zone.blood`) is a state and one pure function, `Zone.handle(message, now, patience)`. A zone is `Waiting`,
  `Known` with a temperature and a vent, or `Blind`. Only `Known` has a vent, so a zone that knows nothing cannot have it open.
- **The outbound stream** takes what the actors say after every message, drops what is the same as before with
  `changes_by`, and makes messages of the rest.
- **The outbox** (`outbox.blood`) keeps the newest message for each topic until the server has acknowledged it.

Every channel is bounded. When the plant is full, the edge stops reading from the network but goes on emptying
the outbound side, so the circle cannot lock ([ADR 0002](docs/adr/0002-the-edge-breaks-the-circle.md)).

## Topics

| | topic, under `greenhouse/` | payload |
|---|---|---|
| in | `ZONE/temperature` | degrees Celsius, such as `21.5` |
| in | `ZONE/target` | the same; publish it retained, and it survives restarts of the program |
| in | `ZONE/reset` | anything: the actor starts over |
| out | `ZONE/state` | `{"mode":"watching","temperature":24.5,"target":22,"vent":"open"}`; `mode` can also be `waiting` or `blind` |
| out | `ZONE/vent` | `open` or `closed` |
| out | `controller` | `online` or `offline`, the second one also when the program dies |

Everything that goes out is retained and at QoS 1.

The vent opens when the average is half a degree above the target, and closes half a degree below it. A zone
without an average for `PATIENCE_MS` is blind and closes its vent.

## Try it

```sh
just setup                        # install Blood 0.0.22
blood pkg fetch
blood build gluggi.main -o gluggi
mosquitto -p 1883 &
mosquitto_sub -t 'greenhouse/#' -v &
WINDOW_MS=1000 PATIENCE_MS=10000 ./gluggi 127.0.0.1:1883 north south &

mosquitto_pub -t greenhouse/north/temperature -m 25       # north opens
mosquitto_pub -t greenhouse/north/target -m 28 -r -q 1    # and closes again
mosquitto_pub -t greenhouse/north/reset -m ''
```

Settings come from the environment: `TARGET` (22), `WINDOW_MS` (5000), `PATIENCE_MS` (30000), `MQTT_USER` and `MQTT_PASSWORD`.
The server can be an address or a name, such as `broker.example:1883`. A name is looked up again before every attempt to connect.

SIGINT or SIGTERM lets the streams and actors finish, waits up to five seconds for the server to have the last states, and says goodbye.

## Limits

- **No TLS.** Everything travels in the clear, the password included. skeyti has TLS as an experiment, and this program does not use it. Whoever may publish to the server can move the vents.
- **The program holds no state on disk.** After a restart it knows the retained targets and nothing else, until readings come.
- **Only the newest state of a topic is sure to arrive.** While the network is slow or away, older ones are skipped.
- **When it stops, the vents stay as they are.** Whatever moves them should watch `greenhouse/controller`.
- **No zone's actor ever crashes here.** Bad input stops at the edge, so supervision only shows in `reset`, which gives
  an actor fresh state. leikari's `examples/device.blood` has crashes.
- Everything at the edge stands still while the system looks up a name. With a name server that does not answer, that can be seconds, also when stopping.
- A state can wait 20 ms at the edge before it is sent.
- One thread for each zone, and so at most 50 zones.

## Development

```sh
just ci        # check and test
just interop   # the whole program against a local Mosquitto, which is also restarted
just learn     # check the lessons and write the learning site to learn/_site
```

The tests cover the messages, the zone's rules, the outbox over every interleaving of a small bounded world with cuts and
a server that forgets, and the whole plant on real threads without a network.
