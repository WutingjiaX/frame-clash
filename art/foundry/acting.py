"""NLA tracks in metres and radians. Melee contact lands on frame ten."""
from kit import *
from clips import pose
def clips(v):
    speed=1.15 if v.fast else .78 if v.heavy else 1
    sway=.8 if v.heavy else 1.22 if v.human else 1
    def sculpt(title,frames,tracks):
        pose(title,frames,{joint:[tuple(f*x for x in xyz) if isinstance(f,(int,float)) else f for f in values] for joint,(xyz,values) in tracks.items()})
    sculpt('Hover',[0,15,30,45,60],{
        'chest':((.018,.013,.007),[0,.81,1,.24,0]),
        'head':((-.031,-.042,.015),[0,.42,1,.71,0]),
        'upperArmL':((.033,-.022,.028),[0,.86,1,.35,0]),
        'forearmR':((-.035,.039,.024),[0,.65,1,.61,0]),
        'vanesL':((-.047,.014,-.036),[0,.29,1,.81,0]),
        'vanesR':((-.029,-.017,.042),[0,.72,1,.27,0])
    })
    drive={
        'chest':((.179*speed,-.058,.034),[0,-.29,1.29,.92,1]),
        'head':((-.126,.081,.012),[0,-.11,1.17,.97,1]),
        'pelvis':((.031,.031,.009),[0,-.324,1.04,.977,1]),
        'forearmR':((-.28,-.1,.14),[0,.52,1.19,.91,1]),
        'upperArmL':((.32,-.147,.13),[0,-.213,1.05,.84,1]),
        'thighR':((-.361,.077,.038),[0,.218,1.03,.87,1]),
        'shinR':((.412,0,0),[0,-.12,.91,1.07,1]),
        'thighL':((.267,.11,.078),[0,-.17,1.16,.88,1]),
        'footL':((.384,.134,.146),[0,-.16,.92,1.06,1])
    }
    for s,l in sides:
        drive['vanes'+l]=((-.259 if v.ranger or v.fast else .083,s*.162,-s*(.346 if not v.heavy else .096)),[0,.24,1.173,.917,1])
        drive['pauldron'+l]=((.127,s*.106,s*.146),[0,-.13,1.075,.92,1])
    sculpt('Boost',[0,2,6,13,18],drive)
    sculpt('Brake',[0,2,4,7,10],{
       'chest':((-.221/sway,.134,.04),[0,.53,1,.42,0]),'head':((.124,-.083,.019),[0,.471,1,.71,0]),
       'upperArmR':((-.188,.24,-.39),[0,.644,1,.51,0]),'forearmL':((-.239,.061,-.23),[0,.51,.93,1,0]),
       'vanesR':((.317,0,.451),[0,.763,1,.65,0]),'vanesL':((.317,0,-.451),[0,.73,1,.61,0])
    })
    sculpt('Guard',[0,3,7,13],{
       'chest':((.113,-.184,.077),[0,.681,1.16,1]),'head':((.084,.213,-.041),[0,.25,1.071,1]),
       'forearmL':((-.091,-.215,-.137),[0,.461,1.05,1]),
       'pauldronL':((-.143,-.244,.17),[0,.591,1.12,1]),
       'vanesL':((.085,.19,-.178),[0,.28,1.09,1])
    })
    sculpt('Stagger',[0,2,5,9,14],{
       'chest':((-.186,.173,-.119),[0,1,.49,-.13,0]),'head':((-.22,.163,.091),[0,.71,1,.08,0]),
       'forearmR':((.283,.055,.12),[0,.54,1,.12,0]),'upperArmL':((.147,.047,.276),[0,1,.632,-.151,0]),
       'vanesL':((.212,.09,-.214),[0,.39,1,.01,0]),'vanesR':((.18,-.111,.279),[0,.27,1,.137,0])
    })
    sculpt('Settle',[0,2,4,8,12],{
       '@pelvis':((0,-.167,.034),[0,.92,1,-.12,0]),'chest':((.136,.051,.027),[0,.6,1,.32,0]),
       'head':((.142,0,0),[0,.11,.98,.16,0]),'upperArmR':((.192,0,-.183),[0,.621,1,-.11,0]),
       'vanesL':((.171,-.06,-.15),[0,.45,.979,.13,0]),'vanesR':((.171,.06,.15),[0,.45,.979,.13,0])
    })
    recoil={
       'chest':((-.089*v.mass,-.056,.018),[0,.47,1,.177,0]),'head':((.058,.03,0),[0,.37,1,.53,0]),
       'pauldronR':((.193,-.051,-.052),[0,.633,1,.113,0]),
       'forearmR':((-.103,.037,-.061),[0,.81,1,-.12,0])
    }
    for s,l in sides:
        if 'slide'+l in objects:recoil['@slide'+l]=((0,0,-.427 if v.heavy else -.148 if v.fast else -.23),[0,1,.686,-.046,0])
    sculpt('Fire',[0,1,3,6,9],recoil)
    weights=[0,-.357,-.81,.269,1,.52,0]
    for name,blade,wind in [('Cross',1,.18),('Reverse',-1,-.22),('Breaker',1,.39),('Rising',-1,-.31),('Pierce',1,.04)]:
        gain=.277 if name=='Breaker' else .171
        if v.heavy:gain*=.72
        sculpt(name,[0,3,6,10,14,18,24],{
           'chest':((wind*.41,blade*gain,blade*wind*.21),weights),
           'head':((-wind*.28,-blade*gain*.67,-blade*wind*.34),[0,-.24,-.58,.41,.88,.41,0]),
           'upperArmR':((-.069,blade*.104,blade*.146),weights),
           'forearmR':((.176,-blade*.048,wind*.199),[0,-.51,-.94,.05,1,.612,0]),
           'upperArmL':((.172,-blade*.152,blade*.214),weights),
           'forearmL':((-.219,blade*.091,-wind*.136),weights),
           'pauldronR':((-.14,blade*.13,-.127),weights),
           'vanesL':((-.168,.09,-.231),[0,.17,.38,.83,1,.27,0]),
           'vanesR':((-.164,-.08,.221),[0,.26,.45,.57,1,.57,0])
        })
    prime={
        'vanesR':((1.024 if v.heavy else -.077,-.139,.39 if not v.heavy else .038),[0,.23,1.07,.966,1]),
        'vanesL':((.276 if v.heavy else -.084,.139,-.354 if not v.heavy else -.06),[0,.194,1.103,.972,1])
    }
    if v.pt:
        prime['@chamber']=((0,.417,0),[0,.213,1.1,.944,1])
        for s,l in sides:prime['baffle'+l]=((0,.12*s,-.38*s),[0,.162,1.16,.963,1])
    sculpt('Release',[0,3,9,14,18],prime)
