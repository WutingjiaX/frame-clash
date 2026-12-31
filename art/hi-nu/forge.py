"""Rigid-link surface tools. Design coordinates +Y up, +Z towards the nose.
All geometry is built in Blender space. The GLB exporter restores the game basis.
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.bvhtree import BVHTree
from math import sin, cos, pi, tau, sqrt
from contextlib import contextmanager

# Paint, conductor and self-lit surfaces use independent PBR response.
stock = {
 'snow': ('e3eaf3', .365, .19), 'porcelain': ('f6f9ff', .285, .14),
 'ash': ('adbcd1', .37, .32), 'shadow': ('687890', .395, .47),
 'cobalt': ('1259cf', .285, .34), 'sky': ('3185fa', .235, .30),
 'ultra': ('0a3688', .33, .32), 'indigo': ('071e52', .37, .35),
 'lilac': ('9cbfff', .33, .25), 'edge': ('c5d1e1', .255, .66),
 'frame': ('364054', .38, .68), 'steel': ('7f91a7', .285, .79),
 'chrome': ('c1d4e6', .19, .89), 'carbon': ('1c2433', .375, .48),
 'gap': ('070e1b', .57, .16), 'seal': ('111724', .58, .12),
 'gold': ('e79828', .27, .71), 'titanium': ('ad8050', .34, .79),
 'warning': ('ef6439', .31, .32), 'cold': ('1895ff', .25, .25, .85),
 'core': ('56deff', .19, .09, 2.0), 'lens': ('06f8b4', .15, .085, 1.42),
 'label': ('d3deef', .44, .12)
}
W='snow'; P='porcelain'; A='ash'; H='shadow'; B='cobalt'; U='ultra'; I='indigo'
L='lilac'; S='sky'; F='frame'; D='carbon'; G='gap'; E='edge'; M='steel'; K='chrome'; Y='gold'
basis=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def vec(p): return Vector((p[0],-p[2],p[1]))
def rotation(xyz):
    q=Euler(xyz,'XYZ').to_quaternion()
    return Quaternion((q.w,q.x,-q.z,q.y))
def transform(p,r=(0,0,0)):
    return Matrix.Translation(Vector(p)) @ Euler(r,'XYZ').to_matrix().to_4x4()
def linear(rgb):
    return tuple(((int(rgb[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
def material(title,params):
    rgb,rough,metal,*glow=params
    mat=bpy.data.materials.new(title)
    mat.use_nodes=True
    col=(*linear(rgb),1)
    mat.diffuse_color=col
    mat.metallic=metal;mat.roughness=rough
    n=mat.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',col),('Roughness',rough),('Metallic',metal)]:
        n.inputs[k].default_value=v
    if glow:
        n.inputs['Emission Color'].default_value=col
        n.inputs['Emission Strength'].default_value=glow[0]
    return mat

mats={}
objects={}
sides=((-1,'R'),(1,'L'))

def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    bpy.context.scene.render.fps=60
    bpy.context.scene.frame_start=0
    bpy.context.scene.frame_end=60
    bpy.context.scene.render.engine='BLENDER_EEVEE' if bpy.app.version >= (5,0,0) else 'BLENDER_EEVEE_NEXT'
    mats.clear();objects.clear()
    for name,values in stock.items():
        mats[name]=material(name,values)

def link(name,parent='',pos=(0,0,0),angles=(0,0,0),mesh=None):
    assert name not in objects, name
    ob=bpy.data.objects.new(name,mesh)
    objects[name]=ob
    bpy.context.scene.collection.objects.link(ob)
    if parent: ob.parent=objects[parent]
    ob.location=vec(pos);ob.rotation_mode='QUATERNION'
    ob.rotation_quaternion=rotation(angles)
    if mesh is None:
        ob.empty_display_type='PLAIN_AXES';ob.empty_display_size=.17
    return ob

def chamfer(w,d,c):
    x=w*.5;z=d*.5
    c=min(c,.86*min(x,z))
    if not c: return [(-x,-z),(x,-z),(x,z),(-x,z)]
    return [(-x+c,-z),(x-c,-z),(x,-z+c),(x,z-c),(x-c,z),(-x+c,z),(-x,z-c),(-x,-z+c)]

class Part:
    """A single moving island group. No runtime object per bolt or bevel."""
    def __init__(self,mirror=1):
        self.matrix=Matrix.Diagonal(Vector((mirror,1,1,1)))
        self.verts=[];self.faces=[];self.ids=[];self.curves=[]
        self.fillet=[];self.indices={}
    @contextmanager
    def at(self,x=0,y=0,z=0,r=(0,0,0),mirror=1):
        old=self.matrix
        self.matrix=old @ transform((x,y,z),r) @ Matrix.Diagonal(Vector((mirror,1,1,1)))
        try:yield self
        finally:self.matrix=old
    def skin(self,rings,c,bevel=0,smooth=False):
        start=len(self.verts)
        n=len(rings[0]);nr=len(rings)
        assert n>=3 and all(len(x)==n for x in rings)
        if c not in self.indices:self.indices[c]=len(self.indices)
        mid=self.indices[c]
        reverse=self.matrix.to_3x3().determinant()<0
        for ring in rings:
            self.verts.extend(vec(self.matrix @ Vector(p)) for p in ring)
            self.fillet.extend([bevel]*n)
        def face(idx,soft=False):
            self.faces.append(idx[::-1] if reverse else idx)
            self.ids.append(mid);self.curves.append(soft)
        for j in range(nr-1):
            for i in range(n):
                a=start+n*j+i;b=start+n*j+(i+1)%n
                face((a,b,b+n,a+n),smooth)
        face(tuple(range(start+n-1,start-1,-1)))
        end=start+n*(nr-1)
        face(tuple(range(end,end+n)))
    def box(self,x,y,z,w,h,d,c=W,cut=.014,b=.0,r=None):
        if r:
            with self.at(x,y,z,r):self.box(0,0,0,w,h,d,c,cut,b)
            return
        self.skin([[(x+xx,y+t*h,z+zz) for xx,zz in chamfer(w,d,cut)] for t in (-.5,.5)],c,b)
    def loft(self,rows,c=W,b=.01):
        self.skin([[(x+a,y,z+t) for a,t in chamfer(w,d,k)] for y,x,z,w,d,k in rows],c,b)
    def shell(self,rows,c=W,n=20,power=1,b=0):
        def wave(x):return math.copysign(abs(x)**power,x)
        self.skin([[(x+rx*wave(cos(tau*i/n)),y,z+rz*wave(sin(tau*i/n))) for i in range(n)] for y,x,z,rx,rz in rows],c,b,True)
    def panel(self,xy,z,d,c=W,b=.008):
        self.skin([[(x,y,h) for x,y in xy] for h in (z-d/2,z+d/2)],c,b)
    def flank(self,zy,x,d,c=W,b=.008):
        self.skin([[(h,y,z) for z,y in zy] for h in (x-d/2,x+d/2)],c,b)
    def flat(self,xz,y,d,c=W,b=.008):
        self.skin([[(x,h,z) for x,z in xz] for h in (y-d/2,y+d/2)],c,b)
    def rod(self,a,b,r,c=F,n=10,r2=None,soft=True):
        v=Vector(b)-Vector(a)
        if v.length<1e-6:return
        q=Vector((0,1,0)).rotation_difference(v.normalized())
        radial=[q @ Vector((cos(tau*i/n),0,sin(tau*i/n))) for i in range(n)]
        self.skin([[Vector(o)+m*f for m in radial] for o,f in [(a,r),(b,r2 if r2 is not None else r)]],c,0,soft and n>=10)
    def cyl(self,x,y,z,r,h,c=F,axis='y',n=14,r2=None):
        mid=Vector((x,y,z));d=Vector((int(axis=='x'),int(axis=='y'),int(axis=='z')))*(h/2)
        self.rod(mid-d,mid+d,r,c,n,r2)
    def seam(self,points,r=.008,c=F):
        for a,b in zip(points,points[1:]):self.rod(a,b,r,c,4)
    def line(self,xy,z,r=.008,c=F):self.seam([(x,y,z) for x,y in xy],r,c)
    def bolt(self,x,y,z,r=.042,axis='z',sign=1,c=M):
        with self.at(x,y,z,(0,pi/2*sign,0) if axis=='x' else (-pi/2*sign,0,0) if axis=='y' else (0,0 if sign>0 else pi,0)):
            self.cyl(0,0,0,r,.012,G,'z',6)
            self.cyl(0,0,.008,r*.64,.009,c,'z',6)
    def inlet(self,x,y,z,w,h,slats=4,rim=A,lamella=E):
        with self.at(x,y,z):
            self.box(0,0,0,w,h,.133,rim,.022,.008)
            self.box(0,0,.072,w*.88,h*.81,.043,G,.006)
            for k in range(slats):
                self.box(0,h*.77*((k+.5)/slats-.5),.097,w*.8,h*.26/slats,.045,lamella,.002,0,(.44,0,0))
    def journal(self,x,y,z,r,trim=Y):
        for dx,k,mat,width in [(0,.99,D,.157),(.073,.93,trim,.079),(.119,.67,F,.027),(.14,.47,M,.02),(.153,.19,D,.01)]:
            self.cyl(x+dx,y,z,r*k,width,mat,'x',16 if k>.55 else 8)
    def mark(self,x,y,z,size=.16,c='label',warn=False):
        # Cut vinyl chevron with adjacent service bands.
        f=size
        with self.at(x,y,z):
            self.panel([(-.45*f,-.18*f),(-.26*f,.17*f),(-.06*f,-.18*f),(-.15*f,-.18*f),(-.26*f,.015*f),(-.36*f,-.18*f)],0,.004,'warning' if warn else c,0)
            for i,m in enumerate([.4,.26,.47]):
                self.box(m*f*.5,(.1-i*.104)*f,0,m*f,.043*f,.004,c,0)
    def finish(self,name,parent='',pos=(0,0,0),angles=(0,0,0)):
        mesh=bpy.data.meshes.new(name+' • parts')
        mesh.from_pydata(self.verts,[],self.faces)
        for mat in self.indices:mesh.materials.append(mats[mat])
        for f,i,smooth in zip(mesh.polygons,self.ids,self.curves):
            f.material_index=i;f.use_smooth=smooth
        mesh.update()
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.normal_update()
        # Keep sharp panel breaks, and add true edge radii only to structural parts.
        buckets={}
        for e in bm.edges:
            width=self.fillet[e.verts[0].index]
            hard=e.calc_face_angle(0)>.56
            if hard:e.smooth=False
            if width and hard and e.calc_length()>width*2.4:
                buckets.setdefault(width,[]).append(e)
        for width,edges in buckets.items():
            valid=[e for e in edges if e.is_valid]
            if not valid:continue
            bmesh.ops.bevel(bm,geom=valid,offset=width,segments=1,affect='EDGES',material=-1,clamp_overlap=False,loop_slide=False)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4],ngon_method='BEAUTY')
        bm.to_mesh(mesh);bm.free()
        mesh.update()
        return link(name,parent,pos,angles,mesh)


def cavities(rays=20):
    """Bake short-range occlusion: near edges darken, moving limbs never cast
    permanent long shadows onto unrelated panels. No lighting in the color map.
    """
    bpy.context.view_layer.update()
    pieces=[ob for ob in objects.values() if ob.type=='MESH']
    positions=[];faces=[]
    for ob in pieces:
        offset=len(positions)
        positions.extend(ob.matrix_world @ v.co for v in ob.data.vertices)
        faces.extend(tuple(offset+i for i in p.vertices) for p in ob.data.polygons)
    tree=BVHTree.FromPolygons(positions,faces)
    sample=[]
    for j in range(rays):
        angle=j*2.39996322972865
        r=sqrt((j+.5)/rays)
        sample.append(Vector((cos(angle)*r,sin(angle)*r,sqrt(1-r*r))))
    top=Vector((0,0,1))
    seen=set()
    for ob in pieces:
        mesh=ob.data
        if mesh in seen: continue
        seen.add(mesh)
        colors=mesh.color_attributes.new(name='Recess',type='BYTE_COLOR',domain='CORNER')
        matrix=ob.matrix_world
        basis3=matrix.to_3x3()
        cache={}
        for li,n in enumerate(mesh.corner_normals):
            loop=mesh.loops[li]
            vi=loop.vertex_index
            normal=n.vector
            if normal.length<.9:normal=mesh.vertices[vi].normal
            token=(vi,*[round(x,3) for x in normal])
            if token not in cache:
                axis=(basis3 @ normal).normalized()
                p=matrix @ mesh.vertices[vi].co + axis*.009
                rot=top.rotation_difference(axis)
                weight=0
                for src in sample:
                    ray=rot @ src
                    point,face,index,length=tree.ray_cast(p,ray,.61)
                    if point is not None:
                        weight+=((1-length/.61)**1.65)*(1.0 if ray.dot(face)<0 else .53)
                cache[token]=max(.28,1-1.01*weight/rays)
            x=cache[token]
            colors.data[li].color=(x**1.6,x**1.42,x**1.14,1.)
        mesh.update()
