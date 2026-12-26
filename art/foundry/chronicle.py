"""Campaign sets, Y up. Mount the moving elements on the origin of each mesh.
A signal head is at y=4.1, the same offset used for fire control in the sim.
"""
from kit import *

rays=12
center=(0,0,9)
distance=208
stock.update({
    'bark':('4e4a36',.96,.015),'grove':('244e36',.79,.03),
    'fern':('447d44',.88,.03),'lime':('7d9951',.76,.02),
    'soot':('342d32',.83,.02),'jadeHull':('254852',.42,.61),
    'limestone':('b4a788',.85,.078),'veil':('d0c6a1',.84,.03),
    'earthDark':('715242',.932,.035),'spectral':('6bbdf9',.19,.76)
})

def rainforest():
    rng=Random(4302)
    p=Kit()
    for j in range(7):
        with p.at(rng.uniform(-12,12),0,rng.uniform(-7,7)):
            h=rng.uniform(10,23)
            foot=(rng.uniform(-1,1),0,0)
            p.rod(foot,(0,h,0),.68,'bark',5,.25)
            for k in range(5):
                a=k*2.43
                r=rng.uniform(1,5)
                y=h-rng.uniform(-2,3)
                x=sin(a)*r
                z=cos(a)*r
                p.rod((0,y-4,0),(x,y,z),.28,'bark',4,.1)
                w=rng.uniform(3,6)
                p.shell([(y-2,x,z,w*.46,w*.42),(y,x,z,w,.85*w),(y+2,x-.7,z,.76*w,.66*w),
                    (y+2.86,x,z,w*.26,w*.14)],'fern' if k%3==0 else 'grove',7,.78)
    shelf(p,'Forest',-85,-78)
    p=Kit()
    p.rod((1,0,0),(0,13,0),.54,'bark',8,.23)
    for j in range(12):
        with p.at(0,12.4,0,(0,j*2.4,.07)):
            a=rng.uniform(.32,1.12)
            leaves=[(0,0,.1),(2,2.6,.87),(4,2.3,1.17),(6,.91,.76),(7.8,-1.3,.04)]
            p.skin([[(-w,y*a,z),(0,y*a+.34,z),(w,y*a,z),(0,y*a+.08,z)]
                    for z,y,w in leaves],('fern','lime','grove')[j%3])
    shelf(p,'Palm',-56,-78)

def canopy():
    # Round chute with scalloped seams and attached suspension lines.
    p=Kit()
    for j in range(16):
        a=j*tau/16
        def pt(f,r,y):
            t=a+f*tau/16
            return (r*sin(t),y,r*cos(t))
        rings=[]
        for r,y in [(1.03,20.7),(4,20.2),(7,18.35),(8.96,15.41),(9.73,12.94)]:
            rings.append([pt(0,r,y),pt(.52,r*1.025,y+.3),pt(1,r,y),pt(.52,r*1.023,y+.16)])
        p.skin(rings,'veil' if j%4!=0 else 'oxide')
        p.rod(pt(0,9.73,12.94),pt(0,1.49,2.23),.053,'milk',4)
    p.annulus(0,20.74,0,1.13,.9,.23,T,18)
    shelf(p,'Chute',-34,-78)

