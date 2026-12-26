"""Hi-Nu helmet. Coordinates are taken from the supplied 2098 x 750 orthographic sheet.

A point (x, v, u) is the offset from the front centreline, the height on
the sheet (positive DOWN), and the horizontal coordinate in the side view
(positive AFT). The section through the neck is the existing animation pivot.
One design unit is 0.00175 in the game. Each plate is a closed mesh island.
"""
from pathlib import Path
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
from forge import (Part, material, mats, objects, link, stock, cavities, vec,
                   P, A, H, F, D, G, M)

SCALE = .00175
CENTER = 1082
PIVOT = 564
NECK = (0, 1.997, .403)
BLUE, DARK, ROYAL = 'lazuli', 'midnight', 'enamel'
GOLD = 'electrum'
JADE, GLASS, IRIS = 'emerald', 'emerald-glass', 'emerald-light'
WHITE, PEARL, JOINT = 'arctic', 'mist', 'gasket'
coatings = {
    'sensor': ('004a19', .16, .33, .30), 'receiver': ('007324', .18, .30, .66),
    'phosphor': ('008629', .24, .29, .76), 'prism': ('04d640', .18, .25, .94),
    WHITE: ('eef0f8', .355, .148), PEARL: ('d8ddea', .385, .194),
    BLUE: ('2a38b3', .366, .293), DARK: ('1d3094', .335, .306),
    ROYAL: ('4054da', .288, .26),
    GOLD: ('ffaf03', .385, .645),
    JADE: ('01321e', .216, .47, .10), GLASS: ('00872a', .226, .21, .47),
    IRIS: ('00be33', .35, .25, 1.19), JOINT: ('3e414d', .401, .495)
}


def point(x, v, u):
    return (x*SCALE, (PIVOT-v)*SCALE, (CENTER-u)*SCALE)


def offset(points, dx=0, dv=0, du=0):
    return [(x+dx, v+dv, u+du) for x, v, u in points]


def inset(vertices, k, du=0):
    n = len(vertices)
    cx, cv, cu = (sum(p[i] for p in vertices)/n for i in (0, 1, 2))
    return [(cx+(x-cx)*k, cv+(v-cv)*k, cu+(u-cu)*k+du) for x, v, u in vertices]


def project(contour, depth):
    return [(x, v, depth(x, v) if callable(depth) else depth) for x, v in contour]


def across(half):
    """A symmetrical contour starting on the midline."""
    return [(-x, v, u) for x, v, u in half[:0:-1]] + half


class Helmet(Part):
    def stack(self, rows, color=WHITE, edge=1.6, curve=False, through=False):
        # through=True revolves a closed section around a hole. Unlike a
        # decal, the opening has thickness and a visible inner return.
        if color not in self.indices:
            self.indices[color] = len(self.indices)
        if not through:
            self.skin([[point(*p) for p in row] for row in rows],
                      color, edge*SCALE, curve)
            return
        first = len(self.verts)
        n = len(rows[0])
        assert all(len(row)==n for row in rows)
        for row in rows:
            self.verts.extend(vec(self.matrix @ Vector(point(*p))) for p in row)
            self.fillet.extend([edge*SCALE]*n)
        for j in range(len(rows)):
            a = first+j*n
            b = first+(j+1)%len(rows)*n
            for i in range(n):
                k = (i+1)%n
                self.faces.append((a+i, a+k, b+k, b+i))
                self.ids.append(self.indices[color])
                self.curves.append(curve)

    def plate(self, outline, delta, color=WHITE, edge=1.5):
        self.stack([outline, offset(outline, *delta)], color, edge)

    def front(self, xy, u, thickness, color=WHITE, edge=1.4):
        self.plate(project(xy, u), (0, 0, thickness), color, edge)

    def side(self, uv, x, thickness, color=WHITE, edge=1.4):
        self.plate([(x(u,v) if callable(x) else x, v, u) for u,v in uv],
                   (thickness, 0, 0), color, edge)

    def stroke(self, pts, width=1, color=JOINT, n=5):
        for a,b in zip(pts,pts[1:]):
            self.rod(point(*a), point(*b), width*SCALE, color, n)

    def window(self, outer, inner, depth, color=WHITE, edge=1.2):
        self.stack([outer, inner, offset(inner, *depth), offset(outer, *depth)],
                   color, edge, through=True)

    def make(self):
        mesh=bpy.data.meshes.new('RX93-2 • helmet panels')
        mesh.from_pydata(self.verts, [], self.faces)
        for name in self.indices:
            mesh.materials.append(mats[name])
        for face, material_id, smooth in zip(mesh.polygons, self.ids, self.curves):
            face.material_index=material_id
            face.use_smooth=smooth
        mesh.update()
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.normal_update()
        buckets={}
        for edge in bm.edges:
            angle=edge.calc_face_angle(0)
            if angle<.42:
                continue
            edge.smooth=False
            width=self.fillet[edge.verts[0].index]
            if width and edge.calc_length()>2.5*width:
                buckets.setdefault(width, []).append(edge)
        for width, edges in buckets.items():
            edges=[e for e in edges if e.is_valid]
            if edges:
                bmesh.ops.bevel(bm, geom=edges, offset=width,
                    segments=2 if width>2.3*SCALE else 1, affect='EDGES',
                    material=-1, clamp_overlap=False, loop_slide=False)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts)>4],
                             ngon_method='BEAUTY')
        bm.normal_update()
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        return mesh


