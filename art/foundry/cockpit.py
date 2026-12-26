"""Spherical display and suspended pilot station, seen from the design eye at the origin towards -Z.
Coordinates are metres. The empty sockets locate the live avionics displays.
"""
from kit import Kit, Vector, link, rotation, vec, pi, sin, cos, mats, material

center = (0, .82, 0)
distance = 2.5
rays = 18
rubber, steel, trim, skin = 'gap', 'turbine', 'bare', 'blueiron'


def fastener(p, x, y, z, r=.006):
    p.cyl(x, y, z, r, .003, rubber, 'z', 10)
    p.cyl(x, y, z+.002, r*.74, .003, trim, 'z', 6)
    p.cyl(x, y, z+.004, r*.34, .001, 'tar', 'z', 6)


def annunciator(p, x, y, z, n, pitch, light, size=.003):
    p.plate(x,y,z,n*pitch+.012,size*2+.006,.004,rubber,.003,0)
    for j in range(n):
        c = light if j < n-2 or n < 4 else 'somber'
        p.plate(x+(j-(n-1)*.5)*pitch,y,z+.0025,pitch*.7,size,.002,c,.001,0)


def screens(p, side):
    # The CRT recess, flared visor, captive fasteners and software keys are
    # modelled around the same plane as the in-game display.
    w,h = (.336,.118) if side else (.39,.112)
    x,y,z = side*.437, (-.407 if side else -.406), -.817
    r = (-.265, -side*.227, side*.066)
    ob = link(['Navigation','Ordnance','Power'][side], pos=(x,y,z), angles=r)
    ob.scale = (w, 1, h)
    with p.at(x,y,z,r):
        p.plate(0,-.008,-.037,w+.079,h+.094,.065,'tar',.028,.003)
        p.plate(0,0,-.008,w+.061,h+.063,.025,steel,.021,.002)
        p.plate(0,0,.003,w+.053,h+.054,.009,'tar',.018,.0015)
        p.plate(0,0,.007,w+.028,h+.028,.006,'carbon',.011,.001)
        p.plate(0,0,.010,w+.017,h+.017,.003,'window',.008,0)
        # Leave a live aperture in the bezel.
        p.plate(0,0,.012,w+.009,h+.009,.003,rubber,.006,0)
        ob.location += rotation(r) @ vec((0, 0, .0142))
        for t in (-1,1):
            for v in (-1,1):
                fastener(p,t*(w/2+.018),v*(h/2+.013),.007,.0045)
            for j in range(4):
                a,b=t*(w/2+.02),(j-1.5)*.023
                p.plate(a,b,.01,.012,.019,.012,'frame',.003,.001)
                p.box(a,b,.017,.004,.002,.002,'haze',0)
            p.plate(t*(w/2+.007),0,.015,.002,h-.006,.001,'somber',.001,0)
        # Rolled sun guard and instrument lighting strip.
        top=h/2+.024
        p.plate(0,top,.017,w+.044,.012,.046,'tar',.004,.002)
        p.plate(0,top,.039,w+.021,.004,.003,steel,.001,0)
        for s in (-1,1):
            p.box(s*(w/2-.041),top-.006,.029,.065,.002,.009,'somber',0)
            for j in range(5):
                a = s*(.029+.026*j)
                p.box(a,-h/2-.019,.013,.021,.012,.015,steel,.002,.001)
                p.box(a,-h/2-.019,.021,.008,.0015,.002,'ice',0)
        annunciator(p,0,top-.011,.009,7,.008,'viridian' if side<=0 else 'sun')


