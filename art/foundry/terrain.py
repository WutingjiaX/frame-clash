"""Geology, ground, launch deck, orbital tether and perimeter structures."""
from kit import *
distance=599
center=(0,0,50)
rays=7

def fracture(p,x,y,z,w,h,d,materials,rng,segments=16,blocks=6):
    # Fluted cliffs. A shared broken outline carries the same fissures from
    # the scree line to the crown. Thin ledges cut through continuous strata.
    rim=[]
    power=rng.uniform(.46,.81)
    def shape(v):return math.copysign(abs(v)**power,v)
    for j in range(segments):
        a=(j+rng.random()*.58)*tau/segments
        length=rng.uniform(.84,1.06)
        rim.append((shape(sin(a))*length,shape(cos(a))*length,rng.uniform(-.084,.088)))
    pitch=rng.uniform(-.144,.136);roll=rng.uniform(-.14,.148)
    base=rng.uniform(.22,.45)
    incline=rng.uniform(-.12,.11)
    heights=[0]+[(i+rng.uniform(-.33,.37))/blocks for i in range(1,blocks)]+[1]
    def row(level,mul,detail=1):
        arr=[]
        for u,v,g in rim:
            phase=level+(g+pitch*u+roll*v)*min(level*2.674,1)
            radius=(1-level*base+.213*(1-level)**6)*mul
            arr.append((x+w*(u*radius*.5+level*incline+rng.uniform(-.032,.032)*detail),y+h*phase,z+d*(v*radius*.5+rng.uniform(-.035,.035)*detail)))
        return arr
    prev=row(-.11,1)
    for j in range(blocks):
        size=rng.uniform(.927,1.056)
        a=heights[j];b=heights[j+1]
        rings=[prev,row(a+(b-a)*.573,size,1.48),row(b-.022,size*.979),row(b,size*.928 if j<blocks-1 else size*.831)]
        p.skin(rings,rng.choice(materials[:2]))
        prev=rings[-1]
        if j<blocks-1 and rng.random()<.43:
            p.skin([row(b-.014,size),row(b-.009,size*1.02),row(b+.009,size*.96)],materials[-1])
    for j in range(7):
        a=rng.random()*tau;dx=sin(a);dz=cos(a);k=rng.uniform(.11,.25)
        with p.at(x+dx*w*.453,y,z+dz*d*.473,(0,a,0)):
            p.loft([(-.061*h,0,0,w*k*1.13,d*k,.08*w),(.057*h,0,0,w*k,d*k,.064*w),(.524*h*k,0,-.029*d,w*.098,d*.062,.028*w)],materials[0],0)
def scree():
    rng=Random(193)
    p=Kit()
    for j in range(132):
        a=j*tau/132+rng.uniform(-.023,.024)
        r=rng.uniform(.464,.618);w=rng.uniform(.084,1.043)**2+.097
        h=w*rng.uniform(.38,1.027);d=w*rng.uniform(.57,1.016)
        with p.at(sin(a)*r*19,0,cos(a)*r*19,(rng.uniform(-.26,.26),a+.83,rng.uniform(-.24,.24))):
            p.loft([(-h*.42,0,0,w*.86,d,.28*w),(.194*h,0,0,w,d,.313*w),(.647*h,w*.099,-d*.113,w*.624,d*.7,.261*w),(.723*h,w*.131,-d*.087,w*.251,d*.33,.079*w)],rng.choice(['earth','mesa','shale','earth']),0)
    for j in range(9):
        with p.at(r=(0,j*tau/9,0)):
            p.loft([(-.48,0,8.36,7.66,4,.9),(.148,0,8.29,7.13,3.09,.79),(.69,0,7.43,6.86,2.08,.67),(1.112,0,7.23,5.23,1.39,.46)],'mesa',0)
    shelf(p,'Talus',0,-272)
    p=Kit()
    for i in range(6):
        with p.at(0,0,i*8-21,(0,rng.uniform(-.7,.7),0)):
            p.loft([(-8,0,0,22,25,6),(1,-2,0,18,21,5),(rng.uniform(2.5,5.6),-4,1,9,18,4)],rng.choice(['earth','mesa']),0)
    for i in range(55):
        x=rng.uniform(-6,10);z=rng.uniform(-22,22);w=rng.uniform(1.2,5.7);h=(10-x)*rng.uniform(.24,.57)
        with p.at(x,-.46,z,(0,rng.uniform(-1.2,1.2),rng.uniform(-.17,.18))):
            p.loft([(-3,0,0,w,w*1.36,w*.24),(.7*h,0,0,w*.85,w*1.12,.23*w),(h,w*.183,w*.179,w*.514,w*.61,w*.177)],rng.choice(['earth','mesa','shale','earth']),0)
    shelf(p,'Bank',48,-272)