def hangar():
    p=Kit()
    p.loft([(0,0,0,20,16,2.6),(4,0,0,20,16,2.6),(5,0,-.2,18,14,2),
            (15,0,-.2,18,14,2)],'port',.075)
    p.plate(0,6.84,7.41,13.37,12.91,1.3,T,1.45)
    for i in range(2):
        x=(i-.5)*5.4
        p.plate(x,6,8.2,5.28,11.9,.42,J,.6)
        for j in range(5):
            p.box(x,1.7+j*1.84,8.48,4.96,.145,.18,N,0)
    p.stripes(0,11.88,8.43,10.2,.62,14)
    p.light(0,12.79,8.27,10.8,.24,'bulb')
    for s,l in sides:
        with p.at(mirror=s):
            p.beam((9,.15,9.06),(7.4,16.87,6.61),2.4,3.95,'haze',.45)
            p.box(7.49,15,8.57,1.7,1.9,1.12,C,.19)
            p.light(7.51,15.4,9.3,1.42,.31,'alert')
            for i in range(6):
                p.cyl(7.77,2.4+i*1.45,9.25,.15,1.95,R,'x',7)
            p.pipe([(9.92,1,6),(9.84,10,6),(8.41,16,4),(3,16,4)],.32,O,8,J)
    shelf(p,'Sluice',-10,-78)
    p=Kit()
    for s,l in sides:
        with p.at(mirror=s):
            p.beam((20,-1,0),(16,35,0),2.8,4.75,N,.4)
            p.beam((16,35,0),(10,41,0),3.3,5,'port',.4)
            p.beam((18,6,1),(11,33,1),1.36,1.3,O,.14)
            p.box(11.36,27,0,.8,8,3.1,J,.07)
            for j in range(4):p.light(11.52,24+j*1.5,1.6,1.06,.29,'sun')
            p.box(17,3,0,7,6,11.4,J,.91)
            p.box(13.2,9,0,2.61,4.16,3,C,.32)
            p.rod((14,4,-1),(14,37,-1),.21,R)
    p.plate(0,41,0,24,4,4.28,J,.71)
    for i in range(-3,4):
        p.box(i*3,41.16,0,2.82,2.74,5.23,O if i%3 else J,.19)
        p.light(i*3,40.85,2.65,2.03,.27,Z)
    shelf(p,'Gantry',24,-78)
    p=Kit()
    p.plate(0,2,0,6.76,4,5.28,N,.47,.08)
    p.box(0,1,0,7.34,1.52,6.07,J,.46)
    for k in range(4):
        with p.at(r=(0,k*pi/2,0)):
            p.plate(0,2.37,2.84,4.91,2.7,1.64,'oxide',.45)
            p.stripes(0,1.85,3.7,4,.48,7)
            p.light(0,3,3.7,2.82,.29,'sun')
    p.cyl(0,4.17,0,1.94,.84,T,'y',16)
    p.cyl(0,5.32,0,.99,2.12,'alert','y',16)
    p.annulus(0,6.22,0,1.42,.86,.28,R,16)
    shelf(p,'Signal',56,-78)

def skyline():
    p=Kit()
    p.box(0,10.85,0,13,21.7,19,'port',1.17)
    for k in range(6):
        y=1.88+3.61*k
        p.box(0,y,0,13.31,1.7,19.31,'window',1.2)
        p.box(0,y+.98,0,13.6,.51,19.63,'haze',1.32)
        if k%3==1:p.box(0,y,0,13.37,.32,19.35,'dim',1.23)
    for s,l in sides:
        p.box(4.49*s,11,0,1.59,22,19.79,'limestone',.42)
        p.box(0,11,6.17*s,13.9,22,1.18,J,.24)
        p.box(0,21.89,s*4.5,7,2.1,3.46,T,.3)
    p.rod((0,21,0),(0,28,0),.19,N,6,.065)
    p.cyl(0,28,0,.27,.61,'alert','y',6)
    shelf(p,'Highrise',78,-78)
    p=Kit()
    p.cyl(0,6,0,24,12,'limestone','y',32,20)
    p.cyl(0,13,0,21,4,'window','y',32)
    p.cyl(0,15.88,0,23,1.87,'milk','y',32)
    p.shell([(16,0,0,16,16),(21,0,0,12,12),(24,0,0,7,7),(25,0,0,1,1)],'patina',24)
    for n in range(24):
        with p.at(r=(0,n*tau/24,0)):
            p.box(0,7.3,22.17,1.26,14.66,1.92,'milk',.18)
            p.light(0,13.61,23.3,1.09,.52,'bulb')
    shelf(p,'Assembly',113,-78)