def neck(p, mounted):
    # A stepped spindle slides inside the existing chest collar. Only the
    # spindle is omitted when inspecting the unmounted helmet on its own.
    with p.at(z=(CENTER-1050)*SCALE):
        if mounted:
            # Narrow universal joint above the sliding sleeve. The socket
            # and sleeve are below the removable helmet's mounting plane.
            p.cyl(0,-.394,-.065,.049,.446,D,'y',18)
            p.cyl(0,-.361,-.065,.104,.222,F,'y',18)
            p.cyl(0,-.271,-.065,.113,.053,G,'y',18)
            for v in (-.256,-.285,-.369,-.407):
                p.cyl(0,v,-.065,.118,.015,F if v>-.30 else D,'y',18)
            p.cyl(0,-.306,-.065,.113,.022,M,'y',18)
        p.cyl(0,-.158,0,.092,.093,D)
        p.cyl(0,-.214,0,.048,.037,G,'y',12)
        p.cyl(0,-.226,0,.045,.028,F,'y',12)
        p.box(0,-.215,-.078,.093,.037,.081,D,.008,.002)
        p.loft([(-.185,0,0,.274,.295,.031),(-.089,0,.007,.357,.426,.046),
                (.089,0,.012,.445,.452,.054)], D, .006)
    for s in (1,-1):
        with p.at(mirror=s):
            p.side([(970,507),(1135,487),(1132,641),(991,646),(975,632)],99,24,F,2)
            p.side([(1005,555),(1081,543),(1078,656),(1005,655)],93,14,D,1.7)
            p.side([(1018,565),(1040,559),(1040,641),(1018,641)],108,4,JOINT,.9)


def half_dome(sections, half_steps=16):
    rows=[]
    for v, r, fore, aft in sections:
        z=(aft+fore)*.5
        rows.append([(r*math.cos(math.pi*i/half_steps),v,
                      z+.5*(aft-fore)*math.sin(math.pi*i/half_steps))
                    for i in range(half_steps*2)])
    return rows


def calotte(p):
    # Continuous curved skull underneath the split upper cover.
    stations = [(170,38,994,1105),(181,67,960,1132),(201,97,941,1165),
                (225,119,919,1193),(258,140,901,1220),(303,158,886,1241),
                (341,167,885,1253),(395,169,904,1260),(456,164,946,1254),
                (513,151,976,1228),(562,131,1006,1205)]
    p.stack(half_dome(stations, 24),WHITE,0,True)
    def dome(angle,v,pad=0):
        for a,b in zip(stations,stations[1:]):
            if a[0]<=v<=b[0]:
                k=(v-a[0])/(b[0]-a[0])
                _,r,fore,aft=[q+(w-q)*k for q,w in zip(a,b)]
                return (math.cos(angle)*(r+pad),v,
                        (fore+aft)*.5+(.5*(aft-fore)+pad)*math.sin(angle))
        raise ValueError(v)
    for sign in (1,-1):
        with p.at(mirror=sign):
            # Outer lip along the top of the side intake.
            p.side([(1036,385),(1087,342),(1148,323),(1224,311),
                    (1257,334),(1245,363),(1127,384),(1052,404)],
                   lambda u,v: 156-.00147*(u-1062)**2+.084*(v-378), -27, JOINT, 1.8)
            p.side([(1060,376),(1097,346),(1131,337),(1135,356)],
                   lambda u,v:158-.0014*(u-1062)**2+.087*(v-378), -8, M, 1.0)
            # Keep the upper panel and both engraved parting lines conformal
            # to the dome. A narrow dark return is visible below its lip.
            sweep=[(-1.33,294),(-1.12,277),(-.92,266),(-.7,251),(-.46,244),
                   (-.24,240),(-.08,242),(.055,250),(.25,248),(.43,251),
                   (.61,256),(.75,262),(.84,253),(.96,266),(1.1,289),(1.25,306)]
            p.stack([[dome(t,180,-3),dome(t,186,4),dome(t,201,6),
                      dome(t,224,7),dome(t,h-1.4,6),dome(t,h,4),
                      dome(t,h,-4)] for t,h in sweep],WHITE,0,True)
            p.stack([[dome(t,h-3,3.5),dome(t,h+1,4),dome(t,h+4.6,.4),
                      dome(t,h+3,-4)] for t,h in sweep],JOINT,0,True)
            p.stroke([dome(.75,263,2),dome(.72,284,1.1),
                      dome(.685,313,.58),dome(.679,331,1)],1.34,JOINT)
            p.stroke([dome(-.88,264,1),dome(-.93,286,.58),
                      dome(-.91,319,.35)],1.23,JOINT)