def dial(p,side):
    origin=(.656*side,-.387,-.746)
    angles=(-.278,-.43*side,.124*side)
    face=link('Climb' if side<0 else 'Charge',pos=origin,angles=angles)
    face.location+=rotation(angles) @ vec((0,0,.031))
    face.scale=(.105,1,.105)
    with p.at(*origin,angles):
        p.plate(0,0,-.021,.172,.26,.06,skin,.028,.003)
        p.plate(0,0,.008,.155,.247,.009,'tar',.022,.002)
        p.cyl(0,0,.016,.058,.023,rubber,'z',32)
        p.annulus(0,0,.029,.058,.055,.01,steel,40,'z')
        p.annulus(0,0,.032,.055,.053,.004,trim,40,'z')
        for s in (-1,1):
            for j in (-1,1): fastener(p,.061*s,.056*j,.013,.005)
        annunciator(p,0,.075,.015,8,.013,'sun',.006)
        for i in range(-2,3):
            x=.024*i
            p.plate(x,-.084,.019,.019,.025,.014,steel,.003,.001)
            p.plate(x,-.084,.027,.013,.017,.003,'poppy' if i==-2 else 'tar',.002,0)
            p.box(x,-.079,.029,.009,.002,.002,'sun' if i==-2 else 'somber',0)


def marking(p, name, x, y, z, w, h):
    # Empty decal sockets allow the silk-screen and the display fonts to
    # stay sharp after the controls have been moved in the Blender file.
    m=p.matrix.copy()
    if m.to_3x3().determinant()<0:
        for i in range(3): m[i][0]*=-1
    pos=p.matrix @ Vector((x,y,z))
    ob=link('Print'+name,pos=tuple(pos),angles=tuple(m.to_euler('XYZ')))
    ob.scale=(w,1,h)


def rotary(p, x, y, z, r, theta=0):
    with p.at(x,y,z,(0,0,theta)):
        p.cyl(0,0,0,r,.012,rubber,'z',16)
        p.cyl(0,0,.009,r*.89,.012,steel,'z',16)
        p.cyl(0,0,.022,r*.72,.021,'grip','z',12)
        p.cyl(0,0,.033,r*.49,.003,skin,'z',12)
        p.box(0,.32*r,.035,.003,r*.68,.001,'ice',0)


def breaker(p,x,y,z,paint='frame',flip=1):
    p.plate(x,y,z,.033,.056,.013,rubber,.005,.001)
    p.plate(x,y+.016,z+.007,.023,.016,.004,paint,.003,0)
    p.rod((x,y-.009,z+.002),(x,y-.009+.008*flip,z+.031),.004,trim,8)
    p.cyl(x,y-.009+.008*flip,z+.029,.006,.011,'carbon','z',8)


