"""Breakaway sections and UV-mapped energy volumes. Distances are in metres."""
from kit import *
rays=10
center=(0,0,1)
distance=15

def scrap():
    p=Kit()
    p.panel([(-.62,-.37),(-.27,-.49),(.57,-.19),(.32,.11),(.45,.42),(-.36,.58)],0,.119,M,.028)
    p.panel([(-.56,-.34),(-.26,-.43),(.48,-.17),(.146,.089),(-.2,.26),(-.47,.19)],.059,.067,'haze',.01)
    p.box(-.129,.017,-.086,.186,.881,.144,'turbine',.025,.012,(0,0,.314))
    shelf(p,'Shard',-5,-1)
    p=Kit()
    p.panel([(-.777,-.51),(-.188,-.52),(.22,-.303),(.211,-.449),(.727,-.197),(.819,.407),(.631,.603),(-.631,.578),(-.83,.337)],0,.172,'blueiron',.039)
    p.panel([(-.71,-.392),(-.21,-.424),(.334,-.204),(.447,-.249),(.652,-.162),(.772,.354),(.573,.541),(-.562,.541),(-.776,.301)],.085,.118,'ice',.018)
    p.panel([(-.74,.146),(-.74,.32),(.741,.32),(.71,.146)],.142,.024,'cargo',0)
    p.plate(-.363,-.092,.156,.49,.329,.065,'bare',.068,.012)
    for i in range(3):p.box(-.504+i*.145,-.068,.186,.084,.189,.019,J,.01)
    for x in [-.527,.553]:
        p.cyl(x,.425,.156,.048,.052,T,'z',8)
        p.box(x,-.028,-.116,.121,.642,.19,M,.009)
    p.rod((-.718,-.371,-.149),(.681,.28,-.135),.044,K,7)
    shelf(p,'Hull',-3,-1)
    p=Kit()
    for s in (-1,1):
        p.box(.048*s,.223*s,0,1.91,.101,.236,'turbine',.014,.008,(0,0,-.082))
        p.box(.066*s,.273*s,0,1.79,.084,.281,'cargo',.027,.014,(0,0,-.082))
    for i in range(5):
        x=-.839+.335*i
        p.beam((x,(-1)**i*.206-.08*x,0),(x+.335,(-1)**(i+1)*.206-.08*x,0),.087,.128,'bare',.019)
    p.plate(-.796,.124,.13,.253,.402,.128,'turbine',.073)
    p.cyl(-.794,.187,.201,.069,.026,'bare','z',6)
    shelf(p,'Lattice',-.61,-1)
    p=Kit()
    p.panel([(-.762,-.445),(.283,-.444),(.625,-.294),(.571,-.121),(.748,.214),(.641,.448),(-.79,.448)],0,.092,'olive',.01)
    for i in range(5):
        p.box(-.562+.243*i,.025,.044,.112,.753,.082,'tan',.017,.009)
    p.box(-.729,-.006,.016,.151,1.054,.237,'brown',.015,.015)
    p.box(-.16,.411,-.02,1.339,.092,.179,'brown',.013)
    p.box(-.151,-.42,-.026,1.446,.083,.142,'brown',.014)
    p.stripes(-.142,.402,.094,1.06,.062,7,'honey')
    shelf(p,'CargoWall',1.623,-1)
    p=Kit()
    for i,c in enumerate([M,'oxide',O]):
        x=(i-1)*.224
        p.pipe([(x,-.745,.0),(x,.314,.0),(x+.122,.546,.0),(x+.122,.674+i*.086,.0)],.101,c,9)
        for y in [-.485,.164]:
            p.cyl(x,y,0,.122,.106,R,'y',10)
            p.cyl(x,y+.043,0,.129,.032,'bare','y',10)
        p.cyl(x,-.751,.0,.079,.027,G,'y',10)
    p.box(.0,-.261,-.11,.864,.921,.094,'blueiron',.041,.013,(0,.086,.054))
    p.box(.0,-.145,.107,.801,.123,.124,'bare',.023,.014)
    shelf(p,'Manifold',3.76,-1)
    p=Kit()
    p.skin([[(-.451,y,.041),(-.423,y,-.032),(.447,y,-.032),(.462,y,.028)] for y in [-.541,.481]],'milk')
    p.box(.016,.071,.049,.723,.176,.022,'poppy',.01)
    p.box(.016,-.143,.041,.391,.068,.021,'poppy',.009)
    shelf(p,'Ticket',5.37,-1)
    p=Kit()
    p.cyl(0,0,0,.35,1.18,'sun','y',8)
    for s in [-1,1]:
        p.cyl(0,s*.561,0,.452,.179,T,'y',8)
        p.cyl(0,s*.691,0,.404,.086,O,'y',8)
        p.cyl(0,s*.744,0,.298,.052,J,'y',8)
        p.cyl(0,s*.788,0,.199,.062,'bulb','y',8)
    for j in range(4):
        with p.at(r=(0,pi*j/2,0)):
            p.box(0,0,.36,.176,1.09,.149,'honey',.043,.015)
            p.box(0,0,.424,.091,.639,.036,N,.014,.004)
            p.box(0,-.04,.443,.053,.415,.027,'bulb',.008)
    shelf(p,'Cell',6.9,-1)

def grid(name,cols,rows,surface,xyz,color='core'):
    # Keep a UV seam for the animated flow. Blender glTF flips V on export.
    mesh=bpy.data.meshes.new(name+' • parts')
    verts=[];faces=[];coords=[]
    for j in range(rows+1):
        for i in range(cols+1):
            u=i/cols;v=j/rows
            verts.append(vec(surface(u,v)))
            coords.append((u,1-v))
            if i<cols and j<rows:
                k=j*(cols+1)+i
                faces.append((k,k+1,k+cols+2,k+cols+1))
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(mats[color])
    uv=mesh.uv_layers.new(name='Flow')
    for loop in mesh.loops:uv.data[loop.index].uv=coords[loop.vertex_index]
    for f in mesh.polygons:f.use_smooth=True
    mesh.update()
    link(name,'',xyz,mesh=mesh)

def energy():
    def lathe(radius,length=1):
        # Local +Y is the jet/weapon axis. Radius is a function of travel.
        return lambda u,v:(sin(tau*u)*radius(v),(v-.5)*length,cos(tau*u)*radius(v))
    grid('Jet',16,19,lathe(lambda t: (.466-.442*t)*(1+.067*sin(t*29)),3.38),(-4,1.818,1.5))
    grid('Edge',10,4,lathe(lambda t:1-.34*t-.604*t**5),(-1.89,1,1.5),'viridian')
    grid('Beam',8,1,lathe(lambda t:1),(.64,1,1.5),'beacon')
    grid('Ember',4,2,lathe(lambda t:.012+.68*sin(pi*t)),(2.619,1,1.5),'sun')
    grid('Wake',9,8,lathe(lambda t:(1-t)*.983+.017),(4.4,1,1.5),'alert')
    grid('Wave',56,1,lambda u,v:((1-.038*v)*cos(tau*u),(1-.038*v)*sin(tau*u),0),(-5.88,1,1.5),'beacon')
    def guard(u,v):
        a=(pi-.534)*(u-.5)
        b=(pi-.36)*(v-.5)
        return (4.58*sin(a)*cos(b),4.58*sin(b),4.58*cos(a)*cos(b))
    grid('Aegis',40,24,guard,(0,3.65,-6.4))

def assemble(name):
    scrap()
    energy()
