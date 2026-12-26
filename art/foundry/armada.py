"""Detachable components for a boarding action and serviceable actuator inserts.
The hull, mounts and actors are animated independently. Units are metres.
"""
from kit import *
rays=12
center=(0,0,3)
distance=49

def flight_deck():
    # Origin on the top of the starboard outrigger. Bow is +Z.
    p=Kit()
    p.loft([(-3.65,-1,-1,8,32,2),(-1.21,0,0,12.8,40,2.58),(-.44,0,0,12.8,40,2.58)],N,.062)
    p.flat([(-6.31,-17),(-4.87,-20),(4.79,-20),(6.27,-17),(6.27,17),(4.87,20),(-4.75,20),(-6.31,17)],-.32,.38,'port',.035)
    for z in (-14,-6,3,12):
        p.beam((-1,-1.73,z),(-11,-3.9,z+2),2.05,3.4,'turbine',.19)
        p.beam((-1,-1.21,z),(-11,-3.13,z+2),2.44,1.18,'haze',.11)
    for j in range(8):
        z=-17.43+4.98*j
        p.box(0,-.085,z,8.61,.16,4.898,J,.071)
        if j>3:p.box(0,.021,z,.135,.016,2.3,'milk',0)
        for s in (-1,1):
            with p.at(mirror=s):
                p.box(4,-.008,z,.132,.044,4.88,'honey',0)
                p.box(4.872,-.038,z,1.023,.217,4.8,'tar',.069)
                p.box(4.872,.086,z,.35,.088,3.14,'somber',0)
                p.box(4.872,.122,z+.9,.17,.055,.84,'bulb',0)
                if j not in (0,7):
                    p.box(5.9,-.025,z,1.14,.399,4.5,'port',.127)
                    p.box(5.86,.255,z,1.131,.33,2.06,'ice',.069)
                    p.box(5.9,.462,z-.31,1.19,.17,.26,'cargo',.04)
                    p.box(6.426,-.65,z,.136,.434,3.6,'tar',.065)
                    p.box(6.505,-.652,z,.041,.14,3.1,'beacon',0)
    for z in (4.22,8.42,12.62,16.82):
        for side in (-1,1):
            p.beam((side*2.38,.039,z+.5),(side*.53,.039,z-.16),.14,.033,'ice')
    p.annulus(0,.036,10.65,3.58,3.49,.036,'ice',32)
    p.annulus(0,.042,-11,4.23,4,.044,O,28)
    p.cyl(0,.25,-11,3.92,.47,T,'y',20)
    p.annulus(0,.51,-11,3.4,3.192,.167,'honey',24)
    shelf(p,'FlightDeck',0,0)

def reactor():
    p=Kit()
    for y,r,d,mat in [(-3,3.38,.96,J),(-2.5,2.77,.65,'oxide'),(-1.93,2.31,.49,'sun'),
                      (.13,2.12,4.49,'plum'),(2.56,2.36,.46,T),(3,3.02,.42,'cargo'),(3.39,2.62,.4,'bare')]:
        p.cyl(0,y,0,r,d,mat,'y',16)
    p.globe(0,.21,0,2.48,2.934,2.48,'sun',18,8)
    p.annulus(0,3.68,0,1.941,1.53,.212,'alert',20)
    for j in range(8):
        with p.at(r=(0,j*pi/4,0)):
            p.beam((0,-2.99,2.69),(0,3.35,2.38),.42,.6,T,.044)
            p.beam((0,-2.62,3.06),(0,2.84,2.75),.146,.183,R)
            p.box(0,-2.51,2.82,1.377,.73,1,'haze',.149)
            p.box(0,2.64,2.731,.71,.86,.85,N,.102)
    shelf(p,'Reactor',0,-11,y=3.6)
    p=Kit()
    p.annulus(0,0,0,3.231,2.908,.85,J,24)
    p.annulus(0,0,0,3.267,3.223,.274,'bulb',24)
    for j in range(6):
        with p.at(r=(0,pi*j/3,0)):
            p.plate(0,0,3.131,1.58,1.428,.594,'cargo',.31,.047)
            p.light(0,0,3.464,.997,.274,'alert')
    shelf(p,'Containment',0,-11,y=3.6)
    p=Kit()
    p.loft([(-3.19,0,0,7.82,7.821,1.69),(1.94,0,0,6.22,6.64,1.16),(3.031,0,0,4.33,4.17,.598)],'blueiron',.1)
    for s in (-1,1):
        with p.at(mirror=s):
            p.plate(1.38,-.09,3.566,2.51,4.988,.814,'port',.521,.06)
            p.plate(1.254,-.1,3.992,1.715,2.91,.233,J,.194,.031)
            for j in range(4):p.box(1.254,.88-j*.64,4.129,1.44,.19,.161,'tar',.035)
            p.light(1.293,1.894,4.029,1.763,.22,'alert')
    shelf(p,'BlastDoor',12,-11,y=3.6)

