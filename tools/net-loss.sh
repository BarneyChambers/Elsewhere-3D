#!/usr/bin/env bash
# Linux-only. This harness has no external endpoint. Never change host rules.
# Run from the project root with bash tools/net-loss.sh 3 --players 2 --seconds 12
set -euo pipefail
percent=${1:?set loss percentage from 0 through 30}
shift
[[ $percent =~ ^([0-9]|[12][0-9]|30)$ ]] || exit 2
outside=$(readlink /proc/self/ns/net)
probability=$(printf '0.%02d' "$percent")
exec unshare --user --map-root-user --net -- bash -ec '
  set -eu
  [[ "$(readlink /proc/self/ns/net)" != "$1" ]] || exit 2
  [[ "$(ip -o link show | cut -d: -f2 | tr -d " ")" == lo ]] || exit 2
  ip link set lo up
  iptables -A OUTPUT -o lo -p tcp -m conntrack --ctstate ESTABLISHED \
    -m statistic --mode random --probability "$2" -j DROP
  shift 2
  result=0
  node tools/net-sockets.mjs --tls "$@" || result=$?
  iptables -nvxL OUTPUT >&2
  exit "$result"
' net-test "$outside" "$probability" "$@"
