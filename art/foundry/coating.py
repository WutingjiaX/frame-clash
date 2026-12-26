"""Cycles authoring graph for the tiled ceramic clear coat and worn metal.

The display shader and the bake shader share a seamless four-dimensional
domain. A node group called Wear controls the three fields artists can edit.
"""
import sys, math, gzip, array
from pathlib import Path
import bpy

here=Path(__file__).resolve().parent
source=here/'scenes'/'coating.blend'
size=512

def wire(links,node,socket,value):
    s=node.inputs[socket]
    if isinstance(value,bpy.types.NodeSocket):links.new(value,s)
    else:s.default_value=value

def graph():
    import math
    tree=bpy.data.node_groups.new('Wear','ShaderNodeTree')
    tree.interface.new_socket(name='UV',in_out='INPUT',socket_type='NodeSocketVector')
    for name in ['Height','Roughness','Exposed metal']:
        tree.interface.new_socket(name=name,in_out='OUTPUT',socket_type='NodeSocketFloat')
    def new(kind,x,y,title=''):
        n=tree.nodes.new(kind)
        n.location=(x,y);n.label=title
        return n
    def inputs(n,**args):
        for k,v in args.items():wire(tree.links,n,k,v)
        return n.outputs[0]
    def calc(op,a,b=None,x=0,y=0,title='',clamp=False):
        n=new('ShaderNodeMath',x,y,title)
        n.operation=op;n.use_clamp=clamp
        wire(tree.links,n,0,a)
        if b is not None:wire(tree.links,n,1,b)
        return n.outputs[0]
    uv=new('NodeGroupInput',-1810,80)
    sep=new('ShaderNodeSeparateXYZ',-1610,80)
    wire(tree.links,sep,0,uv.outputs['UV'])
    u=calc('MULTIPLY',sep.outputs[0],math.tau,-1420,319,'U loop')
    v=calc('MULTIPLY',sep.outputs[1],math.tau,-1420,-179,'V loop')
    a,b,c,d=[calc(op,k,None,-1190,531-221*i) for i,(op,k) in enumerate(
        [('SINE',u),('COSINE',u),('SINE',v),('COSINE',v)])]
    xyz=inputs(new('ShaderNodeCombineXYZ',-933,316,'Tileable domain'),X=a,Y=b,Z=c)
    thin=inputs(new('ShaderNodeCombineXYZ',-705,-526,'Brush direction'),X=a,Y=b,Z=calc('MULTIPLY',c,13.78,-921,-502))
    tall=calc('MULTIPLY',d,13.78,-922,-733)
    def noise(scale,detail,y,title,brushed=False):
        n=new('ShaderNodeTexNoise',-420,y,title)
        n.noise_dimensions='4D'
        return inputs(n,Vector=thin if brushed else xyz,W=tall if brushed else d,Scale=scale,Detail=detail,Roughness=.562)
    soil=noise(1.35,4,881,'Uneven enamel')
    grain=noise(37.66,2,439,'Ceramic grain')
    pits=noise(8.964,3,-32,'Impact pits')
    tool=noise(3.12,1,-501,'Hairline scratches',True)
    def threshold(f,t,gain,y,label):
        edge=calc('SUBTRACT',f,t,-164,y,label)
        return calc('MULTIPLY',edge,gain,32,y,'',True)
    chips=threshold(pits,.677,13.18,-91,'Paint loss')
    lines=threshold(tool,.684,11.24,-543,'Scuffs')
    depth=calc('MAXIMUM',lines,chips,238,-316,'Wear mask')
    spread=calc('MULTIPLY',depth,.617,458,-231)
    fine=calc('MULTIPLY',grain,.468,-81,352)
    base=calc('ADD',fine,.511,249,273)
    height=calc('SUBTRACT',base,spread,721,213,'Height',True)
    a1=calc('MULTIPLY',soil,.833,94,847)
    a2=calc('MULTIPLY',grain,.273,274,603)
    rough=calc('ADD',a1,a2,486,812,'Varnish',True)
    out=new('NodeGroupOutput',1031,352)
    for i,socket in enumerate((height,rough,depth)):wire(tree.links,out,i,socket)
    return tree

