"""MX field kit. Front +Z, 1 m. Four articulated links per unit, local muzzle.
The mesh at the bottom of each unit is a field coupling, never a rigid shoulder
peg. It leaves room for a shield arm, a moving pack, or a non-humanoid chassis.
"""
from kit import *
rays=18
center=(0,0,.2)
distance=15
# enamel, trim, lamp, depth of the moving injector
styles={
    'A':('blueiron','honey','sun',1.43),
    'B':('porcelain','cargo','sun',.98),
    'C':('carbon','poppy','alert',1.94),
    'D':('royal','ice','diode',1.31),
    'E':('olive','honey','sun',.73),
    'F':('indigo','lilac','plasma',.78),
    'G':('snow','titanium','bulb',1.23),
    'H':('haze','aero','beacon',.75),
    'I':('navy','cobalt','cold',.92),
    'J':('tar','peacock','viridian',.89),
    'K':('port','ice','beacon',1.02),
    'L':('snow','patina','lens',.83),
    'M':('plum','lacquer','orchid',1.59),
    'N':('blueiron','honey','lens',.96),
    'O':('jade','haze','viridian',.77),
    'P':('royal','ice','diode',.88),
    'Q':('olive','cargo','sun',.92),
    'R':('carbon','poppy','alert',1.46),
    'S':('snow','blueiron','cold',.84),
    'T':('navy','honey','lens',1.24),
    'U':('porcelain','cobalt','beacon',1.57),
    'V':('blueiron','cargo','sun',1.12),
    'W':('jade','ice','viridian',1.08),
    'X':('plum','lilac','orchid',.97),
    'Y':('snow','patina','viridian',.91),
    'Z':('tar','poppy','alert',1.29)
}

def chassis(u,paint,trim,light):
    p=Kit()
    p.plate(0,0,-.31,.75,.69,1.14,T,.16,.019)
    p.plate(0,0,-.49,.86,.79,.49,paint,.17,.021)
    p.plate(0,0,-.723,.81,.765,.108,M,.158,.008)
    p.plate(0,0,-.809,.737,.697,.176,N,.12,.012)
    p.nozzle(0,0,-.947,.291,light,16,'-z')
    p.annulus(0,0,-.973,.243,.215,.025,light,18,'z')
    p.box(0,-.374,-.341,.486,.128,.557,N,.046,.011)
    p.cyl(0,-.423,-.31,.227,.101,J,'y',12)
    p.annulus(0,-.48,-.31,.194,.13,.045,trim,16)
    p.cyl(0,-.49,-.31,.104,.042,light,'y',12)
    for s in [-1,1]:
        with p.at(mirror=s):
            p.flank([(-.842,.067),(-.571,.334),(-.098,.321),(.181,.16),(.181,-.151),(-.27,-.278),(-.718,-.149)],.367,.19,paint,.013)
            p.flank([(-.73,.042),(-.527,.237),(-.274,.231),(-.44,.073)],.459,.027,trim,.003)
            for j in range(3):
                p.box(.465,-.063,-.58+j*.095,.026,.134,.042,G,.005,0,(-.27,0,0))
            p.cyl(.455,.04,-.087,.154,.1,T,'x',12)
            p.cyl(.506,.04,-.087,.124,.03,K,'x',12)
            p.bolt(.526,.04,-.087,.073,'x')
            p.rod((.294,-.249,-.722),(.294,-.249,.222),.069,F,10)
            p.cyl(.294,-.249,.125,.057,.164,trim,'z',10)
            p.box(.206,.385,-.421,.09,.079,.458,N,.02)
            p.box(.206,.429,-.479,.062,.014,.255,light,.009)
            p.rod((.253,.227,-.741),(.253,.227,-.886),.032,K,8)
    # Zeiss-style rangefinder and laser-etched batch number
    p.box(0,.418,-.31,.28,.147,.516,paint,.034,.012)
    p.light(0,.412,-.055,.131,.055,light)
    with p.at(0,.495,-.407,(-pi/2,0,0)):
        p.number('%02d'%(ord(u)-64),0,0,0,.122,'label' if paint not in (W,P) else N)
    p.cyl(0,0,.21,.347,.249,M,'z',16)
    p.cyl(0,0,.265,.356,.103,D,'z',16)
    p.annulus(0,0,.323,.326,.268,.039,trim,16,'z')
    if u in 'ACDM':
        p.cyl(0,0,.15,.403,.128,paint,'z',12)
        for s in [-1,1]:
            p.cyl(.22*s,.26,.31,.046,.467,K,'z',8)
            p.cyl(.22*s,.26,.17,.068,.23,trim,'z',8)
    elif u in 'EFHO':
        p.annulus(0,0,-.16,.49,.414,.21,trim,20,'z')
        for j in range(8):
            with p.at(r=(0,0,j*pi/4)):
                p.box(0,.465,-.144,.114,.079,.238,paint,.015)
    return p