def mask(p):
    # Open stepped gills. Separate beveled bridges leave the three actual
    # vent throats clear all the way down to the graphite plenum behind them.
    def nose(v):
        return 793 + max(0,v-500)*.197 + max(0,500-v)*.14
    def bridge(v, lift=6):
        return across([(0,v,nose(v)),(11,v,nose(v)+.6),
                       (27,v+lift,nose(v+lift)+6.4)])
    def back(row):
        return offset(row,du=46)
    for a,b in [(478,499),(508,519),(528,539),(548,582)]:
        upper=bridge(a,5 if a==478 else 6)
        lower=bridge(b,5 if b==582 else 6)
        if b==582:
            lower=across([(0,582,nose(582)),(12,582,nose(582)+.6),(27,600,820)])
        p.stack([[a1,b1,b2,a2] for a1,b1,b2,a2 in zip(upper,lower,back(lower),back(upper))],WHITE,1.18,True)
    p.front([(-34,487),(34,487),(35,561),(-35,563)],
            lambda x,v:nose(v)+9+abs(x)*.217,52,G,1)
    for y in (499,519,539):
        line=bridge(y+6.4)
        p.stroke(offset(line,du=7.2),1.48,F,6)
        p.stroke(offset(line,du=8.6,dv=-3.9),1.21,D,6)
    # The wraparound side planes continue the centre ridges.
    for sign in (1,-1):
        with p.at(mirror=sign):
            p.stack([[(26.75,483,802.7),(50,489,811),(76,496,827),
                      (71,501,887),(26.75,488,881)],
                     [(26.75,531,805.6),(50,536,815),(72,538,832),
                      (69,542,888),(26.75,536,890)],
                     [(26.75,569,813),(45,583,826),(67,574,847),
                      (63,577,894),(26.75,574,889)],
                     [(26.75,600,819.9),(34,626,845),(44,613,858),
                      (45,612,892),(26.75,606,885)]],WHITE,0,True)
            p.stack([[(70,490,841),(89,496,867),(98,532,899),(81,543,877)],
                     [(57,569,849),(80,553,875),(84,570,906),(71,580,892)],
                     [(33,627,845),(42,625,856),(57,621,886),(40,643,866)]],PEARL,0,True)
            p.front([(9,577),(23,578),(36,621),(35,629),(25,614),(14,594)],
                    lambda x,v: 844+(v-576)*.26,68,PEARL,1.22)
    # Lower blue chin with a narrow flat nose, two raked cheek facets and
    # a real dark metal collar at the joint with the mask.
    p.front([(-26,626),(-24,581),(-15,573),(15,573),(24,581),(26,626)],831,62,D,1.7)
    def chin(v,a,b,u,rear):
        return [(-a,v,u),(a,v,u),(b-3,v,u+9),(b,v,u+22),
                (b*.81,v,rear),(-b*.81,v,rear),(-b,v,u+22),(-b+3,v,u+9)]
    p.stack([chin(583,9,18,832,909),chin(642,14,36,784,901),
             chin(660,14,33,786,868),chin(701,15,23,790,819)],BLUE,1.44)
    p.front([(-9,588),(9,588),(14,641),(-14,641)],
            lambda x,v:831-(v-583)*.816,4,ROYAL,.8)


def optics(p):
    p.front([(-123,391),(123,391),(121,461),(68,491),(0,475),
             (-68,491),(-121,461)],lambda x,v:842+abs(x)*.965,130,G,0)
    for sign in (1,-1):
        with p.at(mirror=sign):
            p.front([(37,483),(66,483),(93,468),(83,514),(54,520)],
                    lambda x,v:840+x*.59,80,PEARL,1.8)
            p.front([(101,411),(123,409),(124,450),(118,461),(112,462),(98,467)],
                    lambda x,v:936+(x-98)*.936,52,D,1.8)
            p.stack([[(118,411,934),(142,410,951),(152,415,974),(126,422,989)],
                     [(119,446,944),(145,451,957),(152,449,977),(132,453,991)],
                     [(111,455,943),(140,462,958),(146,467,968),(129,471,980)]],PEARL,1.45)
            # Three nested glass facets inside an angular, recessed eyecup.
            datum=lambda x,v:815+x*1.095+(v-442)*.13
            housing=[(11,444),(109,398),(118,445),(105,461),(65,481),(20,467)]
            p.front(housing,lambda x,v:datum(x,v)+7.6,72,D,1.68)
            socket=project([(21,442),(89,414),(104,443),(63,467),(27,461)],datum)
            iris=project([(27,444),(87,422),(97,442),(61,462),(31,458)],datum)
            p.window(socket,iris,(0,0,16),G,1.12)
            p.plate(offset(iris,du=1.72),(0,0,14),JADE,1.)
            p.stack([inset(iris,.96,1.6),inset(iris,.84,-1.7),inset(iris,.64,-2.8)],GLASS,.4)
            p.stack([inset(iris,.80,-2.56),inset(iris,.71,-3.5),
                     inset(iris,.53,-4.22)],'phosphor',.31)
            p.stack([inset(iris,.68,-3.41),inset(iris,.5,-4.93),
                     inset(iris,.28,-5.2)],IRIS,.28,True)
            p.front([(44,448),(79,432),(82,433),(56,447)],
                    lambda x,v:datum(x,v)-5.42,2.2,'prism',.34)
            # White orbit sill and a graphite separation line above the mask.
            p.stack([[(0,463,815),(0,479,816),(0,493,850),(0,467,913)],
                     [(25,470,848),(25,481,841),(25,489,871),(25,477,938)],
                     [(65,481,885),(65,495,874),(65,516,929),(65,489,962)],
                     [(105,457,937),(105,474,938),(105,491,970),(105,461,994)],
                     [(119,439,954),(119,461,969),(119,462,982),(119,449,997)]],PEARL,1.45)
            p.stroke([(1,477,814),(25,482,841),(64,495,873),(105,474,936)],1,JOINT)
            # Angled main visor; the lower edge overhangs the camera.
            p.stack([[(5,454,764),(5,465,775),(5,465,819),(5,353,890),(5,330,819)],
                     [(57,380,854),(57,440,833),(57,441,868),(57,345,942),(57,310,909)],
                     [(111,366,918),(111,419,903),(111,419,952),(111,340,990),(111,316,957)],
                     [(144,352,983),(144,415,957),(144,416,1004),(144,346,1024),(144,333,1001)],
                     [(166,371,1030),(166,404,1020),(166,405,1041),(166,365,1055),(166,342,1039)]],WHITE,2.05)
            p.stroke([(110,351,929),(110,378,914),(107,392,907),
                      (112,400,909),(112,423,903)],1.04,JOINT)
            p.stroke([(145,368,977),(144,401,961),(146,414,960)],.86,A)


