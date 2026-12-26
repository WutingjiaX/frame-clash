#!/usr/bin/env bash
# Read existing .blend files. Generation is a separate, explicit operation.
set -euo pipefail
cd "$(dirname "$0")"
installed="$HOME/.local/opt/blender-4.5.18-linux-x64/blender-headless"
if [[ -z "${BLENDER:-}" && -x "$installed" ]]; then BLENDER="$installed"; fi
export BLENDER="${BLENDER:-blender}"
mkdir -p out ../../assets/foundry
bake(){
  local job="$1"
  "$BLENDER" -b --factory-startup -t "${BAKE_THREADS:-8}" --python-exit-code 9 --python "$job.py" >"out/$job.log" 2>&1 || {
    tail -35 "out/$job.log" >&2
    return 1
  }
  grep '^FOUNDRY ' "out/$job.log"
}
case "${1:-all}" in
  all)
    bash forge.sh
    bash sites.sh
    bake coating
    bake lighting
    bash ../hi-nu/export.sh >out/hi-nu.log 2>&1 || { tail -28 out/hi-nu.log; exit 1; }
    cp "${HINU_OUT:-../hi-nu/out}/hi-nu.glb.gz" ../../assets/
    ;;
  sites) bash sites.sh; bake lighting ;;
  lighting|coating) bake "$1" ;;
  *) bash forge.sh "$@" ;;
esac