def emitter():
    p=Kit()
    p.cyl(0,-4,0,3.174,2.06,'port','y',12,2.63)
    p.cyl(0,-2.675,0,2.72,.667,'bare','y',12)
    p.cyl(0,-2.068,0,2.28,.617,T,'y',12)
    p.globe(0,0,0,1.721,2.47,1.721,'diode',12,7)
    for j in range(4):
        with p.at(r=(0,pi*j/2,0)):
            p.flank([(1.43,-3.16),(3.03,-3.16),(3.483,-.24),(2.39,3.03),(1.784,3.385),(2.257,-.026)],0,1.288,'haze',.083)
            p.flank([(2.59,-2.16),(3.28,-2.16),(3.64,-.24),(2.78,1.77),(2.51,.22)],0,1.424,N,.051)
            p.light(0,-.56,3.6,.91,.346,'diode')
            p.beam((0,-1.77,1.68),(0,.91,2.135),.33,.25,'glass')
    shelf(p,'FluxTower',-15,0,y=5)
    p=Kit()
    p.annulus(0,0,0,3.74,3.43,.19,'bare',24)
    for j in range(4):
        p.annulus(0,.015,0,3.806,3.638,.292,'diode',6,'y',pi*j*.5,pi*(j*.5+.32))
    shelf(p,'FluxRotor',-15,0,y=5)

def actuator():
    # Exposed bearing, torn armour lip, paired hydraulic lines, cable and heat sinks.
    p=Kit()
    p.cyl(0,0,-.11,.682,.405,'tar','z',14,.607)
    p.annulus(0,0,.087,.643,.49,.078,'oxide',14,'z')
    p.annulus(0,0,.138,.524,.371,.092,'turbine',16,'z')
    p.cyl(0,0,.117,.35,.14,T,'z',12)
    p.annulus(0,0,.204,.295,.216,.057,'bare',12,'z')
    p.cyl(0,0,.206,.182,.072,'oxide','z',8)
    p.cyl(0,0,.251,.11,.019,'sun','z',7)
    for j in range(7):
        with p.at(r=(0,0,tau*j/7)):
            p.panel([(-.154,.54),(.176,.513),(.178,.711),(.08,.665),(-.023,.788),(-.141,.713)],.105+.023*(j%3),.134,J if j%2 else 'port',.007)
            p.cyl(0,.599,.218,.047,.061,'bare','z',6)
    p.pipe([(-.54,-.34,.14),(-.28,-.447,.257),(.21,-.37,.289),(.59,-.11,.079)],.047,'cargo',6,'tar')
    p.pipe([(-.59,.19,.18),(-.361,.354,.242),(-.186,.324,.257),(.315,.414,.292),(.611,.052,.11)],.039,'bare',6,'blueiron')
    shelf(p,'Actuator',-9,-8,y=1)
    p=Kit()
    p.panel([(-.577,-.436),(-.33,-.313),(.21,-.498),(.581,-.201),(.459,.423),(-.081,.476),(-.418,.17)],0,.136,'port',.018)
    p.panel([(-.432,-.283),(.21,-.346),(.481,-.17),(.371,.303),(-.019,.376),(-.398,.143)],.08,.052,'haze',.012)
    p.box(.091,.229,.116,.294,.042,.019,'honey',0)
    shelf(p,'Spall',-9,-10,y=1)

