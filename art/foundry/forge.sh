#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export BLENDER="${BLENDER:-blender}"
export FOUNDRY_EXPORT=1
if [[ "${1:-}" == --generate ]]; then export FOUNDRY_EXPORT=0; shift; fi
mkdir -p scenes out ../../assets/foundry
build_kit(){
  local kit="$1"
  case "$kit" in
    arsenal|nu_reserve|dragon|viewfinder|raid_psycho|raid_destroy|pilot_30th|freedom|impulse)
      if [[ "${FOUNDRY_EXPORT:-0}" == 0 ]]; then
        echo "FOUNDRY $kit uses its editable Blender master. Exporting without regeneration."
        FOUNDRY_EXPORT=1
      fi ;;
  esac
  local -a input=(--factory-startup) command=("$kit")
  if [[ "${FOUNDRY_EXPORT:-0}" == 1 ]]; then
    input=("scenes/$kit.blend")
    command=(export)
  fi
  "$BLENDER" -b "${input[@]}" -t "${BLENDER_THREADS:-4}" --python-exit-code 9 --python build.py -- "${command[@]}" >"out/$kit.log" 2>&1 || {
    tail -35 "out/$kit.log" >&2
    return 1
  }
  grep '^FOUNDRY ' "out/$kit.log"
  if [[ "$kit" == pilot_30th || "$kit" == freedom || "$kit" == dragon ]]; then
    node pack-rigid.mjs "out/$kit.glb" "../../assets/foundry/$kit.glb.gz"
  else
    cp "out/$kit.glb.gz" ../../assets/foundry/
  fi
}
export -f build_kit
if [[ "$#" -eq 0 ]]; then
  set -- dock port terrain fleet armada reentry odessa chronicle cockpit siegeworks arsenal salvage modules clerk \
    pilot_ranger pilot_siege pilot_raptor pilot_comet pilot_30th freedom impulse zeta nu_reserve viewfinder dragon raid_psycho raid_destroy
fi
printf '%s\n' "$@" | xargs -P "${JOBS:-4}" -n1 bash -c 'build_kit "$1"' _