def mandibles(p):
    for sign in (1,-1):
        with p.at(mirror=sign):
            # The outer cheek is a continuous folded strip. Its long lower
            # return covers the jaw hinge but leaves the dark neck visible.
            p.stack([[(142,405,978),(171,375,1022),(174,388,1068),(149,420,1112),
                      (113,418,1083),(103,426,995)],
                     [(136,457,969),(169,449,1025),(170,460,1070),(151,468,1110),
                      (114,473,1079),(96,486,975)],
                     [(126,548,930),(166,526,1024),(169,553,1070),(153,558,1102),
                      (112,578,1060),(97,583,969)],
                     [(110,642,916),(143,605,994),(157,603,1043),(137,605,1056),
                      (105,633,990),(97,657,934)],
                     [(93,700,886),(115,684,917),(135,662,957),(128,670,968),
                      (105,695,913),(82,690,915)]],WHITE,1.89)
            p.stack([[(91,536,895),(103,538,910),(124,548,950),(86,563,960)],
                     [(90,655,885),(105,660,912),(117,654,940),(88,669,943)],
                     [(90,700,880),(101,696,899),(112,687,919),(87,699,890)]],P,.53)
            # A long inset slot follows the lower jaw. Both rails stand
            # proud of the throat so the slit survives at grazing angles.
            wall=lambda x,v:889+(x-95)*.95-(v-579)*.102
            outer=project([(88,565),(125,550),(117,656),(90,682)],wall)
            inner=project([(96,578),(111,572),(106,651),(97,664)],wall)
            p.window(outer,inner,(0,0,18),P,1.38)
            p.plate(offset(inner,du=4),(0,0,14),G,1.02)
            p.stroke(offset(inner[:2],du=1.7),.9,M)
            # Upper cheek bridge running out from under each eye.
            p.stack([[(79,500,870),(91,496,870),(113,501,885),(109,532,942),(82,523,924)],
                     [(102,477,909),(114,470,905),(137,483,935),(132,518,956),(110,518,937)],
                     [(119,449,952),(146,447,959),(156,457,974),(138,501,985),(114,500,975)],
                     [(124,421,958),(148,415,960),(158,446,982),(151,471,996),(115,451,981)]],P,1.82)
            p.stack([[(80,501,873),(116,496,880),(137,476,947),(142,486,968),(97,522,960),(79,525,897)],
                     [(81,523,875),(114,520,883),(135,512,944),(136,513,952),(96,550,941),(80,549,896)],
                     [(83,588,876),(111,574,884),(134,558,938),(131,567,946),(99,584,928),(83,588,890)]],WHITE,1.72)
            ur=lambda x,v:870+(x-83)*.30+(v-500)*.023
            face=project([(80,500),(114,496),(112,569),(82,587)],ur)
            hole=project([(91,511),(105,508),(104,558),(92,566)],ur)
            p.window(face,hole,(0,0,9),WHITE,1.32)
            p.plate(offset(hole,du=2.5),(0,0,11),G,.7)
            p.stroke(offset(hole[1:3],du=1.2),.9,M)
            # Fine transition between the cheek bridge and side cover.
            p.stroke([(146,418,958),(151,450,967),(152,460,974)],1.02,JOINT)
            p.stroke([(113,569,884),(134,558,938)],.9,F)
            p.stroke([(154,453,970),(156,462,974),(138,495,955),(134,556,937)],1.04,JOINT)
            p.stroke([(138,495,955),(135,553,940)],.84,PEARL)