def weaponry():
    p=Kit()
    p.plate(0,0,0,8.2,5.5,6.82,'jadeHull',1.12,.088)
    p.plate(0,.4,-2,7.82,5.81,2.92,'patina',.85)
    p.inlet(0,.6,3.65,2.6,2.4,5,J,T)
    for s,l in sides:
        with p.at(mirror=s):
            p.box(3,0,1.21,2.77,3.95,7.51,J,.34,.06)
            p.cyl(2.8,.65,5.31,1.15,6.4,N,'z',12,.894)
            p.cyl(2.8,.65,7,1.027,.53,O,'z',12)
            p.annulus(2.8,.65,8.42,1.1,.72,1.7,R,12,'z')
            p.cyl(2.8,.65,8.51,.71,.44,'sun','z',12)
            p.plate(2.83,2.14,0,2.94,.76,7.84,'haze',.32)
            p.cyl(4.13,0,0,1.72,.97,R,'x',16)
            p.cyl(4.71,0,0,1.36,.24,T,'x',16)
            p.light(2,-1.24,3.87,1,.41,'alert')
    shelf(p,'Battery',-79,-43,y=4)
    p=Kit()
    p.cyl(0,0,0,2.07,4.22,'plum','z',10,1.2)
    for j in range(4):
        with p.at(r=(0,0,j*pi/2)):
            p.flank([(-3.2,1.89),(-2.15,3.12),(.47,2.65),(3.1,.91),(1.4,.58),(-2.26,1.23)],0,1.34,'damsel',.042)
            p.box(0,2.69,-.89,.56,.149,1.7,'orchid',.06)
    p.nozzle(0,0,2.63,1.02,'orchid',12)
    p.nozzle(0,0,-2.67,1.42,X,12,'-z')
    shelf(p,'Remote',-63,-43,y=4)
    p=Kit()
    p.cyl(0,0,0,5.35,6,T,'z',24,4.29)
    for z,r,col in [(-2.4,5.48,'oxide'),(-.31,5.25,R),(.63,4.96,'oxide'),(2.9,4.58,N),(3.45,4.2,O)]:
        p.annulus(0,0,z,r,r*.752,.71,col,24,'z')
    p.nozzle(0,0,3.82,3.48,'alert',24)
    p.annulus(0,0,5.24,3.01,2.76,.22,'oxide',24,'z')
    p.annulus(0,0,5.27,2.47,2.31,.22,'sun',24,'z')
    for j in range(12):
        with p.at(r=(0,0,j*pi/6)):
            p.light(0,1.56,5.34,.34,1.08,'alert')
    for j in range(8):
        with p.at(r=(0,0,j*pi/4)):
            p.box(0,5,0,2.51,1.71,6.69,J,.31)
            p.light(0,5.1,3.47,1.8,.46,'sun')
    shelf(p,'Inductor',-46,-43,y=6)
    p=Kit()
    p.plate(0,-1,0,8.7,4.55,7.63,'oxide',1)
    for x in [-3,3]:
        p.box(x,-2.7,.1,2.8,1.82,8.49,T,.56)
        p.cyl(x,2,0,.13,7.39,R,'y',8)
        p.cyl(x,5.7,0,.32,.3,'alert','y',8)
        p.light(x,-.32,3.9,1.7,.41,'sun')
    p.rod((0,0,0),(0,3,0),.71,J)
    with p.at(0,2.84,0,(-.54,0,0)):
        p.cyl(0,0,0,1.34,1.63,J,'z',16,4.44)
        p.annulus(0,0,.92,4.57,4.27,.49,'haze',16,'z')
        for i in range(6):
            a=i*tau/6
            p.rod((sin(a)*4,cos(a)*4,.76),(0,0,3.19),.12,R,5)
        p.cyl(0,0,3.34,.58,.87,'orchid','z',10)
    shelf(p,'Repeater',-25,-43,y=4)
    p=Kit()
    p.cyl(0,0,0,2.15,6.86,'milk','z',12)
    p.cyl(0,0,4,2.15,1.8,'cargo','z',12,1.25)
    p.cyl(0,0,5,1.37,.77,'glass','z',12,.81)
    p.cyl(0,0,-2,2.19,.48,O,'z',12)
    for x in [-1.45,1.45]:
        p.box(x,-.48,-.4,1.83,2.01,6.28,'haze',.32)
        p.nozzle(x,-.48,-3.92,.82,X,10,'-z')
        p.light(x,.14,2.76,.9,.16,'viridian')
    shelf(p,'Lifeboat',-8,-43,y=3)

