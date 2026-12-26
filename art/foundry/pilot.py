"""Articulated combat machines. Names are the binding contract with Frame."""
from kit import *
from clips import pose
import chassis, packs, firearms, avionics, acting
from types import SimpleNamespace

rays=18
center=(0,.5,4)
distance=12.9
# plate, secondary, trim, emitter, underframe, shoulder span, hip axis, mass
variants={
 'ranger':('milk','port','cargo','diode',D,1.68,.685,1),
 'siege':('tan','olive','honey','plasma','brown',1.842,.685,1.211),
 'raptor':('night','blueiron','lacquer','sun',D,1.61,.685,.894),
 'comet':('ice','jade','cargo','viridian','tar',1.022,.428,.741),
 '30th':('navy','royal','honey','diode','night',1.396,.642,.887)
}
def config(name):
    tag=name.split('_')[1]
    a,b,c,hot,d,span,axle,mass=variants[tag]
    small=tag=='comet';pt=tag=='30th'
    return SimpleNamespace(tag=tag,a=a,b=b,c=c,hot=hot,d=d,span=span,axle=axle,mass=mass,
        human=small,pt=pt,heavy=tag=='siege',fast=tag=='raptor',ranger=tag=='ranger',
        baseH=4.696 if pt else 4.214,waist=.54 if small else .653,
        shoulder=1.376,arm=1.057 if pt else 1.14 if small else 1.361,
        wrist=1.217 if pt else 1.21 if small else 1.487,leg=2.936 if pt else 1.963)

def assemble(name):
    v=config(name)
    if v.pt:
        from thirtieth import assemble as thirty
        return thirty(v)
    link('Hull')
    def finish(p,k,parent,pos=zero,angles=zero):
        p.finish(k,parent,pos,angles)
    finish(chassis.hip(v),'pelvis','Hull',(0,v.baseH,0))
    finish(avionics.torso(v),'chest','pelvis',(0,v.waist,0))
    finish(avionics.helmet(v),'head','chest',(0,2.035 if v.human else 1.895,.072 if v.human else .31))
    for s,l in sides:
        side=(v.span*s,v.shoulder,-.048)
        finish(chassis.arm(v,s),'upperArm'+l,'chest',side,(.089,-.064*s,s*.172))
        finish(chassis.forearm(v,s),'forearm'+l,'upperArm'+l,(0,-v.arm,0),(-.329 if s<0 else -.206,0,0))
        finish(chassis.hand(v,s),'hand'+l,'forearm'+l,(0,-v.wrist,0))
        finish(avionics.shoulder(v,s),'pauldron'+l,'chest',side)
        finish(chassis.thigh(v,s),'thigh'+l,'pelvis',(s*v.axle,-.024,0),(-.211,.068*s,.142*s))
        finish(chassis.shin(v,s),'shin'+l,'thigh'+l,(0,-1.834,0),(.425,0,0))
        finish(chassis.foot(v,s),'foot'+l,'shin'+l,(0,-v.leg,0),(-.214,.083*s,-.142*s))
        if not v.human:
            finish(chassis.tasset(v,s),'skirt'+l,'pelvis',(.541*s,.094,.398))
            finish(packs.drive(v,s),'jet'+l,'chest',(.527*s,1.05,-1.361),(-.28,0,0))
        packs.assembly(v,s,l)
        if not v.human and (s<0 or v.fast or v.pt):firearms.assembly(v,l)
    if v.pt:firearms.gravity(v)
    if v.human:packs.outrider(v)

def animate(name):
    acting.clips(config(name))