def pickups(p):
    # Recessed glass. Each layer has its own exposed bevel. The two pickups
    # look in opposite directions and sit at different rake angles.
    for rear in (False,True):
        base=(lambda x,v:1194+(v-165)*(.961 if v>=165 else 2.60)) if rear else (lambda x,v:901-(v-151)*.074)
        d=-1 if rear else 1
        v0=168 if rear else 163
        def shape(w, v, foot, end, r, h):
            return project([(-w+r,v),(w-r,v),(w,v+r),(foot,end-r),
                            (foot-r,end),(-foot+r,end),(-foot,end-r),(-w,v+r)],
                           lambda x,y:base(x,y)+d*h)
        brow=shape(32,141 if not rear else 147,43,242 if not rear else 251,7,3)
        lip=shape(27,v0-5,33,230,6,-.2)
        cut=shape(22,v0,27,227,4,-.2)
        p.window(brow,lip,(0,0,d*18),P,1.9)
        p.window(lip,cut,(0,0,d*12),PEARL,1.45)
        p.plate(offset(cut,du=d*2.3),(0,0,d*22),G,1.6)
        p.stack([shape(19,v0+4,23,223,4,3.1),shape(16,v0+7,20,219,3,1.3),
                 shape(15,v0+9,17,217,3,1)],JADE,1)
        p.stack([shape(13,v0+10,17,216,3,1.1),shape(11,v0+13,15,214,3,.2)],
                GLASS if not rear else 'sensor',.65)
        # A raked objective and a narrow collector at the lower edge;
        # each of the small inner planes picks up a different reflection.
        p.stack([shape(10,v0+14,14,213,2,.72),shape(9,v0+19,13,212,2,-.8),
                 shape(8,v0+27,12,210,2,-1.35)],'sensor' if rear else 'receiver',.42,True)
        p.stack([shape(6,v0+32,11,211,2,-1),shape(5,206,8,212,2,-1.73)],
                'receiver' if rear else 'phosphor',.35)
        p.plate(shape(8,210,10,212,1,-2.08),(0,0,2.25*d),GLASS if rear else IRIS,.24)
        if not rear:
            p.front([(-1.25,140),(1.25,140),(1,143),(-1,143)],905,10,H,.27)


def crown(p):
    # Raised structural spline from the front scanner to the tail.
    # Each station is a cross section through the width of the helmet.
    def track(rows, color=WHITE, bevel=2):
        profile=[]
        for u,v,w,v2,u2 in rows:
            profile.append([(-w+8,v,u),(w-8,v,u),(w,v+9,u),(w+4,v2-5,u2),
                            (w-3,v2,u2),(-w+3,v2,u2),(-w-4,v2-5,u2),(-w,v+9,u)])
        p.stack(profile,color,bevel)
    track([(926,152,28,253,919),(968,130,29,225,953),
           (1006,126,30,213,1000),(1114,149,31,226,1089),
           (1184,181,32,263,1158),(1255,250,36,332,1217)],F,2.4)
    track([(907,145,32,253,903),(963,123,34,228,955)],WHITE,1.72)
    track([(966,120,34,234,960),(1003,115,36,219,994)],P,1.65)
    track([(1004,117,33,224,996),(1086,128,35,234,1088),
           (1138,149,37,246,1151)],PEARL,1.56)
    track([(1140,151,37,245,1154),(1160,158,37,254,1175),
           (1203,181,39,269,1196),(1251,228,42,293,1221)],WHITE,1.45)
    track([(1254,228,42,294,1224),(1275,248,44,304,1239)],P,1.52)
    for s in (1,-1):
        with p.at(mirror=s):
            p.stroke([(35,142,1093),(36,155,1123),(37.5,165,1141),
                      (40.5,226,1154)],1.19,JOINT)
            p.stroke([(34.8,126,965),(36.9,143,964),(39,202,956)],1.28,JOINT)
            p.side([(1139,153),(1202,184),(1251,230),(1219,281),(1156,238)],
                   lambda u,v:37+(v-149)*.062, -21,PEARL,1.48)
            p.stroke([(42.5,232,1253),(45,273,1236)],1.12,M)
    pickups(p)


def diadem(p):
    # Centre block has a pentagonal top facet and two folded lower planes.
    # The edges follow both the front elevation and the wedge seen in profile.
    def row(v,a,u,b,vb,ub,c,vc,uc,tail):
        return [(-a,v,u),(a,v,u),(b,vb,ub),(c,vc,uc),
                (c-6,vc+6,tail),(-c+6,vc+6,tail),(-c,vc,uc),(-b,vb,ub)]
    p.stack([row(235,23,849,34,239,866,39,244,892,935),
             row(248,24,815,34,255,824,43,262,856,926),
             row(325,33,768,43,328,781,51,345,829,900),
             row(370,4,740,44,331,781,53,353,817,891),
             row(417,3.5,747,42,387,777,48,412,798,842),
             row(471,3,757,7,467,763,10,460,772,793)],BLUE,.71)
    for s in (1,-1):
        with p.at(mirror=s):
            p.side([(833,267),(852,259),(832,306),(807,331)],
                   lambda u,v:40.8+(v-251)*.112,3.4,DARK,.65)
            p.stroke([(45,299,831),(45,300,837),(48,320,825)],.84,DARK)
            p.stroke([(27,314,774),(27,323,768)],.95,DARK)
    # Fine inlaid inspection marks, centred keyway and top slot.
    p.front([(-9,253),(9,253),(6,259),(-6,259)],lambda x,v:812-(v-251)*.609,4,DARK,.6)
    p.front([(-6,254),(6,254),(5,256),(-5,256)],lambda x,v:811-(v-251)*.609,2,ROYAL,.32)
    p.front([(-2.45,383),(2.45,383),(1.95,424),(-1.95,424)],
            lambda x,v:740.5+(v-382)*.167,4,DARK,.72)
    p.front([(-1.27,385),(1.27,385),(1.03,419),(-1.03,419)],
            lambda x,v:739+(v-382)*.167,4,'indigo',.42)