def armor():
    # The three vulnerable sockets (±20, -5, -3) and the centreline
    # emitter are separate meshes with separate damage envelopes.
    p=Kit()
    p.shell([(-9,0,-6,4,4),(-7,0,-6,9,7),(-4,0,-5,14,9),
             (3,0,-6,14,11),(8,0,-7,10,8),(11,0,-8,3,5)],'jadeHull',20,.68)
    p.plate(0,1.47,-2,17.5,15.91,5.1,T,4.13,.175)
    p.annulus(0,0,1.42,7.11,5.75,3.96,R,24,'z')
    p.annulus(0,0,2.61,6.59,5.01,3.5,N,24,'z')
    p.annulus(0,0,4.32,6.41,5.94,.38,'sun',24,'z')
    p.cyl(0,0,1,5.24,1.12,'gap','z',28)
    for j in range(16):
        with p.at(0,0,0,(0,0,j*pi/8)):
            p.box(0,7.37,1.84,1.85,1.58,5.86,'patina' if j%2 else J,.28)
            p.light(0,7.64,4.81,1.19,.3,'sun')
    for s,l in sides:
        with p.at(mirror=s):
            p.plate(11,-.84,-4,7.27,10.84,16,'patina',2.1,.185)
            p.plate(16.15,2.9,-5,14.9,5.06,13.2,'jadeHull',1.34,.164)
            p.cyl(19.97,-4.81,-6.3,4.76,10.51,J,'z',14)
            p.annulus(19.97,-4.81,-.83,4.92,3.63,.84,R,16,'z')
            p.annulus(19.97,-4.81,-.33,4.92,4.62,.29,'sun',16,'z')
            p.cyl(19.97,-4.81,0,3.21,1.78,'gap','z',16)
            p.light(19.97,-4.81,.92,3.55,.6,'alert')
            p.box(17.73,2.88,1.83,9.92,2.95,.73,N,.28)
            for m in range(9):
                p.box(13.77+m,2.88,2.23,.54,2.17,.81,'patina',.11)
                p.light(13.77+m,3.43,2.65,.28,.19,'dim')
            p.stripes(17.84,1.05,1.67,8.27,.44,14)
            p.plate(19.04,6.4,-4,14.36,4.48,11.88,'patina',1.19,.101)
            p.flat([(18,3.7),(26,3.49),(36,-4),(32,-10),(18,-10)],4.64,5.16,'jadeHull',.137)
            p.flat([(26,2.43),(34,-4),(30.7,-9.03),(22,-9.87)],7.1,.72,'haze',.067)
            p.box(21.44,8.91,-4,6.52,.75,8.22,N,.74)
            for j in range(5):
                p.box(19.13+j*1.17,9.43,-4,.73,.63,6.89,J,.12)
                p.light(17+j*1.51,5.96,2.05,1,.28,'alert')
            p.inlet(10.81,-.27,4.3,5.1,5,7,N,J)
            p.light(10.9,3.31,4.4,4.5,.4,'orchid')
            p.plate(9.66,-6.36,-7,7.62,7,11.58,N,1.3,.13)
            p.nozzle(9.81,-8.7,-7,3.77,'sun',16,'-y')
            p.nozzle(19.88,4.02,-13,3.02,X,16,'-z')
            for j in range(4):
                p.cyl(11.52+j*1.44,8.3,-5,.37,9.18,J,'z',8)
            for x,z in [(15,-5),(23,-6)]:
                p.rod((x,8,z),(x+2,15,z-2),.29,R,8,.09)
    p.plate(0,10.36,-4,9.45,3.85,7.94,J,.68,.08)
    p.plate(0,11.01,-.04,7.79,1.79,3.67,T,.38,.045)
    p.light(0,11.01,1.97,5.79,.69,'orchid')
    shelf(p,'Bastille',38,-36,y=15)
    p=Kit()
    p.shell([(-5,0,0,2.9,4),(-2,0,0,5.3,7),(1,0,0,5.2,7),
             (3,0,-1,3.49,4.5)],'oxide',14,.71)
    p.inlet(0,.12,6.94,4,2.64,5,N,J)
    p.light(0,2.15,5.64,3.1,.56,'sun')
    for j in range(4):
        p.rod((-2.8,3,-4+j*1.47),(2.8,3,-4+j*1.47),.33,J,8)
    shelf(p,'Pontoon',84,-36,y=6)

