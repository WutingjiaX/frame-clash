"""Bake one linear radiance probe per location in Cycles.
The result is only used for reflections and ambient lighting, not as a backdrop.
"""
import array, gzip, math, sys, os
from pathlib import Path
import bpy
from mathutils import Vector
here=Path(__file__).resolve().parent
out=here/'out'
size=384

def card(origin,at,length,width,hue,radiance):
    bpy.ops.mesh.primitive_plane_add(size=2,location=at)
    lamp=bpy.context.object
    lamp.scale=(length/2,width/2,1)
    lamp.rotation_euler=(Vector(origin)-lamp.location).to_track_quat('Z','Y').to_euler()
    mat=bpy.data.materials.new('Softbox')
    mat.use_nodes=True
    tree=mat.node_tree
    emitter=tree.nodes.new('ShaderNodeEmission')
    emitter.inputs['Color'].default_value=(*hue,1)
    emitter.inputs['Strength'].default_value=radiance
    tree.links.new(emitter.outputs[0],tree.nodes['Material Output'].inputs['Surface'])
    lamp.data.materials.append(mat)

def capture(key):
    bpy.ops.wm.open_mainfile(filepath=str(here/'scenes'/(key+'.blend')),load_ui=False)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=int(os.environ.get('PROBE_SAMPLES',4))
    scene.cycles.use_denoising=False
    scene.cycles.use_adaptive_sampling=False
    scene.cycles.seed=32
    scene.cycles.max_bounces=2
    scene.cycles.diffuse_bounces=1
    scene.cycles.glossy_bounces=1
    scene.render.resolution_x=size
    scene.render.resolution_y=size//2
    scene.render.resolution_percentage=100
    scene.render.film_transparent=False
    scene.render.image_settings.file_format='OPEN_EXR'
    scene.render.image_settings.color_depth='16'
    scene.render.image_settings.color_mode='RGB'
    scene.render.filepath=str(out/(key+'.exr'))
    eye=(0,0,5.4 if key=='dock' else 32 if key=='orbital' else 21 if key=='defense' else 9.7)
    camera=bpy.data.cameras.new('Reflection')
    camera.type='PANO';camera.panorama_type='EQUIRECTANGULAR';camera.clip_end=4000
    cam=bpy.data.objects.new('Capture',camera)
    scene.collection.objects.link(cam)
    cam.location=eye;cam.rotation_euler=(math.pi/2,0,math.pi/2)
    scene.camera=cam
    if key=='dock':
        scene.world=bpy.data.worlds.new('Soundstage');scene.world.use_nodes=True
        scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.023,.039,.075,1)
        card(eye,(-8,-8,11),2,16,(.986,.86,.69),7.26)
        card(eye,(12,-1,9),1.75,14,(.72,.86,1),8.82)
        card(eye,(-1,-13,11),5.6,1.7,(.78,.89,1),5.16)
        card(eye,(1,10,5),15,1.6,(.19,.48,1),6.13)
        for i in range(4):card(eye,(-8.7+i*5.8,-2,13),3.6,.51,(.89,.966,1),7.743)
    elif key=='orbital':
        card(eye,(22,-361,-212),599,147,(.201,.427,1),1.71)
        card(eye,(-180,109,369),158,36,(1,.769,.491),3.9)
    else:
        scene.world.node_tree.nodes['Background'].inputs[0].default_value={
            'ember':(.73,.427,.36,1),'tidal':(.56,.712,.94,1)
        }.get(key,(.179,.248,.521,1))
        if key in ('relay','defense'):
            card(eye,(-121,-356,214),291,98,(.326,.608,1),2.76)
        else:card(eye,(46,64,278),388,306,(.77,.881,1),1.071)
        sun=bpy.data.objects['Sun']
        direction=sun.rotation_quaternion@Vector((0,0,1))
        card(eye,Vector(eye)+direction*653,83,69,sun.data.color,5.798)
    bpy.ops.render.render(write_still=True)
    # Pack the linear samples into the game's RGBM8 probe stream. Very hot
    # emitters are capped, keeping energy bounded at grazing incidence.
    probe=bpy.data.images.load(scene.render.filepath,check_existing=False)
    n=size*size//2
    src=array.array('f',[0.0])*(n*4)
    probe.pixels.foreach_get(src)
    packed=bytearray(len(src))
    for offset in range(0,len(src),4):
        rgb=src[offset:offset+3]
        m=max(1,min(255,math.ceil(max(rgb)*255/8)))
        for j,v in enumerate(rgb):packed[offset+j]=max(0,min(255,round(v*255*255/(8*m))))
        packed[offset+3]=m
    assert max(packed[3::4])>31 and max(packed[0::4])>128,key
    print('FOUNDRY probe',key,round(sum(packed[3::4])/n,2),flush=True)
    return packed

if __name__=='__main__':
    out.mkdir(exist_ok=True)
    target=here.parent.parent/'assets'/'foundry'/'light.rgbm.gz'
    probes=b''.join(capture(key) for key in ['dock','tidal','ember','relay','orbital','defense'])
    with target.open('wb') as f:
        with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0,compresslevel=9) as z:z.write(probes)
    print('FOUNDRY probes',target.stat().st_size,'bytes')
