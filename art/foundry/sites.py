"""Editable game maps. Keep linked meshes in the scene folder with these files."""
import sys, json, math
from pathlib import Path
from collections import defaultdict
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'hi-nu'))
from forge import bpy,Vector,Quaternion,Matrix,vec,basis,linear
scenes=here/'scenes'
dest=here.parent.parent/'assets'/'foundry'
names=['tidal','ember','relay','orbital','defense']
inv=basis.inverted()
def rgb(packed):
    return linear(format(packed,'06x'))

def lighting(plan,collection):
    scene=bpy.context.scene
    world=scene.world=bpy.data.worlds.new('Atmosphere')
    world.use_nodes=True
    world.color=rgb(plan['sky'])
    node=world.node_tree.nodes['Background']
    node.inputs['Color'].default_value=(*world.color,1)
    node.inputs['Strength'].default_value=.65
    for name,power,color,direction in [
            ('Sun',plan['power'],plan['sun'],plan['dir']),
            ('Rim',1.48 if not plan['ground'] else .84,0xa4ccff if plan['site']=='ember' else 0xa4d2ff,[.78,.49,-.68]),
            ('Fill',.19,0xc3e2ff,[-.18,.28,1])]:
        data=bpy.data.lights.new(name,'SUN')
        data.energy=power
        data.angle=.021
        data.color=rgb(color)
        ob=bpy.data.objects.new(name,data)
        collection.objects.link(ob)
        ob.location=vec(direction)*169
        ob.rotation_mode='QUATERNION'
        ob.rotation_quaternion=(-ob.location).to_track_quat('-Z','Y')
    for i,(pos,aim) in enumerate(([([98,125,-191],[0,6,0]),([11,12,-44],[0,8,5])] if plan['ground']
            else [([337,262,541],[0,17,0]),([46,64,51],[-31,45,165])])):
        camera=bpy.data.cameras.new('Overview' if i==0 else 'Flight')
        camera.lens=31 if i==0 else 28
        camera.clip_end=3000
        ob=bpy.data.objects.new(camera.name,camera)
        collection.objects.link(ob)
        ob.location=vec(pos)
        ob.rotation_mode='QUATERNION'
        ob.rotation_quaternion=(vec(aim)-ob.location).to_track_quat('-Z','Y')
        if i==0:scene.camera=ob

def make(plan):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene.name=plan['title']
    scene['site']=plan['site']
    scene.render.engine='BLENDER_EEVEE_NEXT'
    scene.render.resolution_x=1920
    scene.render.resolution_y=1080
    shelves={}
    def shelf(title):
        if title not in shelves:
            col=bpy.data.collections.new(title)
            scene.collection.children.link(col)
            shelves[title]=col
        return shelves[title]
    lighting(plan,shelf('00   ·   Cameras & light'))
    meshes={}
    for kit in sorted({item['kit'] for item in plan['nodes'] if item['kit']}):
        requested=sorted({item['key'] for item in plan['nodes'] if item['kit']==kit})
        with bpy.data.libraries.load(str(scenes/(kit+'.blend')),link=True) as (lib,selected):
            selected.meshes=[name+' • parts' for name in requested]
        for key,me in zip(requested,selected.meshes):
            if not me:raise KeyError((kit,key))
            meshes[(kit,key)]=me
    objects={}
    for spec in plan['nodes']:
        kit,key=spec['kit'],spec['key']
        guide=spec.get('guide',False)
        cover='cover' in spec
        category=('06   ·   Simulation guides' if guide else '05   ·   Collision layout' if cover else
           '01   ·   Pivots' if not kit else '02   ·   Bedrock' if spec.get('material') in ('stone','rock') else
           '03   ·   Construction' if kit in ('port','terrain') else '04   ·   Machinery')
        title=('Cover %02d   ·   '%spec['cover'] if cover else '')+key
        ob=bpy.data.objects.new(title,meshes[kit,key] if kit else None)
        objects[spec['id']]=ob
        shelf(category).objects.link(ob)
        if spec.get('parent',-1)>=0:ob.parent=objects[spec['parent']]
        if not kit:
            ob.empty_display_type='CIRCLE'
            ob.empty_display_size=18
        ob.location=vec(spec['p'])
        q=spec['q']
        ob.rotation_mode='QUATERNION'
        ob.rotation_quaternion=Quaternion((q[3],q[0],-q[2],q[1]))
        ob.scale=(spec['scale'][0],spec['scale'][2],spec['scale'][1])
        if guide:
            ob['guide']=True
            ob.hide_select=True
        elif cover:
            # Mirror the renderer's collision fit. The server owns the extents.
            ob['cover']=spec['cover']
            bound=[p.co for p in ob.data.vertices]
            lo=Vector(min(p[d] for p in bound) for d in range(3))
            hi=Vector(max(p[d] for p in bound) for d in range(3))
            w,h,d=spec['box']
            ob.scale=tuple(l/(hi[k]-lo[k]) for k,l in enumerate((w,d,h)))
            ob.location-=Vector(((hi.x+lo.x)*.5,(hi.y+lo.y)*.5,lo.z))*ob.scale
            ob.lock_location=ob.lock_rotation=ob.lock_scale=(True,True,True)
            ob.lock_rotation_w=True
        elif kit:ob['surface']=spec.get('material','alloy')
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version=0
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_extras=False
            space.clip_end=4800
            space.clip_start=.1
            space.region_3d.view_location=(0,0,8)
            space.region_3d.view_distance=304 if plan['ground'] else 880
            space.region_3d.view_rotation=scene.camera.rotation_quaternion
    out=scenes/(plan['site']+'.blend')
    bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)

