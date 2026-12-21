"""BNR34 rear pressings and inserts. Dimensions in metres, depth measured aft."""
from math import cos, sin, pi, radians
import bpy
from coachwork import (blue, bumper_end, curved, ease, loft, materials, objects,
                       rounded, seal, skin_tree, split, trim, width_at)
from details import alloy, metal, dark, turned


def rail_depth(x):
    return 2.255-.024*x*x-.018*ease(.664,.796,abs(x))


def surround(line):
    # The upper fascia runs in one piece under the lid and both clusters.
    # Roll the ends into the quarter panels, above the bumper highlight.
    shoulder = [(2.052,.685),(2.047,.661),(2.04,.628),(2.034,.604),
                (2.028,.596),(2.017,.591)]
    rows = []
    for z, inset in [(.596,.023),(.605,.004),(.615,0),(.629,-.001),
                     (.649,0),(.678,.001),(.682,.002),(.684,.004),(.685,.018)]:
        # Carry the end right up to the sloping joint. The backing panel
        # must stay behind this radius all the way around the corner.
        joint = next(a+(b-a)*(z-za)/(zb-za) for (a,za),(b,zb) in
                     zip(shoulder,shoulder[1:]) if zb<=z<=za)
        edge = width_at(-joint,z)+.001
        half = [(i*.042,-rail_depth(i*.042)+inset,z) for i in range(1,18)]
        half += [(x,-d+inset,z) for x,d in [(.744,2.231),(.769,2.219),(.79,2.203),
                  (.808,2.184),(.823,2.161),(.834,2.135),(.841,2.109)]]
        half += [(width_at(-joint-.036,z)+.0014,-joint-.036,z),(edge-.0005,-joint-.006,z),
                 (edge,-joint,z),(edge-.011,-joint+.001,z)]
        rows.append(half+[(-x,y,z) for x,y,z in reversed(half)])
    loft('Rear finisher',rows,blue)
    # A shallow barrel across the lid and a narrow highlight above the lock.
    # The outer edge follows the arc of the inner indicator.
    lid = []
    levels = [(.685,2.244,.373),(.688,2.255,.378),(.692,2.259,.381),(.700,2.260,.382),
              (.734,2.261,.382),(.78,2.260,.382),(.798,2.259,.383),(.819,2.258,.389),
              (.834,2.257,.397),(.844,2.256,.407),(.854,2.254,.424),(.86,2.253,.44),
              (.873,2.249,.476),(.879,2.248,.494),(.883,2.248,.506),(.901,2.245,.555),
              (.912,2.241,.576),(.921,2.236,.586),(.929,2.228,.591),(.938,2.213,.593),
              (.945,2.197,.595),(.953,2.171,.595),(.960,2.134,.595),(.965,2.08,.595)]
    for z,depth,half in levels:
        lid.append([(u*half,-depth+.027*(u*half)**2,z)
                    for u in (-1,-.996,-.986,-.96,-.84,-.63,-.35,0,.35,.63,.84,.96,.986,.996,1)]
                   + [(half*.98,-2.045,z-.001),(-half*.98,-2.045,z-.001)])
    loft('Boot lid',lid,blue)
    line([(.38*i/12,-2.254+.027*(.38*i/12)**2,.685) for i in range(-12,13)],.0019)
    shell = skin_tree(objects['Body • quarter panels & hood'])
    lid = skin_tree(objects['Boot lid'])
    fascia = skin_tree(objects['Rear finisher'])
    for s in (-1,1):
        outline = [(x,.687) for x in (.839,.834,.82,.79,.744,.713,.679,.641,
                                      .605,.569,.532,.495,.451,.402)]
        outline += [(.393,.690),(.388,.695)]
        outline += [(w+.005,z) for z,d,w in levels[4:19]]
        outline += [(.605,.935),(.647,.936),(.703,.934),(.734,.929),(.757,.919),(.788,.899),
                    (.814,.866),(.829,.825),(.836,.784),(.839,.734),(.84,.701)]
        # A crowned face with a rolled edge. Concentric stations keep
        # the fillet normals independent of triangulation on the face.
        def point(x,z,k=1,offset=0):
            x = .598+(x-.598)*k
            z = .8+(z-.8)*k
            depth = 2.266-.027*x*x-.27*(z-.8)**2-.015*ease(.695,.797,x)-.119*max(0,(x-.748)/.092)**3.6
            return s*x,-depth+offset,z
        profile = [(.965,.11),(.998,.013),(1,.006),(.998,.003),(.99,.001),
                   (.975,0),(.92,0),(.84,0),(.74,0),(.62,0),(.48,0),(.32,0),(.14,0)]
        carrier = loft('Lamp carrier',[[point(x,z,k,d) for x,z in outline] for k,d in profile],blue)
        pod = skin_tree(carrier)
        path = [point(x,z,1,.003) for x,z in outline[4:31]]
        # Sweep from the upright face around the crown and onto the
        # triangulated deck, keeping the seam above both pressings.
        for i in range(25):
            a = .55+(pi/2-.55)*i/24
            dy,dz = -cos(a),sin(a)
            origin = (s*.595,-2.16+.2*dy,.892+.2*dz)
            points = [hit for tree in (lid,shell,pod) if
                      (hit:=tree.ray_cast(origin,(0,-dy,-dz))[0]) is not None]
            hit = max(points,key=lambda p:p.y*dy+p.z*dz)
            path.append((hit.x,hit.y+.00035*dy,hit.z+.00035*dz))
        for i in range(1,69):
            y = -2.16+.009*i
            x = s*.595
            h = max(hit.z for tree in (lid,shell) if
                    (hit:=tree.ray_cast((x,y,1.3),(0,0,-1))[0]) is not None)
            path.append((x,y,h+.0003))
        line(path,.0018)
        # Cast out from the quarter radius so the seam stays on the
        # surface as it turns from the rear face onto the side.
        path = []
        for i in range(41):
            a = .36+(pi/2-.36)*i/40
            dx,dy = s*sin(a),-cos(a)
            points = [hit for tree in (pod,shell,fascia) if
                      (hit:=tree.ray_cast((s*.65+.46*dx,-2.052+.46*dy,.688),
                                         (-dx,-dy,0))[0]) is not None]
            hit = max(points,key=lambda p:p.x*dx+p.y*dy)
            path.append((hit.x+.0005*dx,hit.y+.0005*dy,.686))
        # Blend the quarter edge into the dropping bumper seam.
        path[-1] = (s*(width_at(-2.052,.685)+.0018),-2.052,.685)
        line(path,.002)
        # The bumper split descends from the lower outside corner of the lamps.
        path = shoulder+[(d,split(-d)) for d in (1.99,1.93,1.88,1.835,1.79,1.753,1.714,1.69,
                                               1.672,1.651,1.63,1.609,1.595,1.589)]
        line([(s*(width_at(-d,z)+.001),-d,z) for d,z in path],.0018)