def antennae(p):
    for s in (1,-1):
        with p.at(mirror=s):
            # Rear gold blade. Its spine sweeps back almost as far as the
            # primary white spar; the two blades clear at the top.
            def gold(x,v,u,w,r):
                return [(x-w,v,u),(x-.4*w,v,u-5*r),(x+.8*w,v,u+3*r),
                        (x+w,v,u+19*r),(x+.22*w,v,u+36*r),(x-w,v,u+21*r)]
            p.stack([gold(72,350,902,14,1.5),gold(72,302,879,22,1.8),
                     gold(69,268,866,20,1.8),gold(97,191,994,12,1.3),
                     gold(138,86,1135,2.5,.19)],GOLD,.32)
            # Small heel under the main spar.
            p.stack([gold(109,353,919,12,.64),gold(120,318,935,13,1.43),
                     gold(136,274,983,10,.79),gold(124,220,1044,2,.125)],GOLD,.24)
            # A section through the white outer blade has an airfoil profile.
            # Three projected rails meet at its small squared tip.
            def blade(a,b,c,thick):
                return [a,b,c,(c[0],c[1],c[2]+thick),
                        (b[0],b[1],b[2]+thick*1.65),
                        (a[0],a[1],a[2]+thick*.75)]
            p.stack([
                blade((35,321,824),(46,353,799),(41,417,802),34),
                blade((79,284,868),(93,315,875),(89,377,856),31),
                blade((131,238,940),(147,266,945),(128,341,891),28),
                blade((169,200,993),(181,224,983),(144,305,910),21),
                blade((188,181,1014),(191,216,998),(183,263,956),15),
                blade((200,170,1026),(195,220,1003),(197,257,971),13),
                blade((240,129,1079),(237,159,1065),(245,195,1056),10),
                blade((350,20,1210),(353,22,1213),(356,25,1215),4)
            ],P,0,True)
            # Split base fairing, with a tapered dark slit and feathered rim.
            slope=lambda x,v:747+x*1.293+(v-365)*.125
            p.front([(48,309),(52,308),(120,247),(150,222),
                     (85,313),(56,384),(41,402)],slope,39,WHITE,1.6)
            p.front([(49,404),(57,372),(94,307),(137,255),(120,308),
                     (105,345)],lambda x,v:slope(x,v)+3,29,PEARL,1.29)
            p.front([(59,375),(70,334),(124,271),(90,318)],
                    lambda x,v:slope(x,v)-3,13,JOINT,.7)
            p.front([(63,364),(74,334),(117,280),(80,335)],
                    lambda x,v:slope(x,v)-5,9,G,.39)
            p.stroke([(181,259,951),(180,244,964),(177,221,977)],1.05,H)
            p.stroke([(187,256,962),(199,248,970),(242,190,1057),(354,25,1215)],
                     .95,PEARL)