def suspension(p):
    # A cantilevered linear seat. Only the two damper rails tie the pilot
    # carriage to the lower hemisphere. Leave the floor and roof open.
    p.box(0,-.721,-.018,.569,.104,.588,'tar',.039,.007)
    p.plate(0,-.449,.272,.514,.582,.087,steel,.047,.005)
    p.plate(0,-.446,.329,.448,.528,.083,'carbon',.071,.004)
    p.plate(0,-.394,.374,.363,.286,.012,skin,.022,.001)
    for side in (-1,1):
        tag='R' if side>0 else 'L'
        with p.at(mirror=side):
            # Double telescoping struts, hard stops and auxiliary hoses.
            for j in (0,1):
                x=.156+j*.095
                p.rod((x,-.397,.301),(x,-1.96,.761),.047,steel,16)
                p.rod((x,-.942,.459),(x,-1.984,.773),.072,skin,16)
                p.rod((x,-.914,.45),(x,-.99,.47),.077,'honey' if j else 'turbine',16)
                p.rod((x,-1.76,.702),(x,-1.969,.765),.095,'tar',16)
                for k in range(8):
                    y=-.58-k*.029;z=.301-(y+.397)*.294
                    p.cyl(x,y,z,.06,.016,'grip','y',14)
            p.box(.205,-1.922,.758,.291,.196,.378,'frame',.036,.006)
            p.pipe([(.281,-.27,.239),(.362,-.391,.266),(.365,-.659,.201),
                    (.313,-.892,.286),(.293,-1.274,.536)],.017,'grip',12,steel)
            # A short curved shell behind each arm terminates below the
            # pilot's shoulders. The side displays pivot off the same beam.
            p.box(.373,-.647,-.191,.179,.154,.917,skin,.049,.006)
            p.box(.389,-.502,.081,.128,.263,.172,'frame',.025,.003)
            p.box(.371,-.341,.153,.133,.209,.109,'carbon',.021,.003)
            p.cyl(.364,-.329,.217,.051,.039,steel,'x',16)
            p.rod((.296,-.679,-.32),(.451,-.49,-.79),.041,steel,12)
            p.rod((.445,-.579,-.614),(.659,-.471,-.766),.038,skin,12)
            p.beam((.268,-.693,-.16),(.19,-1.047,-.782),.071,.081,steel,.008)
            p.pipe([(.273,-.634,-.283),(.269,-.782,-.442),(.25,-1.008,-.73)],.012,'tar',10)
            # Service tray and telltales seen when looking to the sides.
            with p.at(.57,-.346,-.114,(-1.25,-.19,.112)):
                p.plate(0,0,0,.166,.415,.054,skin,.028,.003)
                p.plate(0,0,.031,.152,.395,.014,'carbon',.019,.002)
                marking(p,tag+'Safe',0,.163,.042,.122,.014)
                for j in range(3):
                    for k in (-1,1):
                        breaker(p,k*.034,.109-.062*j,.04,'cargo' if not j else 'somber',k)
                rotary(p,0,-.095,.041,.038,.73*side)
                annunciator(p,0,-.165,.043,9,.013,'viridian' if side<0 else 'sun',.006)
    # Screen samples come from an independent world pass. Keep the complete
    # display surface in the .blend for editors, including the lower pole.
    display=Kit()
    display.globe(0,0,0,2.18,2.18,2.18,'glass',96,48)
    display.finish('Panorama',pos=(0,-.14,0))


def console(p):
    # Throttle and flight controls sit within an arm's reach, in front of
    # the rack-mounted displays. A separate bay under each hand holds fuses.
    p.plate(0,-.538,-.886,1.189,.156,.095,skin,.03,.005)
    p.plate(0,-.688,-.826,.496,.475,.124,steel,.029,.004)
    p.plate(0,-.579,-.745,.467,.18,.048,'carbon',.024,.004)
    p.plate(0,-.583,-.711,.404,.137,.026,'tar',.017,.002)
    marking(p,'Breaker',0,-.532,-.694,.372,.019)
    marking(p,'Power',0,-.711,-.718,.36,.026)
    for j in range(8):
        x=(j-3.5)*.045
        breaker(p,x,-.57,-.693,'sun' if j in (1,5) else 'somber',1 if j%3 else -1)
        p.box(x,-.62,-.697,.026,.004,.004,'haze',0)
    p.plate(0,-.795,-.779,.421,.19,.118,'frame',.028,.005)
    for i in (-1,1):
        with p.at(mirror=i):
            p.plate(.404,-.656,-.814,.338,.389,.137,'carbon',.035,.003)
            p.box(.39,-.602,-.282,.306,.219,.855,'tar',.049,.008)
            p.box(.417,-.48,-.283,.35,.13,.806,'frame',.038,.006)
            p.box(.486,-.402,-.284,.157,.133,.745,'turbine',.024,.006)
            p.box(.486,-.336,-.284,.14,.027,.716,'tar',.017,.002)
            with p.at(.478,-.321,-.283,(-pi/2,0,0)):
                p.plate(.003,0,0,.122,.676,.019,'carbon',.012,.002)
                marking(p,('R' if i>0 else 'L')+'Tray',0,.075,.011,.109,.022)
                for k in range(3):
                    rotary(p,0,.266-.082*k,.012,.031,-k*.96)
                for j in range(5):
                    for k in (-1,1):breaker(p,k*.026,.023-.074*j,.011,'sun' if j==0 else 'somber',k)
            p.cyl(.357,-.536,-.349,.117,.083,rubber,'y',24)
            p.annulus(.357,-.496,-.349,.108,.083,.017,steel,24)
            for k in range(8):
                r=k*pi/4
                fastener(p,.357+.092*cos(r),-.499,-.349+.092*sin(r),.005)
            # Heel plates and ribbed footwells.
            with p.at(.176,-.974,-.712,(-.406,-.08,0)):
                p.plate(0,0,0,.247,.338,.078,'tar',.027,.005)
                p.plate(0,0,.042,.185,.274,.043,steel,.019,.003)
                for k in range(9):p.plate(0,.103-k*.025,.067,.145,.013,.024,'grip',.003,.001)
    for i in (-1,0,1):
        x=.113*i
        rotary(p,x,-.77,-.713,.038,.56*i)
        annunciator(p,x,-.835,-.714,4,.017,'viridian')
    p.pipe([(-.078,-.514,-.705),(-.062,-.489,-.651),(.062,-.489,-.651),(.078,-.514,-.705)],.011,'cargo',12,steel)