def cartridge(u,paint,trim,light,mz):
    p=Kit()
    p.cyl(0,0,.062,.25,.651,F,'z',16)
    p.cyl(0,0,.323,.241,.133,light,'z',16)
    if u in 'PX': # flywheel impeller / forward arc cage
        p.cyl(0,0,.48,.261,.4,M,'z',16)
        p.cyl(0,0,.67,.194,.27,light,'z',12)
        for j in range(2):
            p.annulus(0,0,.428+j*.26,.472,.37,.134,paint,24,'z')
            p.annulus(0,0,.498+j*.26,.443,.399,.027,trim,24,'z')
        for j in range(8 if u=='P' else 4):
            with p.at(r=(0,0,j*tau/(8 if u=='P' else 4))):
                p.box(0,.407,.556,.116,.099,.285,K,.02)
                if u=='P':
                    p.box(.052,.277,.771,.098,.27,.072,trim,.01,0,(0,0,-.42))
                else:
                    p.box(0,.416,.82,.144,.133,.28,trim,.022)
                    p.box(0,.416,.956,.084,.08,.058,light,.008)
        p.cyl(0,0,.821,.133,.076,paint,'z',8)
    elif u in 'QWY': # stacked magazine / twin accumulators / medic
        p.plate(0,0,.439,.891,.707,.42,paint,.114,.018)
        for s in [-1,1]:
            if u=='Q':
                for y in [-.199,0,.199]:
                    p.plate(.201*s,y,.731,.345,.163,.392,M,.038,.008)
                    p.box(.201*s,y,.914,.26,.107,.071,trim,.009)
            if u=='W':
                p.cyl(.218*s,0,.718,.194,.617,light,'z',12)
                for j in range(3):
                    p.annulus(.218*s,0,.67+j*.153,.223,.181,.081,trim if j==2 else M,12,'z')
                p.cyl(.218*s,0,1.032,.136,.056,K,'z',10)
            if u=='Y':
                p.plate(.31*s,0,.726,.237,.758,.374,trim,.08,.014)
                p.box(.315*s,0,.912,.117,.45,.045,light,.012)
        if u=='Y':
            p.plate(0,0,.718,.49,.549,.31,M,.098,.013)
            for w,h in [(.398,.122),(.122,.41)]:
                p.box(0,0,.887,w,h,.066 if w>h else .071,light,.008)
    elif u=='R': # split carbide edges
        for s in [-1,1]:
            p.flank([(.27,-.204),(.75,-.147),(1.45,.021),(.77,.229),(.267,.189)],s*.17,.144,paint,.009)
            p.flank([(.643,.134),(1.454,.02),(.77,.244)],s*.17,.162,trim,.006)
            p.box(s*.17,0,.65,.153,.034,.464,light,.005)
    elif u=='S':
        for i in range(3):
            p.plate(0,0,.391+i*.177,1.061-i*.16,.854-i*.103,.2,trim,.172,.014)
            p.plate(0,0,.481+i*.177,1.002-i*.16,.787-i*.103,.075,paint,.142,.01)
        p.plate(0,0,.882,.343,.31,.056,M,.101,.009)
        p.box(0,0,.915,.253,.042,.033,light,.005)
    elif u in 'TV': # telephoto rangefinder / point defence cassette
        p.cyl(0,0,.58,.38,.573,paint,'z',16)
        p.cyl(0,0,.841,.412,.094,trim,'z',16)
        if u=='T':
            p.cyl(0,0,1,.332,.357,M,'z',20)
            p.annulus(0,0,1.153,.359,.275,.163,trim,20,'z')
            p.cyl(0,0,1.177,.262,.048,light,'z',20)
            for s in [-1,1]:
                p.cyl(s*.355,.191,.688,.092,.549,trim,'z',10)
        else:
            for j in range(6):
                with p.at(r=(0,0,j*tau/6)):
                    p.annulus(0,.235,.968,.1,.063,.312,K,10,'z')
                    p.cyl(0,.235,1.012,.059,.117,light,'z',10)
    elif u in 'UZ': # linked guns / short range turret
        p.plate(0,0,.468,.74,.571,.403,paint,.11,.014)
        for x in ([-.221,.221] if u=='U' else [0]):
            r=.126 if u=='U' else .21
            p.cyl(x,0,(.52+mz)/2,r,mz-.52,K,'z',12)
            for z in [.743,mz-.17]:
                p.cyl(x,0,z,r+.041,.168,trim,'z',12)
            p.annulus(x,0,mz-.012,r+.022,r*.68,.053,M,12,'z')
            p.cyl(x,0,mz+.011,r*.66,.019,light,'z',12)
        p.box(0,.274,.647,.303,.137,.52,paint,.033)
        p.box(0,.277,.914,.219,.079,.032,light,.009)
    elif u=='A': # cable drum and three folding barbs
        p.cyl(0,0,.681,.126,.78,K,'z',12)
        for i in range(6):
            p.cyl(0,0,.411+i*.062,.233,.041,trim if i in (0,5) else J,'z',14)
        p.cyl(0,0,.939,.219,.279,N,'z',12)
        p.cyl(0,0,1.242,.174,.38,K,'z',8,.004)
        for i in range(3):
            with p.at(r=(0,0,i*tau/3)):
                p.flank([(.717,.421),(.916,.138),(1.36,.046),(1.138,.248)],0,.103,trim,.007)
                p.flank([(.793,.384),(1.263,.17),(.976,.24)],0,.114,M,.002)
                p.cyl(0,.212,1.026,.065,.14,J,'x',10)
    elif u in 'BK': # six exposed missile wells, or a four-tube chaff dispenser
        h=.688 if u=='B' else .84
        p.plate(0,0,.47,1.082,h,.68,paint,.096,.018)
        p.plate(0,0,.77,1.11,h+.027,.127,M,.119,.007)
        p.plate(0,0,.854,1.038,h-.048,.043,T,.114)
        for x in ([-.31,0,.31] if u=='B' else [-.237,.237]):
            for s in [-1,1]:
                y=s*(.15 if u=='B' else .174)
                p.annulus(x,y,.886,.145,.111,.126,R,12,'z')
                if u=='B':
                    p.cyl(x,y,.924,.086,.132,trim,'z',10,.031)
                    p.cyl(x,y,.987,.028,.018,light,'z',8)
                else:
                    p.cyl(x,y,.939,.099,.153,J,'z',12,.071)
                    for k in [-.056,0,.056]:p.box(x+k,y,.999,.018,.072,.048,light,.004)
        p.stripes(0,h*.5+.019,.813,.66,.051,8,trim)
    elif u=='C': # long open rail, recessed thermal slot
        p.cyl(0,0,.927,.134,1.326,J,'z',16)
        for i in range(8):
            p.cyl(0,0,.41+i*.102,.221,.057,trim if i%3==0 else N,'z',12)
        for s in [-1,1]:
            with p.at(mirror=s):
                p.flank([(.354,-.163),(1.729,-.192),(1.928,.041),(1.764,.14),(.812,.217),(.565,.14)],.202,.126,paint,.011)
                p.flank([(.561,.108),(1.849,.017),(1.724,-.071),(.826,-.032)],.271,.024,trim,.005)
                p.box(.287,.051,1.123,.019,.024,1.02,light,.004)
        p.cyl(0,0,1.636,.19,.282,N,'z',16)
        p.annulus(0,0,1.788,.193,.131,.126,M,16,'z')
        p.annulus(0,0,1.833,.129,.078,.026,light,16,'z')
    elif u=='D': # corona discharge poles
        p.globe(0,0,.414,.342,.342,.322,M,14,8)
        for j in range(3):
            with p.at(r=(0,0,j*tau/3)):
                p.rod((0,.163,.412),(0,.315,.96),.122,paint,12,.067)
                for k in range(4):p.cyl(0,.298,.803+.075*k,.123,.035,K,'z',12)
                p.cyl(0,.302,1.093,.083,.318,trim,'z',10,.034)
                p.globe(0,.302,1.233,.086,.086,.086,light,10,6)
        p.cyl(0,0,.911,.063,.54,light,'z',10,.034)
    elif u in 'EFHJNO':
        if u=='E': # depth charge
            p.cyl(0,0,.483,.43,.286,paint,'z',12)
            for j in range(6):
                with p.at(r=(0,0,j*pi/3)):
                    p.box(0,.437,.431,.243,.144,.378,T,.05,.008)
                    p.box(0,.48,.521,.174,.078,.18,trim,.028)
                    p.cyl(0,.32,.623,.032,.129,light,'z',8)
            p.annulus(0,0,.639,.265,.158,.06,M,16,'z')
            p.globe(0,0,.59,.159,.159,.14,'alert',12,6)
        elif u=='F': # singularity with offset coils
            p.globe(0,0,.481,.285,.285,.285,I,24,12)
            for j in range(3):
                with p.at(0,0,.522,(0,.46*(-1)**j,pi*j/3)):
                    r=.433+.102*j
                    p.annulus(0,0,0,r,r-.057,.117,trim if j==1 else paint,24,'z')
                    p.annulus(0,0,.075,r-.004,r-.034,.019,light,24,'z')
            p.annulus(0,0,.69,.227,.177,.053,light,24,'z')
        elif u=='H':
            for i in range(4):
                r=.291+.135*i
                p.annulus(0,0,.288+.10*i,r,r-.092,.213,paint if i%2 else trim,24,'z')
                p.annulus(0,0,.399+.10*i,r-.013,r-.049,.023,light,24,'z')
            p.nozzle(0,0,.472,.231,light)
        elif u=='J':
            for i in [0,1]:
                with p.at(0,0,.462+i*.174,(0,0,pi*i)):
                    p.annulus(0,0,0,.556,.376,.188,paint,20,'z',-.1,4.4)
                    p.annulus(0,0,.102,.48,.421,.026,light,20,'z',.15,4.31)
                    p.box(.49,0,0,.202,.236,.214,trim,.042,.011)
            p.cyl(0,0,.619,.163,.482,trim,'z',6,.019)
        elif u=='N':
            for i in range(12):
                with p.at(r=(0,0,tau*i/12)):
                    p.box(0,.314,.545,.183,.392,.102,K,.023,0,(.04,.64,.31))
            p.annulus(0,0,.527,.521,.449,.39,paint,24,'z')
            p.annulus(0,0,.731,.526,.484,.092,trim,24,'z')
            p.annulus(0,0,.691,.447,.421,.064,light,24,'z')
            p.cyl(0,0,.661,.169,.417,J,'z',12,.081)
            p.cyl(0,0,.878,.074,.135,light,'z',10,.006)
        else:
            p.globe(0,0,.286,.541,.541,.444,paint,14,8)
            for i in range(6):
                with p.at(r=(0,0,i*pi/3)):
                    p.flank([(.212,.408),(.556,.207),(.69,.231),(.55,.477),(.231,.596)],0,.303,trim,.017)
                    p.box(0,.546,.348,.18,.061,.207,paint,.018,.0,(.42,0,0))
            p.cyl(0,0,.719,.13,.081,light,'z',8)
    elif u=='G':
        p.cyl(0,0,.691,.233,.71,trim,'z',10,.081)
        p.globe(0,0,1.079,.112,.112,.155,light,14,8)
        for j in range(4):
            with p.at(r=(0,0,j*pi/2)):
                p.flank([(.178,.214),(.629,.527),(1.082,.367),(.696,.356),(.376,.131)],0,.129,paint,.012)
                p.flank([(.526,.347),(.73,.449),(1,.401),(.748,.405)],0,.145,trim,.003)
        p.annulus(0,0,.77,.549,.479,.083,trim,20,'z')
        p.annulus(0,0,.815,.531,.514,.024,light,20,'z')
    elif u=='I':
        p.cyl(0,0,.499,.535,.301,trim,'z',6,.47)
        p.cyl(0,0,.724,.441,.163,'window','z',6,.288)
        p.cyl(0,0,.855,.26,.117,S,'z',6,.054)
        for j in range(6):
            with p.at(r=(0,0,j*pi/3)):
                p.panel([(-.242,.411),(.221,.429),(.337,.581),(-.31,.61)],.618,.084,paint,.008)
                p.box(0,.552,.672,.473,.036,.024,light,.004)
    elif u=='L':
        p.plate(0,0,.413,.84,.816,.559,paint,.191,.019)
        p.plate(0,0,.714,.748,.717,.102,trim,.132,.008)
        for i in range(2):
            with p.at(r=(0,0,i*pi/2)):
                p.plate(0,0,.788,.565,.161,.063,light,.022,.003)
                for s in [-1,1]:
                    p.cyl(0,.464*s,.276,.103,.73,trim,'z',10)
                    p.cyl(0,.464*s,.332,.108,.394,'mint','z',10)
                    p.cyl(0,.464*s,.651,.073,.079,light,'z',10)
    elif u=='M':
        p.plate(0,0,.533,.406,.311,.728,T,.06)
        for s in [-1,1]:
            with p.at(mirror=s):
                p.flat([(.021,.514),(.254,.411),(.332,1.209),(.083,1.61)],0,.131,K,.015)
                p.flat([(.013,.591),(.179,.75),(.198,1.203),(.072,1.548)],0,.148,trim,.006)
                p.flat([(.076,.828),(.107,.875),(.118,1.312),(.07,1.41)],0,.161,light,.003)
    return p

