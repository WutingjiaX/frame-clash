"""30th elevation drawings, projected onto the rig at its bind pose.

x is measured out from the centreline, v down from the drawing's top,
z towards the viewer.  One metre is 64.4 drawing units. Each component
is converted to link-local coordinates before its physical bevels are cut.
"""
import math
from contextlib import contextmanager
from math import sin, cos, tau, pi, sqrt
from mathutils import Matrix, Vector, Euler
from kit import Kit, mats, material, zero, sides

SCALE = 64.4
FLOOR = 752
SHEET = Matrix.Translation((0, FLOOR/SCALE, 0)) @ Matrix.Diagonal((1/SCALE, -1/SCALE, 1/SCALE, 1))
# Enamel, inset shadow, edge returns and uncovered structure are separate finishes.
N = 'PT / midnight'
B = 'PT / indigo'
H = 'PT / marine'
L = 'PT / horizon'
D = 'PT / graphite'
G = 'PT / gasket'
F = 'PT / iron'
M = 'PT / machined'
K = 'PT / satin nickel'
W = 'PT / frost'
P = 'PT / porcelain'
Y = 'PT / solar'
O = 'PT / amber'
R = 'PT / oxblood'
C = 'PT / vermilion'
X = 'PT / sensor'
I = 'PT / pupil'
UV = 'PT / gravity'
T = 'PT / silk'
A = 'PT / stencil'
def paints():
    for k, args in {
        'PT / signal': ('ffb706',.285,.36), 'PT / boot': ('25394b',.322,.53), 'PT / hull': ('243750',.335,.442), N: ('132039',.365,.36), B: ('203657',.348,.34), H: ('344f78',.30,.315),
        L: ('506a91',.289,.38), D: ('222937',.369,.55), G: ('0b101b',.52,.27),
        F: ('434c5a',.325,.61), M: ('768191',.284,.74), K: ('b3bec8',.24,.69),
        W: ('cbd4e0',.30,.21), P: ('f4f5fb',.276,.187), Y: ('ffbd13',.278,.348),
        O: ('bc6910',.31,.49), R: ('8c1823',.332,.415), C: ('d43134',.283,.27),
        X: ('00a9be',.163,.108,.85), I: ('54f4ff',.156,.085,1.42),
        UV: ('af5dff',.22,.26,1.28), T: ('edf2ff',.42,.14), A: ('ff4429',.435,.16)
    }.items():
        mats[k] = material(k, args)

def handed(s):
    return 'R' if s < 0 else 'L'

frames = {}
def frame(key,parent='',pos=zero,rot=zero):
    pose = Matrix.Translation(Vector(pos)) @ Euler(rot).to_matrix().to_4x4()
    frames[key] = frames[parent] @ pose if parent else pose
    return frames[key]

def bevel_rect(x,v,w,h,r):
    l=x-w/2; a=x+w/2; t=v-h/2; b=v+h/2
    return [(l+r,t),(a-r,t),(a,t+r),(a,b-r),(a-r,b),(l+r,b),(l,b-r),(l,t+r)]

