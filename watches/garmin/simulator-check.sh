#!/usr/bin/env bash
# Requires the official SDK, a clean test profile, and a display. The Solo
# test below creates one artificial, GPS-free activity in the simulator.
set -euo pipefail
log=$(mktemp)
# Use the actual Linux process so a crash after a result table fails CI.
simulator > "$log" 2>&1 &
simulator=$!
finish() {
  kill "$simulator" 2>/dev/null || true
  tail -n 40 "$log"
}
trap finish EXIT
# Give the GUI time to initialize on a fresh Linux runner.
sleep 8
kill -0 "$simulator"
python3 verify.py test
kill -0 "$simulator"
python3 standalone/verify.py test
kill -0 "$simulator"
python3 standalone/simulator/run.py --device fr265
kill -0 "$simulator"
