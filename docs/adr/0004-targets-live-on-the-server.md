# 0004: Targets live on the server

**Problem.** An actor that starts over, or a program that does, has lost its target.

**Rule.** Targets are published retained, so the server has them. The edge subscribes to them on every connection,
and once more for a zone that is reset: MQTT sends the retained message again to whoever subscribes (3.1.1, 3.8.4).
The actor is told to restart first, and leikari promises that what is sent afterwards meets the new state.

**Only targets.** A retained reading was measured nobody knows when, so it is refused. A retained reset would
come again with every connection, so it is refused as well.