def digit(p, joints, base, paint):
    for k,(a,b) in enumerate(zip(joints,joints[1:])):
        radius=base*(1-.055*k)
        p.rod(a,b,radius,paint,10,radius*.947)
        p.globe(*b,radius*.95,radius*.95,radius*.95,paint,10,5)
        if k in (1,2):
            end=tuple(.72*x+.28*y for x,y in zip(a,b))
            p.rod(a,end,radius*1.035,'grip',10)


def controls(side):
    # Control pivot, glove and grip form a single rigid link. The sleeve is
    # solved from the seated elbow to a cuff socket after the grip rotates.
    tag='R' if side>0 else 'L'
    p=Kit(side)
    p.cyl(0,.045,0,.034,.145,steel,'y',16,.029)
    for i in range(5):
        r=.077-.0078*i
        p.cyl(0,.052+i*.013,0,r,.016,'grip','y',24,r-.013)
        p.cyl(0,.053+i*.013,0,r-.009,.009,'carbon','y',24)
    p.cyl(0,.119,0,.034,.034,steel,'y',16)
    p.cyl(0,.12,0,.035,.012,'honey','y',16)
    p.shell([(.13,0,0,.04,.036),(.151,0,0,.047,.035),(.208,0,-.002,.029,.031),
             (.262,0,.008,.033,.031),(.28,0,.008,.038,.034)],'grip',16,.72)
    p.shell([(.238,-.006,.004,.035,.033),(.266,-.006,0,.056,.055),
             (.315,-.006,-.013,.066,.047),(.337,-.007,-.014,.05,.042),
             (.343,-.01,-.014,.037,.034)],'tar',16,.56)
    with p.at(-.006,.318,.041,(-.45,-.19,.04)):
        p.plate(0,0,-.009,.116,.077,.022,steel,.017,.002)
        p.plate(0,0,.003,.107,.069,.011,'frame',.015,.001)
        # Hat switch, fire control, check lamp and tactile thumb rest.
        p.cyl(.022,.005,.013,.023,.016,rubber,'z',16)
        p.cyl(.022,.005,.022,.016,.015,'grip' if side<0 else 'lacquer','z',12)
        p.cyl(.022,.005,.03,.013,.006,'steel' if side<0 else 'poppy','z',12)
        if side<0:
            for a in (0,pi/2):p.box(.022,.005,.034,.026,.006,.004,'grip',.001,0,(0,0,a))
        p.cyl(-.024,.009,.015,.013,.017,'tar','z',12)
        p.cyl(-.024,.009,.026,.009,.009,'honey','z',10)
        annunciator(p,-.012,-.018,.011,4,.008,'viridian' if side<0 else 'sun')
        for s in (-1,1):fastener(p,.047*s,-.021,.009,.003)
    p.plate(0,.212,-.043,.04,.068,.019,'cargo',.008,.002)
    # Gloved palm on the outboard side. Thumb curls inward to the switch.
    p.shell([(.107,.013,.084,.023,.023),(.137,.017,.077,.045,.04),
             (.167,.026,.065,.051,.044),(.218,.034,.046,.049,.064),
             (.25,.039,.037,.04,.045),(.266,.032,.045,.024,.029)],'leather',16,.79)
    with p.at(.045,.194,.103,(.224,.478,.23)):
        p.plate(0,0,0,.077,.085,.019,'grip',.016,.002)
        p.plate(0,.002,.012,.066,.066,.012,'cuff',.014,.002)
        p.box(.009,.014,.019,.037,.003,.002,'haze',0)
        p.box(.016,.006,.019,.023,.003,.002,'haze',0)
    for j in range(4):
        y=.24-j*.023
        r=[.014,.014,.013,.0115][j]
        digit(p,[(.059,y,.047),(.06,y+.004,.007),(.043,y+.003,-.033),
                 (.009,y-.001,-.049),(-.018,y-.003,-.034)],r,'leather')
        p.globe(.067,y+.003,.016,r*.81,r*.71,r*1.31,'grip',10,6,.78)
    digit(p,[(.006,.183,.095),(-.02,.219,.085),(-.044,.246,.065),
             (-.043,.263,.064),(-.033,.28,.063)],.021,'leather')
    p.globe(-.044,.253,.078,.012,.021,.009,'grip',10,6)
    with p.at(.017,.149,.083,(-.656,0,.15)):
        p.cyl(0,0,0,.055,.063,'grip','y',18)
        p.cyl(0,-.017,0,.059,.026,'cuff','y',18)
        p.cyl(0,-.009,0,.06,.004,'haze','y',18)
        p.plate(-.014,-.011,.054,.042,.029,.011,steel,.005,.001)
        p.plate(-.014,-.011,.061,.032,.018,.006,'carbon',.004,0)
        p.box(-.014,-.011,.065,.019,.006,.003,'mint',0)
    for v in p.verts:
        v.x*=.87
        v.y*=.78
    p.finish('Stick'+tag,pos=(side*.357,-.536,-.349))
    link('Wrist'+tag,'Stick'+tag,(side*.01479,.136,.08112))


