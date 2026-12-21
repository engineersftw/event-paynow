#!/usr/bin/env bash
# Waits until the public health endpoint reports the deployed build in X-POS-Build.
# Usage: verify-build.sh <origin> <path> <expected-sha>
set -u
origin=$1 path=$2 expected=$3
tries=${VERIFY_TRIES:-48} interval=${VERIFY_INTERVAL:-10} curl=${VERIFY_CURL:-curl}
live=none
for ((attempt = 1; attempt <= tries; attempt++)); do
  live=$("$curl" --silent --dump-header - --output /dev/null --connect-timeout 5 --max-time 10 "$origin$path" |
    tr -d '\r' | awk -F': ' 'tolower($1) == "x-pos-build" { print $2 }') || live=
  live=${live:-none}
  if [[ "$live" == "$expected" ]]; then
    echo "Live POS build matches $expected for $path."
    exit 0
  fi
  if ((attempt != tries)); then sleep "$interval"; fi
done
echo "Worker publication succeeded, but the live POS build for $path is $live; deployed $expected." >&2
exit 1
