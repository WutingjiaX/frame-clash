"""Shared hard-surface tools, with Y up and forward along Z. Lengths are metres."""
from forge import *
from random import Random

stock.update({
 'haze': ('a4b9c5',.43,.32), 'ice': ('d6e8eb',.32,.28), 'milk': ('ebe6d8',.36,.21),
 'cargo': ('dd5325',.36,.37), 'honey': ('feac21',.36,.36), 'butter':('fff09f',.36,.29),
 'port': ('476479',.43,.53), 'tar': ('19232b',.48,.48), 'blueiron': ('263849',.41,.47),
 'turbine': ('4c5862',.395,.68), 'bare':('92969a',.31,.71), 'oxide': ('a34933',.52,.29),
 'tan': ('c9ac80',.52,.32), 'olive':('676648',.47,.38), 'brown': ('503d34',.5,.48),
 'patina':('3d7a75',.48,.31), 'mint': ('59bead',.35,.32), 'jade':('00585b',.32,.37),
 'peacock':('008991',.26,.39), 'aero':('255277',.3,.38), 'plum':('663741',.35,.41),
 'poppy':('db2745',.33,.29), 'lacquer':('830b1e',.27,.41), 'damsel':('503784',.29,.39),
 'navy':('1b3561',.33,.43), 'royal':('365389',.34,.35), 'night':('0e1a32',.38,.52),
 'window':('1a3850',.16,.68), 'glass': ('0b6a81',.203,.62),
 'sun': ('ff9b2a',.23,.24,2.35), 'alert':('ff2825',.21,.21,2.4),
 'beacon': ('b9eeff',.24,.07,2.12), 'bulb': ('ffe5b7',.24,.07,1.75),
 'diode': ('0ad8ed',.25,.23,1.93), 'plasma':('b155ff',.21,.13,2.41),
 'orchid':('fb34ad',.27,.23,1.91), 'viridian':('4dffd4',.28,.14,2),
 'somber':('236180',.33,.33,.47), 'dim':('aa7042',.39,.31,.57),
 'earth':('95573a',.85,.019), 'mesa':('c17b51',.89,.043), 'shale':('734435',.9,.032),
 'sand':('e1a878',.78,.045), 'slate':('444653',.93,.061), 'moon': ('757c8b',.92,.053),
 'dust': ('505763',.92,.053), 'frost':('b0b5bf',.87,.07),
 'basalt': ('38414e',.94,.05), 'coal':('222934',.91,.09), 'smoke':('60656b',.91,.06)
})
N='blueiron'; T='tar'; J='turbine'; R='bare'; O='honey'; C='cargo'; X='diode'; Z='beacon'
black='gap';hemi='haze';cr='ice'
zero=(0,0,0)
class Kit(Part):
    def annulus(self,x,y,z,outer,inner,height,c,n=24,axis='y',begin=0,end=tau):
        # Annular sections with open centres, also useful for inset landing lights.
        r=(pi/2,0,0) if axis=='z' else (0,0,pi/2) if axis=='x' else zero
        with self.at(x,y,z,r):
            def segment(a):
                return [(sin(a)*d,h,cos(a)*d) for h,d in ((-height/2,outer),(height/2,outer),(height/2,inner),(-height/2,inner))]
            self.skin([segment(begin+(end-begin)*i/n) for i in range(n+1)],c)

    def pipe(self,path,r,c=R,n=8,band=None):
        for a,b in zip(path,path[1:]):
            self.rod(a,b,r,c,n)
            if band:
                self.rod(a,Vector(a).lerp(Vector(b),.089),1.26*r,band,n)
                self.rod(Vector(b).lerp(Vector(a),.089),b,1.26*r,band,n)
    def stripes(self,x,y,z,w,h,n=7,c=O,slope=.32):
        for j in range(n):
            a=x-w*.5+j*w/n;step=w/n
            self.panel([(a,y-h/2),(a+step*.55,y-h/2),(a+step*(.55+slope),y+h/2),(a+step*slope,y+h/2)],z,.008,c,0)
    def number(self,text,x,y,z,h,c='label',width=.598):
        glyphs={'0':'abcefg','1':'cf','2':'acdeg','3':'acdfg','4':'bcdf','5':'abdfg','6':'abdefg','7':'acf','8':'abcdefg','9':'abcdfg',
                'A':'abcdef','E':'abdeg','F':'abde','P':'abcde','H':'bcdef','U':'bcefg','C':'abeg','L':'beg','-':'d',' ':'', 'S':'abdfg'}
        w=width*h
        with self.at(x,y,z):
            for k,t in enumerate(text):
                offset=(k-(len(text)-1)/2)*(w+.17*h)
                for ch in glyphs[t]:
                    i='abcdefg'.index(ch)
                    if ch in 'adg':
                        self.box(offset,(.44-.44*(i//3))*h,0,w-.049*h,.12*h,.004,c,0)
                    else:
                        self.box(offset+(1 if ch in 'cf' else -1)*(.5*w-.059*h),(.22 if i<=2 else -.22)*h,0,.118*h,.385*h,.004,c,0)
    def plate(self,x,y,z,w,h,d,c,corner=.14,b=.008):
        a=w*.5;v=h*.5;t=min(corner,a*.79,v*.79)
        self.panel([(x-a+t,y-v),(x+a-t,y-v),(x+a,y-v+t),(x+a,y+v-t),(x+a-t,y+v),(x-a+t,y+v),(x-a,y+v-t),(x-a,y-v+t)],z,d,c,b)
    def light(self,x,y,z,w,h,c=Z):
        self.plate(x,y,z,w+.09,h+.09,.1,G,.063,0)
        self.plate(x,y,z+.061,w,h,.04,c,.034,0)
    def nozzle(self,x,y,z,r,hot='core',n=16,axis='z'):
        # Engine facing local +Z. Seats remain hollow around the plasma emitter.
        with self.at(x,y,z,(pi/2,0,0) if axis=='-y' else (0,pi,0) if axis=='-z' else zero):
            self.cyl(0,0,-r*.66,r*.87,r*.83,D,'z',n,r)
            self.cyl(0,0,-r*.39,1.04*r,r*.17,R,'z',n)
            self.cyl(0,0,-r*.241,.959*r,r*.26,G,'z',n)
            self.cyl(0,0,-r*.103,.723*r,.04*r,hot,'z',n)
            self.annulus(0,0,0,r*.96,r*.81,r*.32,J,n,'z')
            self.annulus(0,0,r*.17,r*.992,r*.89,r*.063,M,n,'z')
            self.cyl(0,0,-r*.02,.51*r,r*.11,'beacon','z',n,.19*r)
    def globe(self,x,y,z,rx,ry,rz,c,n=16,rings=10,power=1):
        self.shell([(y+ry*sin(a),x,z,max(rx*cos(a),.002),max(rz*cos(a),.002)) for a in (pi*(i/rings-.5) for i in range(rings+1))],c,n,power)
    def beam(self,a,b,w,d,c=J,cut=.0):
        f=Vector(b)-Vector(a)
        q=Vector((0,1,0)).rotation_difference(f.normalized())
        with self.at(*((Vector(a)+Vector(b))*.5),q.to_euler()):
            self.box(0,0,0,w,f.length,d,c,cut)

def shelf(part,name,x=0,z=0,scale=1,*,y=0,angles=zero):
    # A gallery of pieces in the .blend. Runtime mounts each by object name.
    ob=part.finish(name,'',(x,y,z),angles)
    ob.scale=(scale,)*3
    return ob

def replica(name,source,parent='',pos=zero,angles=zero):
    return link(name,parent,pos,angles,mesh=objects[source].data)
