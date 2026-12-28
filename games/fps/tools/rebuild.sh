#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export AO="$(mktemp)"
trap 'rm -f "$AO"' EXIT
trap 'exit 1' HUP INT TERM
g++ -std=c++17 -O3 -ffast-math -fopenmp tools/bake.cpp -o "$AO"
node tools/forge.mjs "$@"