def make():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_plane_add(size=2)
    plane=bpy.context.object
    plane.name='Coupon'
    mat=bpy.data.materials.new('Enamel • microstructure')
    plane.data.materials.append(mat);mat.use_nodes=True
    tree=mat.node_tree
    def node(kind,x,y,title):
        n=tree.nodes.new(kind);n.name=title;n.label=title;n.location=(x,y)
        return n
    tree.nodes.clear()
    tex=node('ShaderNodeTexCoord',-721,134,'Swatch')
    wear=node('ShaderNodeGroup',-502,216,'Wear')
    wear.node_tree=graph()
    wire(tree.links,wear,0,tex.outputs['UV'])
    out=node('ShaderNodeOutputMaterial',881,351,'Surface')
    bsdf=node('ShaderNodeBsdfPrincipled',484,439,'Coated alloy')
    col=node('ShaderNodeMixRGB',31,697,'Paint and exposed metal')
    wire(tree.links,col,0,wear.outputs[2])
    wire(tree.links,col,1,(.043,.086,.192,1))
    wire(tree.links,col,2,(.521,.609,.67,1))
    wire(tree.links,bsdf,'Base Color',col.outputs[0])
    wire(tree.links,bsdf,'Metallic',.49)
    wire(tree.links,bsdf,'Roughness',wear.outputs[1])
    bump=node('ShaderNodeBump',73,396,'Fine relief')
    wire(tree.links,bump,'Height',wear.outputs[0])
    wire(tree.links,bump,'Strength',.283)
    wire(tree.links,bump,'Distance',.015)
    wire(tree.links,bsdf,'Normal',bump.outputs[0])
    wire(tree.links,out,0,bsdf.outputs[0])
    comb=node('ShaderNodeCombineXYZ',-26,-48,'Packed fields')
    for i in range(3):wire(tree.links,comb,i,wear.outputs[i])
    emission=node('ShaderNodeEmission',259,-88,'Bake')
    wire(tree.links,emission,0,comb.outputs[0])
    target=node('ShaderNodeTexImage',-68,-373,'Output')
    target.image=bpy.data.images.new('Coating',width=size,height=size,alpha=False,float_buffer=True)
    target.image.colorspace_settings.name='Non-Color'
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=1
    scene.cycles.device='CPU'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)

def bake():
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
    ob=bpy.data.objects['Coupon']
    bpy.context.view_layer.objects.active=ob
    ob.select_set(True)
    tree=ob.active_material.node_tree
    wire(tree.links,tree.nodes['Surface'],0,tree.nodes['Bake'].outputs[0])
    n=tree.nodes['Output']
    tree.nodes.active=n
    image=n.image
    if tuple(image.size)!=(size,size):raise ValueError('Output should be 512 x 512')
    bpy.ops.object.bake(type='EMIT',margin=0,use_clear=True)
    src=array.array('f',[0])*(size*size*4)
    image.pixels.foreach_get(src)
    tex=bytearray(size*size*4)
    def value(x):return max(0,min(255,round(x)))
    for y in range(size):
        for x in range(size):
            i=(size*y+x)*4
            def at(x,y):return src[((y%size)*size+x%size)*4]
            tex[i]=value(127.5+(at(x+1,y)-at(x-1,y))*94)
            tex[i+1]=value(127.5+(at(x,y+1)-at(x,y-1))*94)
            tex[i+2]=value(126+(src[i+1]-.553)*411)
            tex[i+3]=value(src[i+2]*255)
    target=here.parent.parent/'assets'/'foundry'/'coating.rgba.gz'
    with target.open('wb') as f:
        with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0,compresslevel=9) as z:z.write(tex)
    density=sum(v>105 for v in tex[3::4])/(size*size)
    assert 0<density<.18,density
    assert min(tex[0::4])<111 and max(tex[1::4])>145
    print('FOUNDRY coating',size,'x',size,'exposed',round(density,4),'bytes',target.stat().st_size,flush=True)

if __name__=='__main__':
    if '--' in sys.argv and 'new' in sys.argv[sys.argv.index('--')+1:]:make()
    bake()
