"""Headless and interactive re-export for all foundry scenes."""
import sys,os,struct,json,gzip,importlib
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'hi-nu')]
from forge import bpy,start,objects,cavities
import kit

def export(name,generated=None):
    target=Path(os.environ.get('FOUNDRY_OUT',here/'out')).resolve()
    target.mkdir(parents=True,exist_ok=True)
    glb=target/(name+'.glb')
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(
        filepath=str(glb),export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',
        export_yup=True,export_force_sampling=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,
        export_extras=False,export_cameras=False,export_lights=False)
    data=glb.read_bytes()
    doc=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
    nodes={n['name'] for n in doc['nodes']}
    if generated is not None:assert nodes==set(generated),nodes.symmetric_difference(generated)
    counts=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
    compressed=target/(name+'.glb.gz')
    with compressed.open('wb') as f:
        with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0,compresslevel=9) as zipfile:
            zipfile.write(data)
    print('FOUNDRY',name,len(nodes),'nodes',len(doc['meshes']),'meshes',len(doc.get('animations',[])),'clips',
        counts,'triangles',compressed.stat().st_size,'bytes')

def build(name):
    start()
    creator=importlib.import_module(name.split('_')[0])
    creator.assemble(name)
    bpy.context.view_layer.update()
    rays=int(os.environ.get('FOUNDRY_RAYS',getattr(creator,'rays',12)))
    if rays>0:cavities(rays)
    if hasattr(creator,'animate'):creator.animate(name)
    bpy.context.scene.frame_set(0)
    bpy.context.preferences.filepaths.save_version=0
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_extras=False
            space.region_3d.view_location=getattr(creator,'center',(0,.88,4))
            space.region_3d.view_distance=getattr(creator,'distance',14)
            space.clip_end=4000
    native=Path(os.environ.get('FOUNDRY_SCENES',here/'scenes')).resolve()
    native.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(native/(name+'.blend')),compress=True)
    export(name,objects)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    if args[0]=='export':
        export(Path(bpy.data.filepath).stem)
    else:build(args[0])
