# 0001: A repository of its own

**Problem.** The application needs skeyti, kvisl and leikari. None of the three needs another.

**Not in one of them.** As a member of skeyti's workspace, Blood 0.0.22 checks the capabilities of external
packages against skeyti's own ceiling: `cannot grant 'leikari' capabilities .Random, .Scheduler: package
'skeyti' own caps ceiling does not include` them. The MQTT library would have to be allowed more for the sake of
a sample. A package in a folder below, with a workspace of its own, cannot name the folder above
(`member ../.. is not inside the checkout`).

**So** a package of its own, with the three as Git dependencies pinned to commits. It also shows what a user
of these packages gets: skeyti could not be used from outside at first, because its own `caps` were too narrow.

**The price.** A change to a library shows here only when the pin moves.