def flight_suit():
    # Boots, lap restraints, ejection cushion and pressure-suit knees travel
    # with the seat carriage. Each sleeve telescopes between elbow and grip.
    s=Kit()
    s.box(0,-.678,-.039,.522,.139,.478,'grip',.058,.008)
    s.box(0,-.424,.188,.525,.478,.145,'tar',.045,.012)
    s.plate(0,-.47,.097,.394,.443,.139,'cloth',.056,.009)
    for side in (-1,1):
        tag='R' if side>0 else 'L'
        with s.at(mirror=side):
            with s.at(.143,-.578,-.224,(-1.324,-.093,0)):
                s.shell([(-.226,0,0,.087,.074),(-.17,0,0,.115,.113),
                         (.036,0,0,.106,.105),(.179,0,.003,.092,.091),
                         (.217,0,0,.081,.085),(.255,0,0,.058,.064)],'cloth',18,.84)
                for k in range(4):
                    y=.047+.022*k
                    with s.at(0,y,0,(.074*cos(k*1.7),0,.08*sin(k*2.76))):
                        s.cyl(0,0,0,.107-k*.003,.028,'cloth','y',18,.096-k*.003)
                s.cyl(0,-.048,0,.113,.061,'grip','y',20,.109)
                s.cyl(0,-.048,0,.114,.046,'webbing','y',20,.11)
                s.plate(0,-.048,.109,.092,.063,.012,steel,.009,.002)
                s.plate(0,-.048,.116,.078,.048,.009,'grip',.006,.001)
                s.box(0,-.048,.122,.051,.012,.004,'cargo',0)
            with s.at(.162,-.513,-.443,(-.39,.15,-.08)):
                s.globe(0,0,0,.103,.115,.099,'cloth',16,12,.85)
                s.plate(0,.032,.054,.17,.17,.086,'grip',.041,.005)
                s.plate(0,.037,.1,.144,.153,.026,'cuff',.034,.004)
                s.plate(0,.038,.116,.107,.093,.011,'tar',.016,.002)
                for k in range(4):
                    s.plate(0,.061-k*.017,.124,.078-.007*k,.005,.005,'grip',.001,0)
                for j in (-1,1):fastener(s,j*.039,-.024,.112,.006)
            s.rod((.166,-.51,-.45),(.154,-.975,-.558),.086,'cloth',18,.058)
            s.rod((.155,-.86,-.534),(.155,-1.026,-.586),.078,'grip',14,.075)
            s.box(.157,-1.013,-.616,.15,.128,.234,'leather',.034,.006)
            s.rod((.195,-.186,.045),(.302,-.426,-.023),.087,'cloth',18,.068)
            s.globe(.302,-.426,-.023,.073,.078,.078,'grip',16,9)
            s.plate(.208,-.361,.035,.069,.331,.077,'webbing',.015,.004)
            s.plate(.208,-.318,.074,.053,.106,.047,'frame',.009,.002)
    s.finish('Suit')
    for side,tag in ((-1,'L'),(1,'R')):
        link('Elbow'+tag,'Suit',pos=(side*.302,-.426,-.023))
    p=Kit()
    p.shell([(0,0,0,.053,.055),(.049,0,0,.073,.074),(.167,0,0,.066,.065),
             (.252,0,0,.052,.053),(.304,0,0,.051,.051)],'cloth',16,.91)
    for i in range(6):
        with p.at(0,.079+.026*i,0,(.076*cos(i*2.07),0,.116*sin(i*1.81))):
            p.cyl(0,0,0,.075-.00315*i,.034,'cloth','y',16,.066-.003*i)
    p.cyl(0,.259,0,.06,.035,'webbing','y',18)
    p.cyl(0,.28,0,.055,.017,steel,'y',18)
    p.cyl(0,.298,0,.057,.029,'grip','y',18)
    p.finish('Sleeve')