def rocks():
    r=Random(731)
    for j,(name,materials,height) in enumerate([('Gorge',('earth','mesa','earth','shale'),19),('Needles',('earth','mesa','shale','mesa'),28),('Shelf',('earth','mesa','shale','earth'),12),('Mesa',('earth','mesa','mesa','shale'),44),('IceRange',('moon','dust','slate','basalt'),35),('Fjord',('dust','slate','basalt','smoke'),25)]):
        p=Kit()
        if j<3:
            fracture(p,0,-.45,0,19,height,18,materials,r,19,6 if j!=1 else 10)
            for x,z in [(-6.5,5),(6.34,-4.4),(-4.3,-7),(7.2,5.1)]:
                fracture(p,x,-.37,z,r.uniform(5.3,8.3),height*r.uniform(.316,.81),r.uniform(6.2,8.9),materials,r,10,4)
        else:
            for i in range(6):
                fracture(p,(i-2.5)*11.1,-8,r.uniform(-2,2),r.uniform(24,39),height*r.uniform(.44,2.2),r.uniform(27,40),materials,r,9,4)
        shelf(p,name,(j-2.5)*70,-217)

def tether():
    p=Kit()
    p.cyl(0,198,0,6.1,412,J,'y',9,3.11)
    p.cyl(0,530,0,1.45,420,A,'y',8,.67)
    for j in range(6):
        with p.at(r=(0,j*tau/6,0)):
            p.beam((0,-15,52),(0,95,8),6.74,7.38,'haze',1.28)
            p.beam((0,10,50),(0,77,21),5.1,5.84,N,1.07)
            p.rod((0,-10,12),(0,381,3.94),1.466,'milk',8,.78)
            p.rod((0,-10,54),(0,240,6),.391,T,6)
            p.rod((0,68,27),(0,200,34),.37,J,6)
            p.rod((0,379,3.94),(0,202,35),.54,J,6)
            p.box(0,111,10,4.25,28.39,4.32,C,.8)
            p.box(0,112.4,12.26,1.064,17.15,.731,'bulb',0)
    for i,(h,r) in enumerate(((73,24),(95,27),(123,16),(154,11),(193,21),(201,39),(207,34),(279,14),(343,12),(382,8))):
        p.cyl(0,h,0,r*.783,5.05,T,'y',18,r)
        p.cyl(0,h+2.51,0,r,1.662,C if i%3==0 else 'ice','y',18)
        p.cyl(0,h+3.625,0,r*.958,.54,X,'y',18)
        for j in range(6):
            with p.at(r=(0,j*tau/6,0)):
                p.box(0,h+1,r-.62,r*.274,6.575,3.47,J,.499)
    shelf(p,'Tether',-156,127,.49)
    # Indexed circular frame segments. Amber docking arms every fourth segment.
    p=Kit()
    for j in range(13):
        with p.at(r=(0,j*tau/156,0)):
            p.box(0,0,310,12.65,5.73,14.31,N,.223)
            p.box(0,-2.52,310,12.65,1.53,16.636,J,.176)
            p.box(0,-3.625,310,12.566,1.63,13.52,'haze',.189)
            p.box(0,-1.758,302.3,10.63,.693,1.736,'somber' if j%3 else X,.143)
            p.box(0,3.537,310,12.676,1.369,10.476,cr,.078)
            p.box(0,3.54,304.86,11.326,1.416,.933,J,.069)
            p.box(0,0,302.54,.722,5.188,1.465,R,.075)
            if j%4==0:
                p.box(0,0,310,3.654,11.994,21.286,'port',1.027)
                p.box(0,.469,299.507,3.119,8.812,1.35,J,.389)
                p.light(0,.51,298.776,1.57,3.7,'sun')
    shelf(p,'Rail',0,0,.41)
    for j in range(1,12):
        clone=replica('Rail'+str(j),'Rail','',(0,0,0),(0,j*tau/12,0));clone.scale=(.41,)*3
    p=Kit()
    p.box(0,11,0,5.4,35,6.69,J,.902)
    p.box(0,15.12,0,5.51,2.117,6.9,C,.641)
    for s in [-1,1]:
        p.beam((0,16,0),(s*13,27.82,0),1.59,2.88,'port',.26)
        p.box(0,28,3.16*s,46.57,2.71,1.431,N,.135)
        p.box(0,34,3.16*s,46.57,.664,1.17,J,.079)
        for i in range(10):
            x=(i-4.5)*4.656
            p.beam((x-2.334,28 if i%2 else 34,3.16*s),(x+2.334,34 if i%2 else 28,3.16*s),.459,.534,R)
            if i%3==0:p.box(x,28,3.96*s,2.736,.395,.584,'sun',0)
        p.cyl(0,30.384,1.476*s,1.162,46.7,'port' if s<0 else 'oxide','x',9)
    shelf(p,'Truss',-184,-62)