def orbitals():
    p=Kit()
    p.box(0,0,0,14,.45,8.3,N,.18)
    for x in [-4.54,0,4.54]:
        for z in [-1.94,1.94]:
            p.box(x,.32,z,4.45,.14,3.7,'spectral',.04)
    p.box(0,-.44,0,2,1,9,J,.18)
    p.cyl(0,-1.74,0,1.15,2.1,N,'y',8)
    shelf(p,'Mirror',107,-36,y=4)
    p=Kit()
    p.cyl(0,0,0,12.1,70,'window','z',24)
    for i in range(12):
        with p.at(r=(0,0,i*tau/12)):
            p.box(0,12,0,1.62,1.09,70,'port',.12)
            if i%2:
                p.box(0,12.37,0,5.3,.883,65,J,.25)
                for j in range(7):
                    p.box(0,12.8,j*8.91-27,4.91,.39,7.69,'haze' if j%2 else 'ice',.14)
                    p.box(0,13,j*8.91-27,.47,.19,7.69,T,.02)
                p.box(0,14.26,17,2.55,2.52,6.89,N,.34)
    for z in [-33,-23,0,23,33]:
        p.annulus(0,0,z,14.47,11.87,1.74,R,24,'z')
        p.annulus(0,0,z,14.77,14.39,.42,'somber',24,'z')
    for side,l in sides:
        with p.at(0,0,side*35,(0,0 if side==1 else pi,0)):
            p.cyl(0,0,1.31,13.86,3.77,N,'z',24,9.8)
            p.cyl(0,0,4,9.44,3.1,J,'z',20,4.35)
            p.cyl(0,0,7.01,3.42,4.11,'ice','z',14,2.42)
            p.annulus(0,0,9,2.7,1.5,.41,O,14,'z')
    for i in range(3):
        with p.at(r=(0,0,i*tau/3)):
            p.beam((0,14,-33),(0,33,-20),1.45,1.87,J)
            p.beam((0,14,19),(0,33,24),1.53,2.09,J)
            p.beam((0,14,32),(0,33,24),1.1,1.12,T)
            p.box(0,33,3,10.4,1.42,52.93,J,.43)
            for k in range(7):
                p.box(0,33.74,k*7.41-19.41,9.9,.36,7.18,'aero' if k%2==0 else 'spectral',.13)
                p.box(0,32.24,k*7.41-19.41,9.9,.36,7.18,'spectral',.13)
    shelf(p,'Habitat',-104,42,y=30)
    p=Kit()
    for j in range(12):
        with p.at(r=(0,0,j*tau/12)):
            p.box(0,14,0,7.08,5,27.9,'port',.6)
            p.box(0,15,1,6,4.38,21.64,J,.61)
            p.box(0,14,12.2,5.74,4.5,6.45,N,.61,.069)
            p.light(0,14,15.52,4.86,.86,'diode')
            p.box(0,11.48,0,4.59,.42,25.24,'somber',.12)
            if j%3==1:
                p.box(0,19,-2.97,4,4.52,21.42,R,.28)
                for k in range(6):p.box(0,22,k*2.35-9,4.92,3.17,.83,T,.09)
    for z in [-12,-4.7,11.62]:
        p.annulus(0,0,z,18.49,11.16,1.21,R,36,'z')
        p.annulus(0,0,z,18.61,18.3,.62,C,36,'z')
    p.annulus(0,0,13.6,12.16,10.79,.98,X,36,'z')
    shelf(p,'Emitter',-46,16,y=23)

def geology():
    from terrain import fracture
    rng=Random(6665)
    p=Kit()
    for j in range(24):
        with p.at(rng.uniform(-9,9),rng.uniform(-4.5,6),rng.uniform(-9,9),
                  (rng.uniform(-2,2),rng.uniform(-3,3),rng.uniform(-2,2))):
            w=rng.uniform(5,14)
            fracture(p,0,-.4*w,0,w,w*.85,w*.71,('dust','slate','basalt','smoke'),rng,9,3)
    shelf(p,'Mantle',-7,22,y=13)
    p=Kit()
    for k in range(4):
        with p.at(rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-1,1),
                  (rng.uniform(-2,2),rng.uniform(-3,3),rng.uniform(-2,2))):
            p.loft([(-3,0,0,6,6,1.9),(1,0,0,6.7,5,2),(3,1,0,4,3,.98)],'basalt' if k%2 else 'dust',0)
    p.plate(0,0,0,6,4,7,J,.47)
    p.box(0,1,0,7.91,.4,8.97,'cargo',.41)
    p.box(-1,3,0,6.94,.35,9.14,'haze',.38)
    for j in range(5):
        p.cyl(j*1.3-3,3.3,.19,.14,9.79,T,'z',5)
    shelf(p,'Shrapnel',15,17,y=6)
    p=Kit()
    p.plate(0,0,0,14,6.16,8,'port',1.53)
    p.plate(0,2.43,.32,11.78,2.36,8.87,'window',.43)
    p.plate(0,3.89,-.31,13.42,1.04,10,'haze',.26)
    p.light(0,2.59,4.93,9.35,.49,'alert')
    for s,l in sides:
        p.rod((4*s,4,0),(4*s,10,0),.131,R,7)
        p.cyl(4*s,9.96,0,.27,.49,'alert','y',6)
    shelf(p,'Bridge',29,14,y=6)