def intakes(p):
    for s in (1,-1):
        with p.at(mirror=s):
            # The intake is cut on the diagonal between cheek and ear, with
            # a turned return. All five vanes continue into the dark throat.
            outer=[(156,411,1025),(209,427,1076),(220,436,1103),
                   (238,520,1143),(230,536,1134),(191,600,1057),
                   (165,610,1030),(155,594,1022)]
            middle=[(159,419,1025),(204,433,1066),(215,443,1086),
                    (231,519,1120),(222,536,1110),(185,592,1048),
                    (165,601,1031),(157,590,1026)]
            inner=[(163,435,1023),(194,446,1058),(200,451,1066),
                   (213,519,1092),(205,530,1083),(182,556,1056),
                   (167,572,1037),(162,561,1028)]
            p.stack([outer,middle,inner,offset(inner,-10,0,18),
                     offset(outer,-12,0,23)],PEARL,.72,through=True)
            p.stack([offset(middle,-.2,0,-.65),offset(inner,.25,0,-.8),
                     offset(inner,-1,0,2.5),offset(middle,-1,0,3)],
                    WHITE,.45,through=True)
            p.plate(offset(inner,-5,0,12),(-12,0,10),G,1.45)
            # A fixed inner return masks the cut ends of the vanes in profile.
            p.side([(1026,440),(1042,445),(1047,548),(1038,568),
                    (1036,545),(1025,540),(1025,517),(1036,512),(1034,460),(1026,458)],
                   161,5,JOINT,.94)
            p.side([(1028,517),(1037,514),(1039,543),(1028,538)],166,2.15,H,.73)
            p.stroke(outer[:4],1.44,JOINT)
            p.stroke([(157,411,1026),(205,427,1075),(224,439,1101)],1.21,H)
            for x1,x2,v,dh in [(162,198,453,9),(162,202,477,8),
                      (163,207,501,6),(163,209,525,4),(164,188,547,4)]:
                def vane(x,u,y):
                    return [(x-2,y-5,u+5),(x+1,y,u),(x+1,y+4,u+1),
                            (x-5,y+4,u+11),(x-9,y-6,u+15)]
                p.stack([vane(x1,1041,v+dh),vane(x2,1031+1.24*(x2-165),v)],JOINT,.82)
            # Main ear shell. The design has a high rear shoulder and a
            # large taper across the lower facet, with the return vent below.
            front=[(137,373,1052),(174,369,1083),(205,390,1098),
                   (221,435,1109),(238,516,1145),(220,552,1108),
                   (191,601,1062),(158,607,1057),(137,524,1052)]
            peak=[(97,334,1158),(150,338,1176),(194,351,1187),
                  (220,394,1194),(240,518,1199),(214,571,1178),
                  (185,604,1142),(148,613,1141),(102,533,1151)]
            back=[(57,325,1228),(121,327,1242),(163,344,1250),
                  (185,376,1267),(197,484,1310),(169,512,1292),
                  (109,535,1241),(103,570,1224),(61,523,1253)]
            p.stack([front,peak,back],WHITE,1.25,True)
            # Edge break between the rim and the large white temple.
            p.stack([[(146,374,1013),(165,375,1028),(180,416,1029),
                      (159,416,1021),(148,414,1005)],
                     [(158,351,1060),(181,361,1070),(211,429,1078),
                      (182,424,1069),(153,388,1044)],
                     [(135,347,1129),(168,337,1139),(207,384,1133),
                      (202,439,1118),(136,391,1126)]],WHITE,1.76)
            p.stroke([(215,432,1106),(221,439,1117),(235,491,1138),
                      (234,499,1133),(238,521,1145),(191,600,1057)],1.15,JOINT)
            p.stroke([(221,435,1113),(234,482,1137),(233,489,1136)],1.25,PEARL)
            # Camera assist housing on each temple, just above the cheek.
            p.stack([[(139,359,981),(146,353,989),(167,369,1009),(152,389,1020),(138,378,1000)],
                     [(137,327,1006),(150,312,1028),(178,341,1053),(166,375,1037),(145,365,1005)],
                     [(132,315,1029),(144,304,1055),(163,327,1087),(162,351,1055),(143,355,1019)]],JOINT,0)
            p.stack([[(147,346,985),(157,341,987),(170,357,1009),(160,380,1018),(149,370,992)],
                     [(143,318,1018),(155,307,1032),(179,330,1064),(169,352,1042),(151,359,1014)],
                     [(140,312,1033),(155,306,1050),(174,324,1080),(166,337,1060),(148,344,1037)]],PEARL,1.75)
            p.stroke([(148,318,1020),(160,316,1036),(177,331,1060),(169,349,1042)],1.13,F)
            p.stroke([(152,319,1012),(162,315,1028),(177,330,1058)],1,P)