def compact(values):
    return [round(x,6) or 0 for x in values]

def game_transform(matrix):
    p,q,s=(inv@matrix@basis).decompose()
    return compact([*p,q.x,q.y,q.z,q.w,*s])

def export(site):
    # Always read the saved file from disk, including all linked dependencies.
    bpy.ops.wm.open_mainfile(filepath=str(scenes/(site+'.blend')),load_ui=False)
    ctx=bpy.context
    ctx.view_layer.update()
    assert ctx.scene['site']==site
    for lib in bpy.data.libraries:
        if lib.is_missing or not lib.filepath.startswith('//'):
            raise ValueError('Non-portable library: '+lib.filepath)
    groups={};sets=defaultdict(list);cover={};lights={}
    for ob in sorted(ctx.scene.objects,key=lambda o:o.name):
        if ob.get('guide'):continue
        if ob.type=='LIGHT':
            direction=inv.to_3x3()@(ob.matrix_world.to_quaternion()@Vector((0,0,1)))
            lights[ob.name]=compact([*direction,*ob.data.color,ob.data.energy])
            continue
        if ob.type=='EMPTY' and ob.name in ('Transit','Shipyard'):
            groups[ob.name]=game_transform(ob.matrix_world)
            continue
        if ob.type!='MESH':continue
        if ob.data.is_missing or not ob.data.library:raise ValueError('Use a linked library mesh for '+ob.name)
        kit=Path(ob.data.library.filepath).stem
        key=ob.data.name.split(' • parts')[0]
        if 'cover' in ob:
            cover[ob['cover']]=[kit,key]
            continue
        anchor=ob.parent
        while anchor and anchor.name not in ('Transit','Shipyard'):anchor=anchor.parent
        parent=anchor.name if anchor else ''
        transform=anchor.matrix_world.inverted()@ob.matrix_world if anchor else ob.matrix_world
        sets[(kit,key,parent,ob.get('surface','alloy'))].append(game_transform(transform))
    out={'pivots':groups,'lights':lights,'batches':[[*k,v] for k,v in sorted(sets.items())],
         'cover':[cover[i] for i in range(len(cover))]}
    print('FOUNDRY',site,len(ctx.scene.objects),'links',len(sets),'batches',len(cover),'colliders',flush=True)
    return out

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    if 'new' in args:
        for plan in json.loads((here/'out'/'site-plan.json').read_text()):
            if len(args)==1 or plan['site'] in args:make(plan)
    data={name:export(name) for name in names}
    (dest/'sites.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
