#!/bin/sh
# Runs the whole program against a Mosquitto of our own on 127.0.0.1, and nothing else.
# Needs mosquitto, mosquitto_pub and mosquitto_sub.
set -eu
cd "$(dirname "$0")/.."
port=${PORT:-18983}
work=$(mktemp -d)
broker="" app="" ear=""
stop() { for p in $app $ear $broker; do kill "$p" 2>/dev/null || :; done; rm -rf "$work"; }
trap stop EXIT
trap 'exit 1' INT TERM

fail() { echo "interop: FAILED: $*" >&2; cat "$work/log" "$work/seen" >&2; exit 1; }
# Waits up to ten seconds until $1 has the text $2 at least $3 times.
until_in() { n=0; until [ "$(grep -cF -- "$2" "$1" 2>/dev/null || :)" -ge "${3:-1}" ]; do n=$((n + 1)); [ $n -lt 200 ] || fail "no '$2' in $1"; sleep 0.05; done; }
say() { mosquitto_pub -h 127.0.0.1 -p "$port" "$@"; }
# What the server retains for topic $1.
kept() { mosquitto_sub -h 127.0.0.1 -p "$port" -t "$1" -C 1 -W 5; }
# Waits until the server retains $2 for topic $1.
until_kept() { n=0; until [ "$(kept "$1")" = "$2" ]; do n=$((n + 1)); [ $n -lt 100 ] || fail "no '$2' for $1"; sleep 0.05; done; }
start_broker() { mosquitto -c "$work/conf" >> "$work/broker" 2>&1 & broker=$!; n=0; until say -t ready -m 1 2>/dev/null; do n=$((n + 1)); [ $n -lt 100 ] || fail "no broker"; sleep 0.05; done; }
start_ear() { mosquitto_sub -h 127.0.0.1 -p "$port" -t 'greenhouse/#' -v >> "$work/seen" & ear=$!; }

printf 'listener %s 127.0.0.1\nallow_anonymous true\npersistence false\n' "$port" > "$work/conf"
: > "$work/log"; : > "$work/seen"
blood build gluggi.main -o "$work/gluggi" > /dev/null || fail "build"
start_broker
# Before the program starts, so that it has to come from what the server retains.
say -r -q 1 -t greenhouse/south/target -m 15
start_ear

WINDOW_MS=200 PATIENCE_MS=2000 TARGET=22 "$work/gluggi" "127.0.0.1:$port" north south 2> "$work/log" &
app=$!
until_in "$work/seen" 'greenhouse/south/state {"mode":"waiting","temperature":null,"target":15,"vent":"closed"}'
until_in "$work/seen" "greenhouse/controller online"

say -t greenhouse/north/temperature -m 25
say -t greenhouse/south/temperature -m 14
until_in "$work/seen" "greenhouse/north/vent open"
until_in "$work/seen" 'greenhouse/south/state {"mode":"watching","temperature":14,"target":15,"vent":"closed"}'
echo "interop: readings move the vent of their own zone"

say -t greenhouse/north/temperature -m rubbish
until_in "$work/log" "ignored a message for greenhouse/north/temperature"
! grep -q rubbish "$work/log" || fail "a payload in the log"
until_in "$work/seen" 'greenhouse/north/state {"mode":"blind"'
[ "$(kept greenhouse/north/vent)" = closed ] || fail "a blind zone has to close its vent"
echo "interop: a silent sensor closes the vent"

say -t greenhouse/south/temperature -m 30
until_in "$work/seen" "greenhouse/south/vent open"
say -q 1 -t greenhouse/south/reset -m now
until_in "$work/seen" 'greenhouse/south/state {"mode":"waiting","temperature":null,"target":15' 2
echo "interop: a reset forgets everything but the target that the server retains"

# This broker keeps nothing across a restart, so all of it has to come from the program.
kill "$ear"; wait "$ear" 2>/dev/null || :
kill -KILL "$broker"; wait "$broker" 2>/dev/null || :
until_in "$work/log" "disconnected"
start_broker
until_in "$work/log" "connected" 3
[ "$(kept greenhouse/controller)" = online ] || fail "no status after the broker's restart"
[ "$(kept greenhouse/north/vent)" = closed ] || fail "no vent after the broker's restart"
kept greenhouse/south/state | grep -q waiting || fail "no state after the broker's restart"
echo "interop: a server that lost everything is told again"

start_ear
# mosquitto_pub 2.0.18 sometimes sends everything and then waits for its own network thread for ever.
yes 26 | head -n 20000 | timeout 5 mosquitto_pub -h 127.0.0.1 -p "$port" -t greenhouse/north/temperature -l || [ $? = 124 ] || fail "the flood"
say -t greenhouse/north/temperature -m 26
until_in "$work/seen" 'greenhouse/north/state {"mode":"watching","temperature":26,'
until_kept greenhouse/north/vent open
echo "interop: 20000 readings at once"

kill -TERM "$app"
code=0; wait "$app" || code=$?
[ $code = 0 ] || fail "exit status $code"
[ "$(kept greenhouse/controller)" = offline ] || fail "no goodbye"
app=""

# By name this time.
"$work/gluggi" "localhost:$port" north 2>> "$work/log" &
app=$!
until_in "$work/seen" "greenhouse/controller online"
until_kept greenhouse/controller online
kill -KILL "$app"; wait "$app" 2>/dev/null || :
until_kept greenhouse/controller offline
app=""
echo "interop: offline after a clean stop, and after a kill; and a server found by name"
echo "interop: ok"
