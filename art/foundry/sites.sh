#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p scenes out ../../assets/foundry
if [[ "${1:-}" == new ]]; then node blockout.mjs; fi
"${BLENDER:-blender}" -b --factory-startup -t "${BLENDER_THREADS:-4}" --python-exit-code 9 --python sites.py -- "$@" >out/sites.log 2>&1 || {
  tail -36 out/sites.log >&2
  exit 1
}
grep '^FOUNDRY ' out/sites.log