def lamps():
    for part in list(objects):
        if part.name.startswith(('Tail • ruby','Tail • center','Tail • light ring')):
            objects.remove(part,do_unlink=True)
    for sign in (-1,1):
        for x,z,r in [(.665,.808,.100),(.481,.784,.078)]:
            # Each cover has a smooth domed shoulder, recessed ring and
            # convex centre. Wrap the outside edge back into the pressing.
            def ring(name, profile, finish, n=96):
                part = turned(name,[(d*r,k*r) for d,k in profile],finish,
                              (sign*x,-2.266+.027*x*x,z),count=n)
                part.rotation_euler.z = sign*(.064 if x>.6 else .026)
            ring('Lens gasket',[(-.13,.97),(.012,.96),(.032,.989),(.028,1.008),
                                (.014,1.025),(-.115,1.025)],seal)
            # The centre and annulus have their own closed backs. The
            # remaining ruby trim only needs the narrow outer shoulder.
            ring('Tail • ruby',[(-.12,.919),(.044,.919),
                                 (.052,.954),(.046,.973),(.031,.987),(.009,.995),(-.12,.995)],seal)
            ring('Tail • light ring',[(.004,.483),(.064,.486),(.087,.498),(.102,.518),
                 (.109,.562),(.106,.617),(.099,.705),(.086,.798),(.069,.875),(.054,.923),
                 (.042,.946),(.026,.954),(-.009,.953)],seal)
            ring('Tail • center',[(-.06,.0005),(.213,.0005),(.212,.055),(.208,.126),(.198,.21),
                 (.184,.294),(.169,.354),(.15,.403),(.132,.439),(.115,.456),(.09,.468),
                 (.05,.472),(-.058,.471)],seal)
            ring('Lens well',[(.012,.455),(.088,.461),(.10,.47),(.095,.48),
                              (.078,.49),(.018,.492)],dark,64)
    objects['High stop'].location = (0,-2.246,.904)
    rounded('Stop lamp seal',(0,-2.242,.904),(.202,.016,.03),seal,.008)
    for s in (-1,1):
        rounded('Tail • reverse / fog',(s*.288,-2.253,.463),(.164,.024,.083),seal,.009)
        rounded('Tail • inset',(s*.288,-2.265,.463),(.15,.015,.071),seal,.007)


