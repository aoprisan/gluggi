export PATH := env_var('HOME') + "/.blood/bin:" + env_var('PATH')

default: ci

# Install the pinned compiler
setup:
    curl -fsSLo /tmp/blood-install.sh https://raw.githubusercontent.com/anomalyco/blood/v0.0.22/tools/install/install.sh
    sh /tmp/blood-install.sh --version 0.0.22

fetch:
    blood pkg fetch

# Only this package: see compiler finding 3 in CLAUDE.md
check:
    blood check gluggi

test *args:
    blood test {{args}}

ci: fetch check test

# Against a Mosquitto of its own on 127.0.0.1; needs mosquitto and its clients
interop:
    interop/run.sh