def nape(p):
    # Central occipital carrier, stepped latch and blue removable pack.
    p.front([(-36,273),(36,273),(59,353),(72,531),
             (45,604),(-45,604),(-72,531),(-59,353)],
            lambda x,v:1241+.119*(v-300),-91,F,2)
    p.stack([[(x, v, u) for x,v in [(-23,300),(23,300),(57,335),(41,443),
                                     (-41,443),(-57,335)]] for u in (1233,1272)],JOINT,2)
    for s in (1,-1):
        with p.at(mirror=s):
            p.stack([[(0,302,1269),(26,302,1269),(53,330,1261),
                      (57,359,1264),(0,351,1244)],
                     [(0,314,1287),(23,314,1287),(49,337,1277),
                      (48,360,1270),(0,357,1260)],
                     [(0,372,1289),(22,372,1289),(42,401,1284),
                      (46,415,1277),(0,413,1275)]],H,1.35)
            p.stroke([(0,312,1286),(21,312,1286),(47,338,1281)],1.4,JOINT)
            p.front([(21,366),(43,351),(48,386),(35,427),(29,428)],1290,-24,H,1.1)
    p.front([(-11,311),(11,311),(9,318),(-9,318)],1290,-11,JOINT,.7)
    p.front([(-8,312),(8,312),(7,315),(-7,315)],1291,-3,A,.4)
    p.front([(-24,383),(24,383),(33,429),(-33,429)],1296,-23,F,1.34)
    def rail(v,width,mid,u,heel):
        return [(-mid,v,u),(mid,v,u),(width-4,v,u-7),(width,v,u-21),
                (width-8,v,heel),(-width+8,v,heel),(-width,v,u-21),(-width+4,v,u-7)]
    p.stack([rail(420,39,25,1315,1262),rail(486,56,32,1352,1273),
             rail(562,64,42,1322,1267),rail(601,52,32,1308,1259)],BLUE,2.4)
    p.front([(-28,580),(28,580),(33,602),(-33,602)],
            lambda x,v:1319-(v-580)*.41,-13,DARK,1.35)
    p.front([(-26,582),(26,582),(30,602),(-30,602)],
            lambda x,v:1320-(v-580)*.41,-10,G,.8)
    p.front([(-23,591),(23,591),(26,600),(-26,600)],
            lambda x,v:1317-(v-590)*.4,-6,F,1)
    # The two lower skirts wrap around the removable pack.
    for sign in (1,-1):
        with p.at(mirror=sign):
            # The lip steps down at the outer corners. Keep its broad
            # rear face uninterrupted; the split is on the outboard flank.
            p.stack([[(1.1,560,1291),(90,538,1290),(114,536,1283),(163,532,1252),
                      (190,557,1207),(197,579,1167),(152,579,1116),(1.1,543,1135)],
                     [(1.1,631,1313),(94,634,1317),(114,651,1312),(172,644,1280),
                      (187,643,1240),(197,640,1168),(149,637,1151),(1.1,614,1137)],
                     [(1.1,660,1306),(94,664,1309),(114,671,1306),(174,663,1264),
                      (189,647,1243),(197,645,1172),(151,646,1157),(1.1,652,1167)]],WHITE,1.91)
            p.stroke([(190,556,1206),(187,642,1240),(189,648,1243)],1.25,JOINT)
            p.stack([[(84,570,1304),(119,549,1293),(175,557,1260),(177,566,1232),
                      (100,566,1236),(82,562,1257)],
                     [(91,586,1310),(118,558,1290),(174,576,1268),(179,584,1234),
                      (108,583,1232),(87,585,1268)]],PEARL,1.3)
            # Rear exhaust cutout and two slats below each rear cheek.
            def aft(x,v):
                return 1297-.48*(x-112)+.028*(v-525)
            frame=project([(102,483),(191,502),(190,578),(110,551)],aft)
            grille=project([(113,502),(182,520),(181,556),(114,535)],aft)
            p.window(frame,grille,(0,0,-27),PEARL,1.3)
            p.plate(offset(grille,du=-3.4),(0,0,-19),G,1.1)
            for y in (508,523):
                p.front([(119,y),(176,y+16),(177,y+24),(119,y+8)],
                        lambda x,v:aft(x,v)+1.75,-12,F,.98)
                p.stroke([(119,y+3,aft(119,y)+2),(176,y+19,aft(176,y)+2)],.95,M)
            # Upper rear plate continues across the side cowling.
            p.stack([[(53,320,1267),(88,322,1259),(123,329,1245),
                      (156,343,1222),(168,357,1185),(108,344,1169),
                      (61,331,1182),(43,326,1228)],
                     [(38,428,1305),(70,424,1309),(149,413,1288),
                      (189,429,1276),(224,446,1207),(204,435,1164),
                      (103,436,1153),(68,429,1228)],
                     [(50,479,1325),(79,475,1323),(164,480,1309),
                      (195,490,1286),(240,525,1195),(216,539,1166),
                      (110,516,1186),(69,522,1247)],
                     [(52,492,1318),(85,487,1316),(166,498,1299),
                      (187,506,1282),(228,545,1183),(210,559,1170),
                      (112,536,1188),(67,520,1266)]],WHITE,2.05)
            p.stack([[(48,455,1313),(108,455,1294),(114,479,1289),(101,477,1258),(48,452,1269)],
                     [(54,486,1320),(109,492,1308),(114,498,1300),(106,509,1275),(59,498,1281)],
                     [(60,561,1302),(91,557,1306),(110,533,1294),(100,540,1253),(65,551,1270)]],PEARL,1.62)
            p.stroke([(53,323,1267),(43,381,1288),(37,426,1306),(52,481,1326),
                      (62,562,1304),(86,560,1308)],1.45,JOINT)
            p.stroke([(123,330,1246),(148,414,1290),(155,445,1300),(164,451,1305),
                      (170,478,1309),(168,499,1299)],1.29,JOINT)
            p.stroke([(136,360,1261),(143,386,1272)],1.25,PEARL)
            p.stroke([(154,447,1301),(157,448,1304),(165,476,1311)],1.52,JOINT)
            p.stroke([(168,447,1295),(177,472,1299)],.91,A)
            p.stroke([(70,326,1253),(81,313,1240),(94,313,1237),(99,326,1233)],2.2,H)


def build_head(mounted=True):
    for name, props in coatings.items():
        if name not in mats:
            mats[name]=bpy.data.materials.get(name) or material(name,props)
    p=Helmet()
    neck(p, mounted)
    calotte(p)
    optics(p)
    mask(p)
    mandibles(p)
    crown(p)
    diadem(p)
    antennae(p)
    intakes(p)
    nape(p)
    return p.make()


def helmet():
    return link('head','chest',NECK,mesh=build_head())


def fit_existing():
    """Exchange only the head mesh. Keep the original rig, NLA and body bakes."""
    from export_glb import export
    target = Path(os.environ.get('HINU_OUT',Path(__file__).resolve().parent/'out')).resolve()
    target.mkdir(parents=True,exist_ok=True)
    bpy.context.scene.frame_set(0)
    head = bpy.data.objects['head']
    assert head.parent.name == 'chest' and (head.location-vec(NECK)).length < .0001
    objects.clear()
    objects['head'] = head
    mats.clear()
    for name, params in stock.items():
        mats[name] = bpy.data.materials.get(name) or material(name,params)
    prior = head.data
    head.data = build_head()
    if prior.users == 0:
        bpy.data.meshes.remove(prior)
    head.data.name = 'RX93-2 • helmet panels'
    cavities(max(1, int(os.environ.get('HINU_RAYS', '48'))))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(target/'Hi-Nu.blend'), compress=True)
    export(target)


if __name__ == '__main__':
    fit_existing()