def vane(u,s,paint,trim,light):
    p=Kit()
    with p.at(mirror=s):
        # Local origin is the visible cylindrical hinge.
        p.cyl(.044,0,0,.154,.115,paint,'x',12)
        p.cyl(.108,0,0,.109,.042,J,'x',12)
        p.cyl(.142,0,0,.073,.039,trim,'x',8)
        p.bolt(.167,0,0,.052,'x')
        if u in 'ACM':
            d={'A':.744,'C':1.357,'M':1.101}[u]
            p.flank([(-.16,.085),(.05,.214),(.497,.179),(d,.054),(d-.26,-.133),(.089,-.198)],.087,.145,paint,.014)
            p.flank([(.103,.196),(.51,.161),(d-.019,.055),(.289,.062)],.159,.033,trim,.004)
            p.flank([(.174,-.052),(d-.166,.018),(d-.283,-.056),(.361,-.117)],.164,.029,M,.002)
            p.rod((.174,.036,.271),(.174,.036,d-.13),.017,light,6)
            p.flat([(-.008,-.012),(.338,-.564),(.315,-.216),(.105,.117)],-.029,.11,trim,.009)
        elif u in 'BKLQSVWY':
            p.flank([(-.503,.008),(-.209,.286),(.531,.435),(.92,.293),(.87,-.367),(.203,-.331)],.147,.124,paint,.017)
            p.flank([(.203,.102),(.371,.303),(.838,.223),(.827,-.243),(.36,-.218)],.206,.05,trim,.004)
            for j in range(4):
                p.box(.236,-.013,.373+j*.117,.067,.266,.056,T,.007,0,(-.266,0,0))
            p.box(.23,.22,.575,.036,.043,.386,light,.005)
            p.box(.126,.334,.71,.172,.11,.411,paint,.028)
        elif u in 'EGIOPX':
            h={'G':.973,'I':.762,'E':.457,'O':.641,'P':.511,'X':.62}[u]
            p.flank([(-.567,.36*h),(.233,h),(.73,.725*h),(.51,-.175*h),(.143,-.926*h),(-.226,-.77*h)],.133,.163,paint,.016)
            p.flank([(-.399,.36*h),(.227,.831*h),(.484,.723*h),(.105,.593*h)],.221,.038,trim,.004)
            p.flank([(0,-.242*h),(.41,.25*h),(.295,-.095*h),(.143,-.738*h)],.213,.041,trim,.008)
            p.flank([(.019,.192*h),(.602,.66*h),(.462,.379*h),(.19,.121*h)],.228,.023,light,.006)
            p.bolt(.225,.61*h,.401,.048,'x')
            p.bolt(.225,-.407*h,-.134,.051,'x')
        else:
            p.flat([(-.027,-.105),(.113,.318),(.324,.646),(.412,.48),(.226,-.229)],0,.147,paint,.013)
            p.cyl(.306,0,.412,.103,.748,J,'z',10)
            p.cyl(.306,0,.689,.113,.19,trim,'z',10)
            p.cyl(.306,0,.787,.071,.046,light,'z',8)
            for i in range(2):
                with p.at(.201,0,.08,((2*i-1)*.746,0,0)):
                    p.flank([(-.174,.109),(.284,.191),(.863,.016),(.369,-.011),(.038,-.122)],0,.106,paint,.012)
                    p.flank([(.071,.094),(.366,.142),(.766,.024),(.346,.056)],0,.129,trim,.004)
                    p.box(0,0,.257,.134,.03,.263,light,.009)
    return p