def pull_loop(p):
    # The emergency pull sits under the port pod and swings on a steel pin.
    pivot=(-.544,-.543,-.634)
    with p.at(*pivot):
        p.plate(0,.041,-.036,.108,.068,.109,'frame',.009,.003)
        p.plate(0,.041,.021,.098,.043,.008,'tar',.006,.001)
        for i in (-1,1):
            fastener(p,.036*i,.042,.026,.006)
            p.plate(.024*i,.01,0,.012,.048,.034,steel,.006,.002)
        p.cyl(0,0,0,.009,.072,trim,'x',14)
        p.stripes(0,.043,.028,.045,.011,5,'honey')
    r=Kit()
    r.cyl(0,0,0,.012,.035,rubber,'x',16)
    r.plate(0,-.029,0,.032,.045,.009,'webbing',.003,.001)
    r.plate(0,-.027,.004,.019,.018,.002,'oxide',.003,0)
    r.plate(0,-.047,0,.046,.016,.018,steel,.004,.001)
    r.pipe([(-.017,-.052,0),(-.032,-.073,0),(-.032,-.106,0),(-.024,-.115,0),
            (.024,-.115,0),(.032,-.106,0),(.032,-.073,0),(.017,-.052,0)],.006,'cargo',12)
    r.cyl(0,-.115,0,.008,.048,rubber,'x',12)
    for i in (-1,0,1):r.cyl(.012*i,-.115,0,.0084,.006,'honey','x',14)
    r.finish('Release',pos=pivot)


def assemble(name):
    for paint,params in {'cloth':('3f4f50',.87,.017),'leather':('353939',.67,.09),
                         'grip':('151a1c',.78,.05),'webbing':('686351',.91,.038),
                         'cuff':('59656c',.44,.31)}.items():
        mats[paint]=material(paint,params)
    p=Kit()
    suspension(p)
    pull_loop(p)
    console(p)
    for side in (-1,1):
        dial(p,side)
        controls(side)
    for side in (-1,0,1): screens(p,side)
    p.finish('FlightDeck')
    flight_suit()