def bumper():
    rows = []
    # Vary depth and width independently. A tangent quarter-round on the
    # corners blends into the bumper ends just behind the tyre opening.
    for z,d,w in [(.203,2.181,.791),(.207,2.203,.812),(.214,2.216,.824),
                  (.223,2.222,.83),(.244,2.224,.833),(.253,2.222,.831),(.262,2.219,.827),
                  (.269,2.217,.821),(.277,2.219,.817),(.291,2.231,.819),
                  (.308,2.246,.826),(.349,2.267,.835),(.409,2.29,.841),
                  (.47,2.298,.845),(.514,2.3,.846),(.548,2.299,.847),(.562,2.298,.847),
                  (.575,2.294,.846),(.585,2.287,.845),(.592,2.28,.843),
                  (.598,2.267,.84),(.603,2.25,.836),(.606,2.232,.834),(.605,2.203,.832)]:
        half = [(x,-d+.048*x*x,z) for x in (.12,.25,.405,.506,.59,.65)]
        half += [(.65+(w-.65)*sin(a),-d+.02+.012*sin(a)+.21*(1-cos(a)),z)
                 for a in (i*pi/32 for i in range(1,17))]
        # Keep the samples in order as the lower corners taper inwards.
        corner = d-.242
        for y in (corner*.67+1.88*.33,corner*.33+1.88*.67,1.88,1.836,1.791,
                  1.753,1.737,1.711,1.701,1.695,1.693):
            v = ease(2.07,1.699,y)
            # The shallow step runs all around the lower valance, fading
            # as it rolls into the vertical edge of the arch.
            lip = ease(.204,.221,z)*ease(.279,.248,z)
            width = w+(.86-w)*v+(.013*lip-.035*ease(.426,.206,z))*v
            height = z+(split(-y)-.606)*ease(.462,.606,z)
            width = bumper_end(-y,height,width)
            if z == .605:
                width -= .021
            half.append((width,-y,height))
        rows.append(half+[(-x,y,h) for x,y,h in reversed(half)])
    cover = loft('Tail • bumper',rows,blue)
    def pocket(points,front,back,fillet):
        profile = list(curved(points,fillet))
        tool = loft('Cutter',[[(x,-d,z) for x,z in profile] for d in (front,back)],seal)
        cut = cover.modifiers.new('Form recess','BOOLEAN')
        cut.operation = 'DIFFERENCE'
        cut.object = tool
        bpy.context.view_layer.objects.active = cover
        bpy.ops.object.modifier_apply(modifier=cut.name)
        objects.remove(tool,do_unlink=True)
    # Shared T-shaped opening with rounded inside and outside corners.
    pocket([(-.371,.507),(.371,.507),(.371,.419),(.205,.419),(.205,.296),
            (-.205,.296),(-.205,.419),(-.371,.419)],2.217,2.4,.013)
    pocket([(-.651,.321),(.651,.321),(.651,.103),(-.651,.103)],2.12,2.38,.026)
    bevel = cover.modifiers.new('Painted returns','BEVEL')
    bevel.width = .0025
    bevel.segments = 3
    bevel.angle_limit = radians(35)
    bevel.harden_normals = True
    # Folded floor turns up behind the bumper. Its side wall ducks under
    # the muffler instead of ending in an isolated rectangular block.
    carbon = materials['Carbon twill']
    rows = []
    for x,height,reach in [(-.642,.185,2.088),(-.628,.17,2.11),(-.594,.149,2.128),
                           (-.56,.124,2.132),(-.531,.108,2.137),(-.503,.098,2.152),
                           (-.455,.096,2.16),(-.41,.1,2.168),(-.37,.118,2.177),
                           (-.33,.145,2.187),(-.295,.157,2.19),(-.237,.162,2.194),
                           (-.2,.165,2.196),(0,.169,2.201),(.24,.166,2.195),
                           (.345,.164,2.189),(.531,.158,2.174),(.583,.164,2.157),
                           (.616,.177,2.129),(.636,.194,2.092)]:
        rows.append([(x,-d,height+h) for d,h in [
            (1.55,-.014),(1.85,-.016),(reach-.11,-.01),(reach-.016,-.006),
            (reach,-.002),(reach+.005,.004),(reach+.005,.009),(reach,.013),
            (reach-.012,.012),(reach-.11,.006),(1.85,-.003),(1.55,-.001)]])
    loft('Diffuser floor',rows,carbon)
    rounded('Apron liner',(.155,-2.119,.229),(.97,.048,.155),seal,.014)
    rounded('Apron liner',(-.607,-2.119,.229),(.101,.048,.155),seal,.014)
    for x in (-.303,-.155,.155,.31,.575):
        loft('Undertray rib', [[(x+u*w,y,z+h) for u,h in [(-1,0),(1,0),(.78,-r),(-.78,-r)]]
             for y,z,r,w in [(-1.572,.181,.039,.008),(-2.08,.165,.049,.008),
                             (-2.158,.166,.029,.007),(-2.175,.166,.008,.006)]],carbon)
    rounded('Lower plate ledge',(0,-2.21,.265),(.442,.072,.077),blue,.016,-.16)
    for s in (-1,1):
        rows = []
        for i in range(49):
            x = .209+.447*i/48
            radius = .104
            arch = max(0,radius**2-(x-.459)**2)**.5 if s<0 else 0
            bottom = .21+.092*(arch/radius)**.73
            end = ease(.235,.212,x)+ease(.623,.65,x)
            bottom -= .024*end
            d = 2.247-.055*x*x
            rows.append([(s*x,-d+offset,z) for offset,z in [
                (.133,bottom),(.047,bottom),(.036-.025*end,bottom+.004),
                (.009-.014*end,.31-.23*(.31-bottom)),(-.003,.306),(-.006,.315),
                (-.004,.322),(.005,.327),(.017,.33),(.135,.324)]])
        loft('Spat',rows,blue)
        for x in (.217,.643):
            loft('Apron return', [[(s*(x+dx),-d+h,z) for dx,h in [
                (-.011,.092),(-.011,.006),(-.007,.001),(.005,0),(.011,.005),(.011,.092)]]
                for z,d in [(.182,2.21),(.192,2.221),(.275,2.237),(.307,2.239),(.32,2.231)]],blue)


