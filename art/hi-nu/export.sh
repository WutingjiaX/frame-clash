#!/usr/bin/env bash
# Usage: export.sh [--generate|--helmet]  (Blender 4.5 LTS)
set -eu -o pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
out=${HINU_OUT:-"$here/out"}
bin=${BLENDER:-blender}
installed="$HOME/.local/opt/blender-4.5.18-linux-x64/blender-headless"
if [[ -z ${BLENDER:-} && -x "$installed" ]]; then bin="$installed"; fi
mkdir -p "$out"
export HINU_OUT="$out"
args=(-b --factory-startup -t "${HINU_THREADS:-5}" --python-exit-code 9)
case "${1:-}" in
  --helmet) "$bin" "${args[@]}" "$here/Hi-Nu.blend" --python "$here/helmet.py" ;;
  --generate) "$bin" "${args[@]}" --python "$here/build.py" ;;
  '') "$bin" "${args[@]}" "$here/Hi-Nu.blend" --python "$here/export_glb.py" ;;
  *) echo 'usage: export.sh [--generate|--helmet]' >&2; exit 2 ;;
esac
gzip -9nc "$out/Hi-Nu.glb" > "$out/hi-nu.glb.gz"
gzip -dc "$out/hi-nu.glb.gz" | cmp - "$out/Hi-Nu.glb"
echo "GLB → $out/Hi-Nu.glb"
echo "gzip → $out/hi-nu.glb.gz"
if [[ -d "$root/assets" ]]; then
  echo "核对后可用 cp \"$out/hi-nu.glb.gz\" \"$root/assets/\" 更新游戏资源"
fi