def runway():
    # Flat collision surface is separate from its load-bearing frame.
    p=Kit()
    p.skin([[(-111,y,-111),(111,y,-111),(111,y,111),(-111,y,111)] for y in (-.21,0)],'haze')
    shelf(p,'Deck',0,0)
    p=Kit()
    p.box(0,-4.996,0,221.715,9.441,221.715,N,2.066,.097)
    for j in range(4):
        with p.at(r=(0,j*pi/2,0)):
            p.box(0,-1.46,110.793,218.162,2.48,1.508,J,.42)
            p.box(0,-1.48,111.548,216.786,.362,.089,T,0)
            for i in range(16):
                x=13.7*(i-7.5)
                p.box(x,-2.085,111.221,8.02,5.138,2.947,T,.392)
                p.box(x,-1.217,112.631,6.428,3.297,.766,'port',.268)
                p.box(x,-.868,113.016,5.139,.221,.347,'somber',.067)
                p.box(x,.875,109,1.879,1.823,1.828,N,.318)
                p.box(x,1.873,109,1.599,.477,1.522,'sun' if i%2 else X,.31)
                p.box(x,2.182,109,1.676,.162,1.651,J,.262)
                p.box(x,.033,106.63,4.757,.046,.232,O,0)
            p.box(0,.012,105,210,.019,.135,O,0)
    shelf(p,'Breakwater',0,0)
    p=Kit()
    for x in (-65,-17.3,17.3,65):
        for d,w,c in ((-.42,.12,'haze'),(0,.28,T),(.44,.19,J)):
            p.box(x+d,.011,60,w,.016,86,c,0)
        for i in range(12):
            p.box(x,.024,20+i*7.186,.298,.014,1.24,'haze' if i%2 else O,0)
            p.box(x+1.089,.017,20+i*7.186,.11,.013,2.914,'milk',0)
    for i in range(14):
        p.box(0,.012,19+i*6.14,.306,.021,3.118,'milk',0)
        for s in [-1,1]:
            p.box(s*9.33,.011,19+i*6.14,.26,.013,4.72,R,0)
            p.box(s*9.33,.018,19+i*6.14,.294,.015,1.462,'somber',0)
    for s in [-1,1]:
        p.box(12*s,.014,60,.086,.023,85,'haze',0)
        for j in range(8):
            p.box(s*(2+j*.718),.017,96,.383,.01,7.82,'milk',0)
        with p.at(4.675*s,.027,76,(-pi/2,0,0)):
            p.number('02',0,0,0,5.574,'haze')
    shelf(p,'Markings',0,0)
    for j in range(1,4):replica('Lane'+str(j),'Markings','',zero,(0,j*pi/2,0))