def number_plate(line):
    objects['Plate'].location = (0,-2.253,.402)
    objects['Plate'].scale.z *= 1.08
    objects['Registration'].location = (.014,-2.258,.381)
    objects['District'].location = (0,-2.258,.454)
    rounded('Plate bracket',(0,-2.239,.402),(.365,.022,.206),trim,.009)
    perimeter = list(curved([(-.16,.486),(.16,.486),(.16,.318),(-.16,.318)],.007))
    line([(x,-2.257,z) for x,z in perimeter+[perimeter[0]]],.0014,materials['Plate • porcelain'])
    for s in (-1,1):
        rounded('Plate light',(s*.105,-2.262,.502),(.063,.029,.009),seal,.004)
        rounded('Licence diffuser',(s*.105,-2.262,.498),(.054,.021,.005),alloy,.002)
        centre = (s*.112,0,.462)
        turned('Plate washer',[(2.257,.003),(2.26,.003),(2.26,.009),
                              (2.259,.01),(2.257,.01)],metal,centre,count=24)
        turned('Plate bolt',[(2.259,.0001),(2.264,.0001),(2.264,.006),
                             (2.263,.007),(2.259,.007)],alloy,centre,count=6)
        for w,h in ((.009,.0016),(.0016,.009)):
            rounded('Screw slot',(s*.112,-2.2641,.462),(w,.0005,h),seal,.0002)


def exhaust():
    for name in ('Exhaust • bore','Exhaust • tip'):
        objects.remove(objects[name],do_unlink=True)
    pipe = (-.459,0,.211)
    stainless = alloy.copy()
    stainless.name = 'Stainless exhaust'
    turned('Rolled exhaust',[(2.018,.068),(2.254,.071),(2.286,.072),(2.295,.0715),
           (2.299,.0705),(2.3,.068),(2.299,.066),(2.295,.065),
           (2.285,.064),(2.021,.063)],stainless,pipe,count=96)
    turned('Soot trap',[(2.027,.0001),(2.076,.0001),(2.078,.054),(2.027,.064)],dark,pipe)
    liner = trim.copy()
    liner.name = 'Exhaust liner'
    turned('Blackened liner',[(2.039,.044),(2.104,.044),(2.16,.048),(2.211,.053),
           (2.242,.055),(2.287,.062),(2.29,.064),(2.018,.065)],liner,pipe)
    turned('Inner weld',[(2.233,.055),(2.238,.053),(2.242,.053),(2.249,.057)],trim,pipe)
    turned('Lip seam',[(2.279,.0715),(2.281,.0725),(2.283,.0725),(2.285,.0715)],metal,pipe)
    turned('Tailpipe flange',[(2.16,.069),(2.164,.074),(2.17,.075),(2.174,.069)],metal,pipe)
    turned('Silencer',[(1.61,.01),(2.013,.01),(2.031,.091),(2.036,.103),(1.61,.103)],metal,pipe)
    for d in (1.89,2.024):
        turned('Silencer weld',[(d,.101),(d+.005,.106),(d+.011,.106),(d+.014,.102)],alloy,pipe)


def rear(line):
    surround(line)
    lamps()
    bumper()
    number_plate(line)
    exhaust()