def assemble(name):
    for i,(u,(paint,trim,light,mz)) in enumerate(styles.items()):
        root='MX'+u
        shelf(chassis(u,paint,trim,light),root,(i%5-2)*3.22,(i//5-1)*4)
        cartridge(u,paint,trim,light,mz).finish(root+'Slide',root)
        link(root+'Muzzle',root+'Slide',(0,0,mz))
        for s,side in sides:
            vane(u,s,paint,trim,light).finish(root+side,root,(.493*s,.04,-.087))
    # Articulated magnetic mounting foot, Y axis follows the field to the pod.
    p=Kit()
    p.cyl(0,.027,0,.285,.064,N,'y',8)
    p.cyl(0,.082,0,.228,.06,M,'y',12)
    p.annulus(0,.119,0,.191,.147,.061,D,14)
    p.cyl(0,.14,0,.116,.075,'core','y',12)
    shelf(p,'Coupler',9,-2)
    # Height-normalised extensible damper and a fixed-length locking clevis.
    p=Kit()
    p.cyl(0,.512,0,.096,.976,K,'y',12)
    p.cyl(0,.19,0,.155,.38,D,'y',12)
    p.cyl(0,.287,0,.164,.147,J,'y',12)
    p.cyl(0,.378,0,.147,.035,'titanium','y',12)
    p.cyl(0,.819,0,.137,.362,F,'y',12)
    p.cyl(0,.639,0,.148,.082,J,'y',12)
    p.cyl(0,.883,0,.151,.083,T,'y',12)
    for s in (-1,1):
        p.cyl(.125*s,.5,0,.041,.85,M,'y',8)
        p.cyl(.125*s,.226,0,.064,.31,N,'y',8)
        p.cyl(.125*s,.289,0,.068,.037,O,'y',8)
        p.cyl(.125*s,.8,0,.059,.27,T,'y',8)
        p.box(0,.186,.153*s,.105,.151,.03,'ice',.007)
    shelf(p,'Damper',9,-4)
    p=Kit()
    p.cyl(0,0,0,.183,.262,F,'x',14)
    for s in (-1,1):
        with p.at(mirror=s):
            p.cyl(.147,0,0,.159,.082,N,'x',14)
            p.cyl(.198,0,0,.134,.023,K,'x',14)
            p.bolt(.215,0,0,.102,'x')
    shelf(p,'Clevis',9,-5)
    # The tether and launch indicators share the same 1 m link.
    p=Kit()
    p.cyl(0,.5,0,1,1,'core','y',6)
    shelf(p,'Flux',9,1)
    p=Kit()
    p.annulus(0,0,0,1,.987,.035,'core',64)
    shelf(p,'Contour',9,4)

def animate(name):
    from clips import track
    # Independent tracks let the game scrub the spread by charge and play
    # recoil on top of it, even in a six-round burst.
    for u in styles:
        root='MX'+u
        reach=.52 if u in 'ACM' else .345 if u in 'EGD' else .234
        for s,side in sides:
            angle=.89 if u in 'EILOG' else .62 if u in 'BFJKH' else .377
            track('Deploy'+u,root+side,[(0,zero),(4,(0,s*.086,0)),(14,(0,s*angle*1.041,s*.079)),(20,(0,s*angle,s*.065))])
        track('Deploy'+u,root+'Slide',[(0,zero),(5,(0,0,.043)),(16,(0,0,reach)),(20,(0,0,reach*.92))],True)
        track('Kick'+u,root+'Slide',[(0,zero),(2,(0,0,-reach*.51)),(5,(0,0,-reach*.30)),(10,(0,0,.021)),(14,zero)],True)
