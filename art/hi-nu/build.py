"""Blender 4.5 LTS in background mode. See README.md for exporting."""
import os,sys
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from forge import bpy,start,objects,cavities
from hardware import assemble
from clips import stand,animate
from export_glb import export

target=Path(os.environ.get('HINU_OUT', here/'out')).resolve()
target.mkdir(parents=True,exist_ok=True)
rays=int(os.environ.get('HINU_RAYS','28'))
start()
assemble()
stand()
bpy.context.view_layer.update()
if rays>0:cavities(rays)
animate()
scene=bpy.context.scene
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='MATERIAL'
        space.shading.show_cavity=True
        space.overlay.show_extras=False
        space.region_3d.view_location=(0,.88,4)
        space.region_3d.view_distance=13.5
bpy.ops.wm.save_as_mainfile(filepath=str(target/'Hi-Nu.blend'),compress=True)
export(target,objects,require_ao=rays>0)