def foundry():
    # Load-bearing face plate at z=0. The pilot faces it from positive z
    # in local coordinates. Separate ribs sit in the adjoining rock.
    p=Kit()
    p.plate(0,0,-3,22.4,11.5,4.84,'port',.88,.04)
    p.plate(0,0,-.85,17.88,7.76,1.4,N,.54)
    for j in range(9):
        x=(j-4)*1.85
        p.box(x,0,-.19,1.79,7.16,.34,'patina' if j%2 else 'jadeHull',.12)
        for n in [-1,1]:
            p.box(x,n*3.29,0,1.26,.16,.15,'dim',.03)
            p.light(x,n*3.29,.09,.88,.09,Z)
    for s,l in sides:
        with p.at(mirror=s):
            p.box(10,0,-1.04,2.31,9.51,2,T,.31)
            p.plate(11.8,0,-4.26,2.83,11.65,4.3,'oxide',.52,.06)
            for v in [-1,1]:
                p.cyl(10,v*3,-.12,.73,.38,R,'z',12)
                p.cyl(10,v*3,.16,.52,.34,J,'z',10)
                p.light(10,v*3,.35,.52,.29,'sun')
                p.box(4.93,v*4.66,-.98,9.73,1.09,1.46,J,.148)
                p.stripes(5.86,v*4.64,-.227,4.64,.48,12)
                p.rod((11,v*3,-4),(19,v*8,-11),.85,R)
                p.rod((14,v*4.92,-6.5),(19,v*8,-11),1.11,N)
    shelf(p,'Bulkhead',64,61,y=9)
    p=Kit()
    p.box(0,-1.8,0,11.2,3.61,38,J,.53)
    for j in range(-2,3):
        p.box(0,0,j*7.57,5.72,.36,7.45,N,.15)
        p.box(0,.17,j*7.57,1.9,.24,4,'port',.1)
        for s,l in sides:
            p.box(4.07*s,-.4,7.57*j,1.4,1.71,7.28,'port',.12)
            p.box(3.15*s,.21,7.57*j,.44,.87,7.48,R,.07)
            p.box(4.11*s,.48,7.57*j,.86,.21,5.5,'gap')
            p.box(4.11*s,.594,7.57*j,.49,.064,4.93,'sun' if not j else Z)
    shelf(p,'Rails',-15,59,y=4)
    p=Kit()
    for s,l in sides:
        for t in [-1,1]:
            for j in range(6):
                y=j*6
                r=5.25-j*.64
                p.rod((s*r,y,t*r),(s*(r-.64),y+6,t*(r-.64)),.4,'port')
                p.rod((s*r,y,t*r),(-s*(r-.64),y+6,t*(r-.64)),.18,R,6)
                p.rod((s*r,y,t*r),(s*(r-.64),y+6,-t*(r-.64)),.18,N,6)
    for j in [0,2,4,6]:
        r=5.25-j*.64
        p.plate(0,j*6,0,r*2.4,.87,r*2.4,'oxide',.31)
    p.cyl(0,35,0,1.22,22,'milk','y',12,.4)
    for j in range(4):
        p.cyl(0,37+3*j,0,2.19-j*.41,.72,'alert','y',12)
    p.rod((0,43,0),(0,57,0),.34,R,6,.14)
    p.cyl(0,57,0,.42,.75,'alert','y',6)
    shelf(p,'Aerial',-41,66)

def assemble(name):
    for key,props in stock.items():
        if key not in mats:
            mats[key]=material(key,props)
    rainforest()
    canopy()
    hangar()
    skyline()
    weaponry()
    armor()
    orbitals()
    geology()
    foundry()