class Sheet(Kit):
    def __init__(self,key,parent,pos=zero,rot=zero,s=1,origin=None):
        super().__init__(s)
        self.link = key,parent,pos,rot
        base=frame(key,parent,pos,rot)
        # Guns and hinge hardware can be dimensioned directly on a local sheet.
        if origin is None:
            self.matrix=base.inverted() @ SHEET @ self.matrix
        else:
            self.matrix=Matrix.Diagonal((1/SCALE,-1/SCALE,1/SCALE,1)) @ Matrix.Translation(-Vector(origin)) @ self.matrix

    def skin(self,rings,c,bevel=0,smooth=False):
        super().skin(rings,c,bevel/SCALE,smooth)

    def arch(self,rings,c,b,smooth):
        # Bridge the ends of an open arc between the two rolled lips.
        # Triangulating a single concave end face would cut across the curve.
        self.skin(rings,c,b,smooth)
        caps=self.faces[-2:]
        for a in (self.faces,self.curves,self.ids):del a[-2:]
        for face in caps:
            for i in range(len(face)//2-1):
                self.faces.append((face[i],face[i+1],face[-2-i],face[-1-i]))
                self.curves.append(True)
                self.ids.append(self.indices[c])

    @contextmanager
    def plane(self,x,v,z,dx=0,dv=0,bank=0):
        """An artwork plane on a slanted plate. dx and dv are depth slopes."""
        with self.at(x,v,z):
            self.matrix @= Matrix(((1,0,0,0),(0,1,0,0),(dx,dv,1,0),(0,0,0,1)))
            if bank:self.matrix @= Matrix.Rotation(bank,4,'Z')
            yield self

    def pad(self,x,v,z,w,h,d,c,cut=1,b=0):
        self.panel(bevel_rect(x,v,w,h,cut),z,d,c,b)

    def layer(self,outline,z,h,c,b=0,rise=0,slope=0):
        self.skin([[(x,v,d+rise*v+slope*x) for x,v in outline] for d in (z-h,z)],c,b)

    def cap(self,rings,c,b=0):
        self.skin([[(x,v,z) for x,v in xy] for z,xy in rings],c,b)

    def fold(self,a,b,c,depth,paint,edge=0):
        # Three longitudinal lines form the back, crest and leading edge of a wing.
        self.skin([[p,q,t,(t[0],t[1],t[2]-depth),(p[0],p[1],p[2]-depth)]
                   for p,q,t in zip(a,b,c)],paint,edge)

    def rivet(self,x,v,z,r=1,axis='z',sign=1,c=K):
        with self.at(x,v,z,(0,sign*pi/2,0) if axis=='x' else (-sign*pi/2,0,0) if axis=='y' else (0,0 if sign>0 else pi,0)):
            self.cyl(0,0,0,r,.6,G,'z',8)
            self.cyl(0,0,.37,r*.694,.49,c,'z',6)

    def pin(self,x,v,z,r,side=1):
        # A load-bearing pivot with a countersunk bronze or steel face.
        with self.at(x,v,z,mirror=side):
            for offset,rad,w,c,n in [(0,1,.31,G,16),(.183,.889,.16,M,16),(.279,.763,.105,D,16),
                    (.345,.681,.112,K,16),(.406,.42,.038,F,12),(.441,.337,.065,M,8),(.484,.156,.053,D,6)]:
                self.cyl(r*offset,0,0,r*rad,r*w,c,'x',n)
            for j in (-1,1):
                self.box(r*.401,j*r*.55,0,r*.046,r*.088,r*.153,F,0)

    def tube(self,x,v,z,profile,c,n=24,axis='y',smooth=True):
        """Revolve a closed (radius, axial distance) profile, including the bore.
        Weld the circular seam instead of leaving coplanar end faces.
        """
        rot=(pi/2,0,0) if axis=='z' else (0,0,-pi/2) if axis=='x' else zero
        with self.at(x,v,z,rot):
            start=len(self.verts)
            self.skin([[(r*cos(i*tau/n),t,r*sin(i*tau/n)) for i in range(n)] for r,t in profile],c,0,smooth)
            for a in (self.faces,self.curves,self.ids):del a[-2:]
            last=start+(len(profile)-1)*n
            for i in range(n):
                j=(i+1)%n
                self.faces.append((last+i,last+j,start+j,start+i))
                self.curves.append(smooth)
                self.ids.append(self.indices[c])

    def ring(self,x,v,z,r,inside,w,c,n=18,axis='y'):
        self.tube(x,v,z,[(inside,-w/2),(r,-w/2),(r,w/2),(inside,w/2)],c,n,axis)

    def caution(self,x,v,z,size=4,c=T,arrow=False):
        with self.at(x,v,z):
            self.matrix @= Matrix.Diagonal((size,size,1,1))
            if arrow:
                self.panel([(-.45,-.29),(0,.09),(.45,-.29),(.45,-.06),(0,.34),(-.45,-.06)],0,.12,c,0)
            else:
                self.panel([(-.54,.18),(-.31,-.25),(-.08,.18),(-.205,.18),(-.31,-.035),(-.413,.18)],0,.12,c,0)
                for j,w in enumerate((.54,.38,.456)):
                    self.box(.01+w/2,-.139+.123*j,0,w,.065,.12,c,0)

    def lettering(self,text,x,v,z,h,c=T,slant=.18):
        # Stencilled block lettering. Geometry follows the plate at grazing angles.
        letters={
            'P':[(0,1,0,0), (0,0,.62,0),(.62,0,.62,.5),(.62,.5,0,.5)],
            'T':[(0,0,.71,0),(.355,0,.355,1)],
            '3':[(0,0,.62,0),(.62,0,.62,1),(.62,1,0,1),(.62,.5,.11,.5)],
            '0':[(0,0,.62,0),(.62,0,.62,1),(.62,1,0,1),(0,1,0,0)],
            '-':[(.07,.5,.59,.5)],
            'E':[(0,0,0,1),(0,0,.62,0),(0,.5,.48,.5),(0,1,.62,1)],
            'O':[(0,0,.62,0),(.62,0,.62,1),(.62,1,0,1),(0,1,0,0)],
            'H':[(0,0,0,1),(.62,0,.62,1),(0,.5,.62,.5)],
        }
        with self.at(x,v,z):
            self.matrix @= Matrix(((h,-slant*h,0,0),(0,h,0,0),(0,0,1,0),(0,0,0,1)))
            for j,char in enumerate(text):
                for i,(a,b,e,f) in enumerate(letters[char]):
                    self.box((j-(len(text)-1)/2)*.93+(a+e)/2-.31,(b+f-1)/2,.009*i,
                             abs(e-a)+.158,abs(f-b)+.158,.145,c,0)

    def bind(self):
        """Rounded enamel edges with flat centres and continuous radii.
        Retain independent corners on the metallised insets and markings.
        """
        import bpy, bmesh, os
        from kit import link
        name=self.link[0]
        mesh=bpy.data.meshes.new(name+' • PT assembly')
        mesh.from_pydata(self.verts,[],self.faces)
        for key in self.indices:mesh.materials.append(mats[key])
        for f,i,smooth in zip(mesh.polygons,self.ids,self.curves):
            f.material_index=i
            f.use_smooth=smooth
        mesh.update()
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.normal_update()
        segments=int(os.environ.get('PT_FILLET','5'))
        # Use a single weighted bevel evaluation, scaled by the actual size of
        # each feature. Clamp locally so tiny lips cannot collapse larger radii.
        weights=bm.edges.layers.float.new('bevel_weight_edge')
        limits=[min((e.calc_length() for e in v.link_edges),default=0)*.327 for v in bm.verts]
        for e in bm.edges:
            a,b=(v.index for v in e.verts)
            angle=e.calc_face_angle(0)
            radius=min(self.fillet[a],limits[a],limits[b])
            if angle>.51:
                e.smooth=False
                if radius and angle<3.08:
                    e[weights]=min(1,radius*SCALE*.5)*min(1,1.75*math.cos(angle/2))
        bm.to_mesh(mesh)
        bm.free()
        ob=link(*self.link,mesh=mesh)
        if segments>0:
            mod=ob.modifiers.new('Precision edge rolls','BEVEL')
            mod.limit_method='WEIGHT'
            mod.width=2/SCALE
            mod.segments=segments
            mod.harden_normals=True
            mod.use_clamp_overlap=False
            mod.loop_slide=False
            mod.affect='EDGES'
            bpy.context.view_layer.objects.active=ob
            bpy.ops.object.modifier_apply(modifier=mod.name)
        bm=bmesh.new()
        bm.from_mesh(mesh)
        # Blender can leave coincident vertices where a roll tapers to zero.
        pairs={v for edge in bm.edges if edge.calc_length()<.000002 for v in edge.verts}
        if pairs:bmesh.ops.remove_doubles(bm,verts=sorted(pairs,key=lambda v:v.index),dist=.000002)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4],ngon_method='BEAUTY')
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        return ob