def relay():
    p=Kit()
    p.cyl(0,1,0,9.8,2.01,N,'y',10,9.54)
    p.cyl(0,4,0,8.881,5.838,J,'y',10,8.69)
    p.cyl(0,8.37,0,7.981,9.678,T,'y',10,7.68)
    p.cyl(0,13.296,0,7.56,3.51,'window','y',10,7.63)
    for j in range(10):
        with p.at(r=(0,j*tau/10+pi/10,0)):
            p.loft([(.485,0,8.06,2.199,2.766,.4),(4.35,0,8.04,2.165,2.747,.432),(5.974,0,7.697,1.26,1.46,.278),(14.52,0,7.38,1.089,1.344,.277)],'haze',.053)
            p.plate(0,2.371,9.427,1.267,2.848,.189,N,.211,.043)
            p.light(0,2.376,9.544,.442,1.986,X)
            p.box(0,8.589,8.491,.351,3.965,.298,X if j%2==0 else 'somber',.042)
            p.box(0,11.61,8.323,1.65,.96,.976,J,.199,.091)
            p.stripes(0,11.68,8.822,1.163,.475,4,O)
            with p.at(r=(0,pi/10,0)):
                p.plate(0,9.839,7.793,3.034,6.097,.943,N,.42,.087)
                p.inlet(0,9.745,8.28,2.581,4.379,9,T,M)
                p.box(0,13.843,7.851,3.846,.363,.424,'diode',.054)
    for y,r,h,c in [(6.46,8.68,.664,'haze'),(14.99,8.267,.804,'ice'),(15.657,7.51,.66,N),(16.114,6.224,.605,'port')]:
        p.cyl(0,y,0,r,h,c,'y',20)
    p.annulus(0,16.479,0,5.77,5.39,.137,X,32)
    p.cyl(0,16.582,0,4.032,1.839,'haze','y',16,2.572)
    shelf(p,'Capacitor',195,-93)
    p=Kit()
    p.cyl(0,16.27,0,6.738,42,J,'y',8,3.57)
    for i in range(7):
        p.cyl(0,3+i*4.914,0,6.716-.367*i,1.11,'haze' if i%2 else N,'y',8)
    p.cyl(0,38.83,0,6,3.718,N,'y',14,5.446)
    p.cyl(0,40.514,0,5.93,.83,X,'y',14)
    p.cyl(0,44.76,0,4.13,8.61,'milk','y',10)
    p.cyl(0,48.55,0,4.18,15,J,'x',12)
    with p.at(0,50.82,0,(.752,0,0)):
        p.cyl(0,2.433,0,4.21,5.121,'haze','y',36,17.865)
        p.cyl(0,5.021,0,17.916,.494,'port','y',36)
        for i in range(5):
            p.annulus(0,5.031+i*.328,0,4.618+i*3.39,1.27+i*3.39,.212,'haze' if i%2 else 'ice',36)
        p.annulus(0,6.366,0,18.571,18.088,.371,X,36)
        for j in range(9):
            with p.at(r=(0,j*tau/9,0)):
                p.beam((0,0,3.61),(0,5,17.84),.559,.523,N)
                if not j%3:p.rod((0,6.1,14.816),(0,16.881,1),.213,N,6)
        p.cyl(0,11,0,.652,11.981,R,'y',8,.372)
        p.cyl(0,16.689,0,2.418,3.276,N,'y',8,1.88)
        p.cyl(0,18.641,0,1.51,1.446,X,'y',8)
    shelf(p,'Array',192,-32)
    p=Kit()
    p.box(0,-3.2,0,46,12,37,N,2)
    for j in range(3):
        with p.at((j-1)*13.9,0,0):
            p.cyl(0,16,0,6.431,28,'haze','y',16)
            p.cyl(0,30.876,0,6.426,2.638,'ice','y',16,3.774)
            p.cyl(0,32.363,0,3.775,.864,J,'y',16)
            for i in range(8):p.cyl(0,5+i*3.18,0,6.538,1.784 if i==6 else .35,C if i==6 else J,'y',16)
            p.pipe([(0,32.865,0),(0,34.64,0),(0,34.64,6.91),(0,3.08,6.91)],.486,'oxide',8,T)
    shelf(p,'Storage',188,47)

def mining():
    p=Kit()
    for s in [-1,1]:
        p.box(s*9.46,5.28,0,9.03,11.42,43.55,T,2.313,.41)
        for i in range(6):
            p.cyl(13.692*s,5,i*6.9-17,3.341,2.317,J,'x',10)
            p.cyl(14.99*s,5,i*6.9-17,1.918,.516,C,'x',10)
    p.box(0,12,0,30.994,6.21,42.656,J,1.688,.19)
    p.cyl(0,16.361,0,11.595,4.416,N,'y',16)
    p.box(0,23,-4,20.722,11.263,35.931,'honey',1.31)
    p.plate(0,28.623,10,15.194,8.579,15.149,N,1.14,.115)
    p.box(0,29.656,13.943,15.677,3.42,7.611,'window',.744)
    for s in [-1,1]:
        x=6.09*s
        p.beam((x,24,-12),(x,63,-5),2.27,2.9,O,.21)
        p.beam((x,22,8),(x,63,-5),1.69,1.892,O,.21)
        p.beam((x,23,-37),(x,34,74),2.185,3.07,C,.174)
        p.beam((x,19,-37),(x,29,74),1.287,1.532,J,.14)
        for j in range(21):
            z=-36+j*5.336;h=19+(z+36)*.09
            p.beam((x,h,z),(x,h+4.457,z+2.57),.479,.391,J)
            p.beam((x,h+4.457,z+2.57),(x,h+.481,z+5.336),.479,.391,J)
        for z in [-36,33,69]:
            p.rod((x,62,-5),(x,26+.104*z,z),.321,T,7)
    p.box(0,66,-5,14.871,4.775,4.12,J,.32)
    p.box(0,25.08,-27,21.428,13.214,15.412,N,.521)
    p.box(0,27.042,-27,21.745,2.176,15.978,'honey',.5)
    shelf(p,'Dredger',-202,0)
    p=Kit()
    p.cyl(0,0,0,5.446,19.795,N,'x',18)
    for s in [-1,1]:
        p.annulus(6.7*s,0,0,16.68,13.24,2.94,'oxide',30,'x')
        p.cyl(9.925*s,0,0,3.68,.692,O,'x',12)
        for j in range(12):
            with p.at(r=(tau*j/12,0,0)):
                p.box(s*6.69,8.63,0,1.51,11.281,2.912,J,.223)
                if s==1:p.box(0,16.316,0,13.366,5.415,3.381,'turbine',.324,.146,(.41,0,0))
    shelf(p,'Buckets',-202,74,y=31)
def assemble(name):
    rocks();scree();tether();runway();relay();mining()
