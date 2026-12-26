"""Rigid object tracks, authored at 60 Hz. Times in each row are sampled by
the client at the current combat phase. Rotations here are in design space.
"""
from forge import *

def stand():
    # Balanced bind pose makes the GLB useful outside the game as well.
    objects['pelvis'].location=vec((0,4.68,0))
    def rotate(name,r):objects[name].rotation_quaternion=rotation(r)
    for s,l in sides:
        rotate('thigh'+l,(-.08,s*.065,s*.224))
        rotate('shin'+l,(.16,0,0))
        rotate('foot'+l,(-.08,s*.294,-s*.224))
        rotate('upperArm'+l,(.211,-.161 if s<0 else 0,s*.196))
        rotate('forearm'+l,(-1.09 if s<0 else -.31,0,0))
        rotate('pauldron'+l,(.041,0,-s*.027))
        rotate('jet'+l,(-.28,0,0))
        aim=rotation((.598,-.344,.011) if s<0 else (.027,1.364,.14))
        parent=objects['upperArm'+l].rotation_quaternion @ objects['forearm'+l].rotation_quaternion
        objects['rifle' if s<0 else 'shield'].rotation_quaternion=parent.inverted() @ aim

def track(clip,key,keys,location=False):
    ob=objects[key]
    field='location' if location else 'rotation_quaternion'
    base=getattr(ob,field).copy()
    ad=ob.animation_data_create()
    action=bpy.data.actions.new(clip+' / '+key)
    ad.action=action
    for frame,delta in keys:
        setattr(ob,field,base+vec(delta) if location else base @ rotation(delta))
        ob.keyframe_insert(data_path=field,frame=frame)
    ad.action=None
    lane=ad.nla_tracks.new()
    lane.name=clip
    strip=lane.strips.new(clip,0,action)
    strip.extrapolation='NOTHING'
    lane.mute=True
    setattr(ob,field,base)

zero=(0,0,0)
def pose(clip,frames,values):
    for joint,samples in values.items():
        assert len(samples)==len(frames),(clip,joint)
        track(clip,joint.lstrip('@'),list(zip(frames,samples)),joint.startswith('@'))

