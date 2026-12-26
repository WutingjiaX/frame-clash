"""Bespoke PT model for the foundry. No meshes are shared with the other suits."""
from kit import link, objects, rotation
from .draft import frame, frames, paints, Sheet, sides
from . import helmet, torso, limbs, pack, guns

def assemble(v):
    paints()
    frames.clear()
    link('Hull')
    frame('Hull')
    hip=Sheet('pelvis','Hull',(0,v.baseH,0))
    body=Sheet('chest','pelvis',(0,v.waist,0))
    torso.center(hip,body)
    hip.bind()
    body.bind()
    helmet.build()
    for s,l in sides:
        torso.side(s,l,v)
        limbs.arm(s,l,v)
        # Keep the combat keys on their original axes. Blender interpolates
        # quaternions component by component, so changing the base directly
        # would perturb blade contact even after extracting additive motion.
        for joint,rest in [('upperArm',(.089,-.064*s,s*.172)),('forearm',(-.329 if s<0 else -.206,0,0))]:
            ob=objects[joint+l]
            bind=rotation(rest)
            ob.delta_rotation_quaternion=ob.rotation_quaternion @ bind.inverted()
            ob.rotation_quaternion=bind
        limbs.leg(s,l,v)
        pack.build(s,l)
        guns.secondary(s,l)
        guns.rifle(s,l)
    guns.cannon()