def flagship(red):
    # Long-range sensor array, two protected hangars and a pair of folded
    # radiator booms behind the island. Keep the boarding ramp and guns clear.
    skin,edge,night,lit=('bare','lacquer','plum','alert') if red else ('haze','aero','navy','diode')
    p=Kit()
    p.loft([(7,0,-28,12,10,1.6),(11.2,0,-28,11,8.6,1.4),(12.2,0,-27,9,7,1.1)],N,.092)
    for s in (-1,1):
        with p.at(mirror=s):
            p.beam((3.6,9.4,-25),(11.6,13.6,-32),2.25,4.3,skin,.32)
            p.flank([(-24,9),(-34,13),(-39,23 if red else 19),(-35,23 if red else 19),(-27,17),(-20,11)],9.84,1.49,edge,.118)
            p.flank([(-32,12),(-37.2,20 if red else 18),(-34,20 if red else 18),(-29,15)],10.67,.36,skin,.047)
            for k in range(4):
                p.box(11.03,13.54+1.014*k,-30.41-k,.28,.421,3.1,'tar',.068)
            p.cyl(9.84,21 if red else 19,-36,.23,5.1,J,'y',8,.12)
            p.cyl(9.84,23.76 if red else 21.76,-36,.18,.47,lit,'y',8)
            p.box(6.42,10.1,-27,1.23,2,5.4,skin,.23)
            p.light(6.42,10.44,-24.25,.72,.41,lit)
            for j in range(4):
                p.box(6.43,11.17,-25.19-j*.915,.93,.146,.51,night,.06)
            # A dark, segmented fin sweeping away from the exhaust plumes.
            p.flat([(11,-26),(14,-38),(31,-46 if red else -40),(29,-38 if red else -34),(19,-25)],3.12,1.31,night,.109)
            for j in range(4):
                p.beam((14+j*1.709,3.95,-28-j*1.02),(27+j*.72,3.95,-39-j*1.13 if red else -35-j*1.018),.59,.49,edge if j==3 else J,.028)
            p.flat([(12,-29),(15,-36),(21,-36),(21,-34),(17,-29)],4.52,.86,skin,.082)
            p.box(17.5,5.04,-33,3,.231,.369,'bulb',.057)
    shelf(p,'CrimsonIsland' if red else 'AzureIsland',44 if red else -44,0)
    p=Kit()
    # Broad, recessed side launch bay. The doors and landing lamps face forward.
    p.loft([(-2,-18,5,9,27,1.7),(.82,-17.5,7,11.75,34,2.22),(5.54,-17.5,5,10.79,30,2.46),
            (7.34,-16.8,4,8.153,23,1.473)],night,.096)
    p.flat([(-22,-11),(-19,-14),(-14,-12),(-13,14),(-17,19),(-20,18)],6.13,1.378,skin,.14)
    p.plate(-17.47,2.56,21.91,9.213,5.117,4.6,skin,.72,.108)
    p.plate(-17.47,2.56,24.289,8.423,4.24,.532,'gap',.514,.063)
    p.plate(-17.47,2.53,24.565,7.432,3.24,.141,'tar',.443,.034)
    for j in range(6):
        p.box(-17.47,1.36+.467*j,24.677,6.8,.264,.18,N,0)
    p.box(-17.5,.566,25.41,9.154,.448,7.31,'port',.149)
    p.light(-17.47,4.455,24.743,6.77,.197,lit)
    for x in (-20.717,-14.237):
        p.box(x,.841,26.516,.181,.093,3.71,'bulb',0)
    for k in range(9):
        p.box(-23.14,2.121,-5+k*2.691,.639,3.12,1.61,skin if k%3==0 else J,.183)
        p.box(-23.471,2.5,-5+k*2.691,.142,.24,1.297,lit if k%2 else 'bulb',0)
    for j in range(8):
        p.box(-17.12,7.46,-5+j*1.659,6.77,.198,1.29,N,.09)
        p.box(-17.12,7.621,-5+j*1.659,6.16,.152,.782,edge if j in [0,7] else 'turbine',.069)
    shelf(p,'CrimsonHangar' if red else 'AzureHangar',44 if red else -44,0)

def assemble(name):
    flight_deck()
    reactor()
    emitter()
    actuator()
    for side in (False,True):flagship(side)