def animate():
    # Cockpit and stabilizers are offset so the machine never rocks as one piece.
    pose('Hover',[0,14,30,44,60],{
        'chest':[zero,(.008,-.012,0),(.02,-.021,.009),(.012,-.01,.004),zero],
        'head':[zero,(.005,.016,0),(-.009,.026,-.005),(-.008,.021,0),zero],
        'forearmR':[zero,(-.018,0,0),(-.047,.009,0),(-.02,0,0),zero],
        'forearmL':[zero,(.01,0,0),(.028,-.02,0),(.019,0,0),zero]})
    pose('Fire',[0,1,3,6,9],{
        '@barrel':[zero,(0,0,-.264),(0,0,-.154),(0,0,.034),zero],
        'chest':[zero,(-.046,-.013,0),(-.105,-.051,.029),(.012,.009,0),zero],
        'head':[zero,zero,(.082,.025,-.017),(-.021,-.009,0),zero],
        'pauldronR':[zero,(-.13,.043,-.096),(-.159,.06,-.142),(.043,0,0),zero],
        'forearmR':[zero,(-.11,0,0),(-.215,0,0),(.046,0,0),zero]})

    pose('Boost',[0,3,6,11,18],{
        '@pelvis':[zero,(0,-.164,-.19),(0,-.143,.105),(0,.066,.12),(0,.041,.038)],
        'chest':[zero,(-.068,0,0),(.183,.046,0),(.155,.027,0),(.108,.018,0)],
        'head':[zero,(.044,0,0),(-.13,-.042,.023),(-.173,-.034,0),(-.122,-.025,0)],
        'upperArmR':[zero,(-.069,0,-.07),(.241,.138,-.146),(.329,.27,-.148),(.236,.218,-.11)],
        'upperArmL':[zero,(-.081,.083,.027),(.179,-.111,.189),(.294,-.2,.156),(.243,-.171,.143)],
        'forearmR':[zero,(-.064,0,0),(-.201,0,0),(-.08,0,0),(-.043,0,0)]})
    pose('Brake',[0,2,5,8,11],{
        '@pelvis':[zero,(0,-.161,.096),(0,-.251,.024),(0,.068,-.056),zero],
        'chest':[zero,(-.261,.067,.029),(-.333,.091,.05),(.081,-.031,-.021),zero],
        'head':[zero,(.132,-.064,0),(.277,-.091,-.038),(-.071,.03,.01),zero],
        'upperArmR':[zero,(-.396,0,-.159),(-.47,.169,-.211),(.148,-.026,.04),zero],
        'upperArmL':[zero,(-.209,0,.161),(-.293,-.136,.137),(.119,.043,-.011),zero],
        'forearmR':[zero,(-.084,0,0),(-.302,0,0),(.137,0,0),zero]})
    pose('Settle',[0,2,5,9,13],{
        'chest':[zero,(.104,0,0),(.243,.046,.031),(-.044,.012,0),zero],
        'head':[zero,(-.023,0,0),(-.146,-.031,-.029),(.048,0,0),zero],
        '@pelvis':[zero,(0,-.079,.064),(0,-.16,.035),(0,.038,-.077),zero]})
    pose('Guard',[0,2,5,9,13],{
        'pauldronL':[zero,(-.28,.19,.097),(-.42,.214,.275),(-.31,.278,.162),(-.342,.243,.178)],
        'upperArmL':[zero,(-.151,.048,.073),(-.289,.063,.16),(-.154,.072,.133),(-.18,.116,.128)],
        'forearmL':[zero,(.126,0,0),(.311,0,0),(.249,0,0),(.223,0,0)],
        'upperArmR':[zero,(.067,0,-.12),(.201,0,-.214),(.169,0,-.136),(.163,0,-.12)],
        'head':[zero,(.068,-.015,0),(.124,-.106,-.081),(.098,-.091,-.05),(.088,-.079,-.065)]})
    pose('Stagger',[0,2,4,8,14,20],{
        '@pelvis':[zero,(0,-.171,-.079),(0,-.224,-.069),(0,.065,.052),(0,-.03,0),zero],
        'chest':[zero,(-.114,0,0),(-.077,0,0),(.146,0,0),(-.023,0,0),zero],
        'head':[zero,(.074,0,0),(-.207,0,0),(.089,0,0),(.03,0,0),zero],
        'upperArmR':[zero,(.14,0,-.091),(.21,.17,-.236),(.19,0,-.191),(-.081,0,.065),zero],
        'upperArmL':[zero,(-.118,0,.096),(.048,-.21,.343),(-.041,0,.215),(-.028,0,.01),zero]})
    pose('Siege',[0,2,5,12,22],{
        '@pelvis':[zero,(0,-.157,-.109),(0,-.184,-.176),(0,.049,.068),zero],
        'pauldronR':[zero,(-.17,-.105,-.166),(-.316,-.085,-.213),(.051,.02,.046),zero],
        'head':[zero,(-.151,.079,0),(-.226,.105,.031),(.043,-.011,-.029),zero],
        'chest':[zero,(-.145,.031,0),(-.178,.108,-.098),(.039,-.01,.011),zero]})
    for s,l in sides:
        pose('Boost',[0,3,8,12,18],{
            'skirt'+l:[zero,(-.17,0,s*.09),(-.449,0,s*.23),(-.352,0,s*.141),(-.296,0,s*.124)],
            'tank'+l:[zero,(.069,0,s*.01),(.419,0,s*.109),(.381,0,s*.061),(.343,0,s*.066)],
            'binder'+l:[zero,(.021,0,s*.05),(.037,0,s*.138),(.013,0,s*.084),(.012,0,s*.073)],
            'pauldron'+l:[zero,(-.031,0,s*.11),(.116,0,s*.287),(.139,0,s*.195),(.109,0,s*.191)]})
        # Lower-body follow-through is used in flight. Planted feet keep their IK.
        phase=1 if s<0 else -.78
        pose('Boost',[0,3,7,12,18],{
            'thigh'+l:[zero,(-.19,0,s*.056),(-.194*phase,s*.079,s*.141),(-.342*phase,s*.051,s*.097),(-.27*phase,s*.06,s*.065)],
            'shin'+l:[zero,(.29,0,0),(.14*phase,0,0),(.28*phase,0,0),(.23*phase,0,0)],
            'foot'+l:[zero,(.112,0,0),(.34,0,s*.122),(.441,0,s*.052),(.367,0,s*.072)]})
        pose('Brake',[0,3,6,9,11],{
            'skirt'+l:[zero,(-.54,0,s*.301),(-.401,0,s*.206),(.046,0,-s*.084),zero],
            'tank'+l:[zero,(-.041,0,s*.174),(-.156,0,s*.217),(.067,0,s*.044),zero],
            'binder'+l:[zero,(.049,0,s*.109),(-.052,0,-s*.103),(.043,0,s*.048),zero]})
        pose('Stagger',[0,1,4,11,20],{
            'binder'+l:[zero,(-.083,0,s*.018),(.049,s*.077,s*.183),(-.028,0,-s*.05),zero],
            'tank'+l:[zero,(.047,0,s*.023),(.158,0,s*.205),(-.078,0,s*.014),zero]})
        pose('Settle',[0,3,6,9,13],{
            'skirt'+l:[zero,(-.304,0,s*.173),(-.52,0,s*.312),(-.11,0,s*.108),zero],
            'pauldron'+l:[zero,(-.093,0,s*.18),(-.151,0,s*.302),(.068,0,-s*.023),zero]})
        pose('Release',[0,3,6,12,18],{
            'binder'+l:[zero,(.013,0,s*.067),(.016,0,s*.171),(.014,0,s*.083),(.01,0,s*.058)],
            'pauldron'+l:[zero,(.031,0,s*.039),(.064,0,s*.187),(.028,0,s*.043),zero]})
    for i in range(6):
        # Matched hinges. The opposing leaf has an inverted rest orientation.
        for leaf in ('leafA','leafB'):
            pose('Unfold',[0,3,7,12,19],{leaf+str(i):[zero,(-.071,0,0),(-.294,0,0),(-.527,0,0),(-.442,0,0)]})


    # Blade travel remains target-constrained. Key the anticipation, shoulder
    # acceleration and recovery. The combat clock places contact on frame 10.
    for title,side,down,rise,pierce in [
            ('Cross',1,0,0,0),('Reverse',-1,0,0,0),('Breaker',1,1,0,0),
            ('Rising',1,0,1,0),('Pierce',1,0,0,1)]:
        sweep=side*(1-down*.68-rise*.47-pierce*.87)
        pose(title,[0,5,8,10,13,17,24],{
            'chest':[zero,(-.091,-.34*sweep,.16*side),(-.043,-.197*sweep,.103*side),
                     (.062,.036*sweep,-.016*side),(.158+.093*down-.24*rise,.327*sweep,-.17*side),
                     (.114,.214*sweep,-.136*side),zero],
            '@pelvis':[zero,(0,-.143,-.206),(0,-.113,-.117),(0,-.051,.204+.164*pierce),
                       (0,.123*rise-.132*down,.219),(.069*sweep,-.031,.123),zero],
            'head':[zero,(.119,.281*sweep,-.12*side),(.062,.119*sweep,-.071*side),
                    (-.085,-.016*sweep,.011*side),(-.106,-.236*sweep,.092*side),
                    (-.057,-.186*sweep,.063*side),zero],
            'upperArmR':[zero,(-.178-.169*down+.206*rise,-.267*sweep,-.33+.17*pierce),
                         (-.049,-.139*sweep,-.244),(-.034,0,-.058),
                         (.281*down-.351*rise,.323*sweep,.076),
                         (.139-.191*rise,.258*sweep,.089),zero],
            'upperArmL':[zero,(-.219,.196*sweep,.172),(-.137,.157*sweep,.094),
                         (.081,0,.139),(.324,-.194*sweep,.267),(.214,-.14*sweep,.136),zero],
            'forearmR':[zero,(-.376,0,0),(-.129,0,0),(.123,0,0),(-.119,0,0),(-.307,0,0),zero],
            'pauldronR':[zero,(-.21,.069,-.226),(-.127,0,-.219),(-.017,0,-.124),
                         (.063,-.052,-.079),(.021,0,.039),zero],
            'skirtL':[zero,(-.119,0,.171),(-.293,0,.216),(-.555,0,.301),(-.46,0,.243),(-.232,0,.154),zero],
            'skirtR':[zero,(-.238,0,-.144),(-.199,0,-.193),(-.125,0,-.084),(-.181,0,-.141),(-.103,0,-.115),zero]})
