"""Turned parts, exterior fittings and the production wing. Blender +Y forward."""
from math import cos, sin, pi
import bpy
from mathutils import Matrix, Vector
from coachwork import (blue, chassis, curved, loft, materials, objects, rounded,
                       seal, section, skin_tree, trim, well, width_at)

alloy = materials['Machined alloy']
metal = materials['Gunmetal']
dark = materials['Intake • shadow']


def turned(name, profile, material, origin, parent=chassis, side=0, count=64):
    """Sweep a depth/radius section about a wheel axle or the exhaust axis."""
    def vertex(d, r, a):
        if side:
            return side*d, r*cos(a), r*sin(a)
        return r*cos(a), -d, r*sin(a)
    rows = [[vertex(d, r, 2*pi*i/count) for d,r in profile] for i in range(count)]
    part = loft(name, rows, material, cyclic=True)
    part.parent = parent
    part.location = origin
    return part


def tire_and_rim(wheel, side, corner):
    def lathe(name, profile, finish, y=0, z=0, n=96):
        return turned(name, profile, finish, (0,y,z), wheel, side, n)

    # Symmetric 245 mm carcass. Four full-depth rain channels, shoulders
    # and bead seat share one closed radial section so there is no seam.
    wall = [(.101,.229),(.112,.233),(.115,.239),(.115,.243),(.117,.246),
            (.12,.257),(.122,.271),(.1225,.281),(.1215,.291),(.118,.302),
            (.113,.31),(.108,.316)]
    tread = [(.101,.32),(.092,.323),(.074,.325),(.069,.325),(.068,.324),
             (.067,.318),(.06,.318),(.059,.324),(.058,.325),(.051,.3255),
             (.028,.3264),(.026,.3264),(.025,.325),(.024,.319),
             (.017,.319),(.016,.325),(.015,.3266)]
    half = wall+tread
    tire = lathe('245/40ZR18.'+corner,half+[(-x,r) for x,r in reversed(half)],seal,n=112)
    tire.data.materials.append(materials['Rubber • tread'])
    for f in tire.data.polygons:
        if len(wall)-1 <= f.index%(2*len(half)) < 2*len(half)-len(wall):
            f.material_index = 1

    lathe('Barrel',[(-.109,.234),(.105,.234),(.111,.209),(.092,.205),
                    (.048,.216),(-.109,.219)],trim,n=64)
    lathe('Alloy rim',[(.052,.233),(.111,.236),(.117,.235),(.118,.232),(.117,.229),
                       (.113,.226),(.104,.224),(.101,.221),(.098,.214),(.095,.21),
                       (.088,.209),(.081,.21),(.075,.214),(.052,.216)],metal)
    lathe('Turned lip',[(.114,.236),(.117,.237),(.119,.235),(.119,.233),
                        (.118,.232),(.116,.233)],alloy)
    # The factory wheel has a dished, removable cover over the fasteners.
    lathe('Centre web',[(.075,.008),(.09,.008),(.107,.067),
                         (.107,.078),(.103,.082),(.078,.08)],metal,n=48)
    lathe('Cap joint',[(.105,.063),(.111,.064),(.111,.066),(.104,.067)],dark,n=56)
    lathe('Centre cover',[(.097,.018),(.117,.024),(.116,.036),(.112,.044),
                          (.109,.051),(.109,.058),(.11,.063),(.109,.064),
                          (.104,.064),(.098,.059)],metal,n=60)
    lathe('Cast hexagon',[(.105,.024),(.119,.026),(.12,.032),(.118,.035),
                         (.115,.036),(.11,.04)],metal,n=6)
    lathe('Cap bezel',[(.112,.022),(.12,.022),(.122,.024),(.121,.026),(.119,.027),(.111,.026)],
          alloy,n=48)
    lathe('Centre cap',[(.114,.0001),(.122,.0001),(.121,.018),(.119,.023),(.114,.023)],seal,n=40)
    lathe('Valve',[(.085,.0001),(.117,.0001),(.117,.004),(.115,.005),(.098,.006),(.085,.006)],
          seal,.104,-.182,16)
    lathe('Valve collar',[(.091,.003),(.1,.003),(.101,.006),(.091,.007)],alloy,.104,-.182,16)
    lathe('Valve stem',[(.106,.004),(.109,.004),(.109,.0055),(.106,.0055)],metal,.104,-.182,12)

    # Circumferential sections flare smoothly from the circular cap joint,
    # narrowing into crowned spokes with a flanged inner edge.
    for i in range(6):
        a = i*pi/3+pi/2
        rows = []
        for r,d,w,h in [(.065,.11,.524,.0003),(.068,.111,.52,.001),
                        (.074,.113,.52,.002),(.077,.114,.43,.003),
                        (.081,.115,.326,.0037),(.086,.116,.265,.004),
                        (.094,.118,.206,.004),(.103,.119,.173,.004),
                        (.143,.122,.103,.0035),(.18,.122,.074,.003),
                        (.195,.121,.067,.0028),(.205,.12,.065,.0024),
                        (.211,.119,.068,.002),(.217,.118,.074,.0018),
                        (.222,.117,.086,.001),(.226,.116,.106,.0006),(.231,.115,.115,.0003)]:
            section = [(-.84,.028),(-1,.011),(-.984,.007),(-.93,.0045),(-.81,h*.81),
                       (-.58,h*.39),(0,0),(.58,h*.39),(.81,h*.81),(.93,.0045),
                       (.984,.007),(1,.011),(.84,.028)]
            rows.append([(side*(d-depth),r*cos(a+u*w),r*sin(a+u*w)) for u,depth in section])
        loft('Forged spoke',rows,metal).parent = wheel

    # Vented rotor, turned hat and thin unworn rim.
    rotor = materials['Brake disc']
    lathe('Rotor bell',[(.046,.003),(.077,.003),(.077,.084),(.075,.088),(.069,.091),(.046,.091)],metal,n=64)
    lathe('Rotor face',[(.046,.084),(.073,.084),(.074,.091),(.074,.16),
                        (.073,.161),(.065,.161),(.065,.157),(.054,.157),
                        (.054,.161),(.047,.161),(.046,.16)],rotor)
    lathe('Rotor rim',[(.072,.159),(.0745,.159),(.0745,.16),(.073,.161)],metal)
    lathe('Rotor return',[(.073,.089),(.075,.089),(.075,.094),(.073,.095)],trim,n=64)


def wheels():
    for o in list(objects):
        if o.name.startswith(('Spoke.', 'Hub.', 'Centre cap.', 'Rim edge.', 'Lug.', '18in barrel',
                              '245/40ZR18.', 'Rotor.')):
            objects.remove(o, do_unlink=True)
    for corner in ('FL', 'FR', 'RL', 'RR'):
        wheel = objects['Wheel.'+corner]
        s = 1 if corner[1]=='R' else -1
        tire_and_rim(wheel,s,corner)
        # Swept caliper follows the rotor. Keep it with the upright,
        # including the recessed pad slot, bridge bolts and bleeder.
        caliper = objects['Caliper.'+corner]
        upright = caliper.parent
        objects.remove(caliper,do_unlink=True)
        gold = materials['Brembo • gold']
        rows = []
        for z,y,width in [(-.096,.125,.014),(-.089,.129,.025),(-.075,.134,.029),
                          (-.054,.143,.031),(-.029,.146,.029),(0,.148,.026),
                          (.029,.146,.029),(.054,.143,.031),(.075,.134,.029),
                          (.089,.129,.025),(.096,.125,.014)]:
            rows.append([(s*x,y+u*width,z) for x,u in [
                (.054,-.83),(.088,-1),(.095,-.86),(.1,-.60),(.101,.10),
                (.099,.63),(.092,.86),(.084,1),(.062,.99),(.05,.69)]])
        # Keep the front caliper trailing the axle and the rear leading it.
        direction = -1 if corner[0]=='F' else 1
        if direction < 0:
            rows = [[(x,-y,z) for x,y,z in row] for row in rows]
        loft('Brake casting',rows,gold).parent = upright
        rounded('Pad slot',(s*.096,direction*.123,0),(.006,.013,.063),dark,.002).parent = upright
        for z in (-.055,.055):
            turned('Piston housing',[(.084,.001),(.101,.001),(.102,.018),(.101,.022),
                                     (.098,.024),(.084,.025)],gold,(0,direction*.137,z),upright,s,20)
            turned('Bridge bolt',[(.097,.001),(.105,.001),(.105,.004),(.1,.005)],
                   metal,(0,direction*.148,z),upright,s,8)
        label = objects['Registration'].copy()
        label.name = 'Caliper lettering '+corner
        label.data = label.data.copy()
        bpy.data.collections['Bodywork'].objects.link(label)
        label.parent = upright
        label.data.body = 'brembo'
        label.data.size = .022
        label.data.extrude = .00019
        label.data.bevel_depth = .00007
        label.data.bevel_resolution = 0
        label.data.resolution_u = 3
        label.data.materials[0] = materials['Stop • lens']
        label.matrix_local = Matrix(((0,0,s,s*.102),(0,-s,0,direction*.145),
                                     (1,0,0,0),(0,0,0,1)))
        rounded('Pad spring',(s*.101,direction*.123,0),(.003,.004,.046),alloy,.001).parent = upright
        rounded('Bleeder',(s*.082,direction*.118,.095),(.009,.009,.018),metal,.003).parent = upright


def mirrors():
    # Build the rim and the mirror from concentric sections of the same
    # opening. The casing rolls away from the back of the silvered insert.
    mirror = alloy.copy()
    mirror.name = 'Mirror silver'
    for sign in (-1,1):
        def housing(name, profile, finish):
            rows = []
            for y,w,h in profile:
                ring = []
                for i in range(32):
                    a = 2*pi*i/32
                    x = w*cos(a)/max(.001,abs(cos(a)))**.43
                    z = h*sin(a)/max(.001,abs(sin(a)))**.43
                    ring.append((sign*(.938+x),y-.19*x,.99+z+.059*x))
                rows.append(ring)
            loft(name,rows,finish)
        housing('Mirror cup',[(.508,.089,.056),(.512,.096,.061),(.526,.10,.063),
                             (.558,.099,.062),(.593,.088,.055),(.617,.064,.043),
                             (.628,.039,.025),(.63,.019,.012)],blue)
        housing('Mirror seal',[(.501,.083,.05),(.504,.09,.056),(.512,.091,.057)],seal)
        housing('Mirror face',[(.496,.01,.006),(.4965,.032,.019),(.498,.061,.033),
                               (.499,.079,.047),(.502,.081,.049)],mirror)


def spoiler():
    for o in list(objects):
        if o.name.startswith('Wing •'):
            objects.remove(o, do_unlink=True)
    for s in (-1,1):
        rounded('Wing plinth',(s*.49,-2.026,.976),(.147,.256,.028),blue,.012)
        rounded('Wing seal',(s*.49,-2.026,.968),(.152,.263,.01),seal,.004)
        loft('Stanchion', [[(s*(.49+w*cos(i*pi/12)),y+d*sin(i*pi/12),z)
                            for i in range(24)] for z,y,w,d in [
            (.982,-2.027,.058,.116),(.99,-2.029,.056,.113),(1,-2.033,.048,.101),
            (1.018,-2.04,.04,.089),(1.095,-2.075,.027,.063),(1.113,-2.081,.028,.068),
            (1.122,-2.083,.035,.075),(1.134,-2.084,.044,.085)]],blue)
        # Rounded teardrop end plates, thickest at the trailing edge.
        tip = [(-1.961,1.128),(-1.958,1.143),(-1.973,1.155),(-2.024,1.163),
               (-2.116,1.176),(-2.183,1.192),(-2.214,1.191),(-2.232,1.179),
               (-2.234,1.156),(-2.216,1.127),(-2.176,1.103),(-2.13,1.097),(-2.013,1.113)]
        end = loft('Endplate', [[(s*x,(y+2.114)*k-2.114,(z-1.144)*k+1.144) for y,z in tip]
                                for x,k in [(.734,.79),(.738,.96),(.745,1),(.763,1),(.772,.94),(.775,.74)]],blue)
        end.modifiers.new('Round over', 'SUBSURF').levels = 2
    foil = [(-1.99,1.139),(-1.995,1.147),(-2.016,1.151),(-2.083,1.152),
            (-2.174,1.159),(-2.216,1.167),(-2.22,1.157),(-2.218,1.144),
            (-2.212,1.138),(-2.186,1.132),(-2.103,1.122),(-2.042,1.122),
            (-2.005,1.126),(-1.993,1.131)]
    loft('Wing airfoil',[[(x,y,z+.006*x*x) for y,z in foil] for x in (-.748,-.5,0,.5,.748)],blue)
    carbon = trim.copy()
    carbon.name = 'Carbon twill'
    rounded('Adjustable blade',(0,-2.135,1.161),(1.47,.172,.016),carbon,.006,-.079)
    for sign in (-1, 1):
        for offset in (-.211, .211):
            x = sign*.49+offset
            rounded('Flap retainer',(x,-2.206,1.16),(.013,.036,.027),metal,.004,-.08)
            turned('Flap pin',[(2.222,.001),(2.226,.001),(2.226,.0035),(2.222,.004)],
                   alloy,(x,0,1.16),count=8)
        for y in (-2.157,-2.092):
            turned('Wing adjuster',[(.771,.001),(.777,.001),(.779,.008),(.774,.01)],
                   trim,(0,y,1.142),side=sign,count=16)
            turned('Hex',[(.776,.001),(.78,.001),(.78,.004),(.776,.004)],
                   alloy,(0,y,1.142),side=sign,count=6)


def wipers():
    glass = skin_tree(objects['Greenhouse • pillars, glazing & crown'])

    def assembly(side, pivot, middle, half):
        # Lay each blade on the finished pane. Measure height perpendicular
        # to the glass so both tips and the rubber contact along the span.
        n = Vector((0,side*.514,.858)).normalized()
        tangent = Vector((0,-side*n.z,abs(n.y)))

        def on_glass(x,z):
            return glass.ray_cast((x,side*2.,z),(0,-side,0))[0]

        def strip(name, centres, profile, finish):
            rows = [[p+tangent*width*u+n*height for u,height in profile] for p,width in centres]
            loft(name,rows,finish)

        x,z = middle
        blade = [(on_glass(x+t*half,z-.003*t*t),.0055*(1-.18*t**8))
                 for t in (i/10 for i in range(-10,11))]
        strip('Wiper blade',blade,[(-.22,-.0002),(.22,-.0002),(.19,.003),(1,.006),
                                  (.9,.009),(-.9,.009),(-1,.006),(-.19,.003)],seal)
        frame = [(p+n*.007,width) for p,width in blade[1:-1]]
        strip('Blade spine',frame,[(-1,0),(1,0),(1,.004),(.75,.006),(-.75,.006),(-1,.004)],trim)
        base = on_glass(*pivot)
        hinge = on_glass(*middle)
        arm = [(base.lerp(hinge,t)+n*h,width) for t,h,width in
               [(0,.016,.011),(.064,.017,.011),(.19,.022,.008),
                (.65,.024,.006),(.91,.018,.0065),(1,.015,.008)]]
        strip('Wiper arm',arm,[(-1,-.002),(1,-.002),(1,.004),(.8,.006),(-.8,.006),(-1,.004)],trim)

        def joint(name, point, section, finish):
            rows = [[point+n*h+r*(tangent*sin(i*pi/12)+Vector((cos(i*pi/12),0,0)))
                     for i in range(24)] for h,r in section]
            loft(name,rows,finish)
        joint('Wiper pivot',base,[(-.003,.018),(.002,.019),(.006,.018),
                                  (.009,.014),(.021,.013),(.023,.011)],seal)
        joint('Pivot cap',base,[(.022,.01),(.024,.01),(.026,.008)],trim)
        joint('Blade joint',hinge,[(.009,.008),(.021,.01),(.023,.008)],seal)

    assembly(-1,(.289,.987),(.007,1.012),.225)
    for s in (-1,1):
        assembly(1,(s*.562,.93),(s*.302,.955),.273)


def boot_lock():
    key = (.29,0,.839)
    turned('Lock seat',[(2.248,.001),(2.255,.001),(2.255,.019),(2.248,.021)],seal,key,count=28)
    turned('Lock rim',[(2.252,.006),(2.259,.008),(2.259,.015),(2.256,.017),(2.252,.017)],alloy,key,count=28)
    turned('Lock core',[(2.253,.001),(2.258,.001),(2.258,.011),(2.254,.011)],metal,key,count=24)
    rounded('Keyway',(.29,-2.2585,.839),(.014,.002,.003),dark,.0005)


def exterior(line):
    spoiler()
    mirrors()
    door_parts()
    wheels()
    boot_lock()
    wipers()
    objects.remove(objects['Bonnet • NACA duct'], do_unlink=True)
    # Transverse bars in the deep end of the NACA intake.
    for i in range(4):
        z = section(1.145)[1]+.001+.006*i
        line([(-.337,1.151,z),(-.227,1.151,z-.0028)],.00125,trim)
    for s in (-1,1):
        line([(s*x,y,.141) for x,y in [(0,2.297),(.428,2.294),(.65,2.28),(.757,2.251),
              (.794,2.226),(.833,2.182),(.856,2.116),(.864,1.996),(.86,1.779)]],.003,metal)
        line([(s*x,y,z) for x,y,z in [(.468,2.276,.249),(.482,2.277,.241),(.69,2.251,.239),
              (.739,2.235,.243),(.767,2.207,.257)]],.007,blue)
        rounded('Washer nozzle',(s*.321,.88,.915),(.02,.027,.012),seal,.005)
        # Corner vanes, lower intake returns and a rolled splitter edge.
        loft('Corner vane',[[(s*x,y,z) for x,y in [
                (w-.042,d-.014),(w-.015,d+.009),(w,d),(w+.003,d-.024),(w-.029,d-.07)]]
             for z,w,d in [(.199,.81,2.185),(.217,.813,2.193),(.248,.811,2.185),
                           (.373,.838,2.159),(.418,.84,2.137),(.438,.836,2.118)]],blue)
        # Thin window trim.
        line([(s*x,y,.932) for x,y in [(.787,.61),(.793,.36),(.796,0),(.795,-.64),(.789,-1.17)]],.006)
        line([(s*x,y,z) for x,y,z in [(.11,.881,.944),(.164,.865,.946),(.55,.804,.95)]],.004)


def door_parts():
    for s in (-1,1):
        # The two end blocks remain fixed. The thin pull arches out from
        # the gasket, spanning the depression pressed into the door skin.
        def fit(name, y, z, w, h, finish, profile, fillet=.01):
            edge = list(curved([(-w,-h),(w,-h),(w,h),(-w,h)],fillet))
            def point(u,v,k,d):
                a,b = y+k*u,z+k*v
                return (s*(width_at(a,b)+well(a,b)+d),a,b)
            loft(name,[[point(u,v,k,d) for u,v in edge] for k,d in profile],finish)

        fit('Handle seal',-.524,.799,.108,.023,seal,[(.96,-.009),(1,0),(.98,.004)],.015)
        for y,w in [(-.612,.017),(-.433,.013)]:
            fit('Pivot',y,.799,w,.021,blue,[(1,.002),(1,.008),(.96,.012),(.85,.014)],.009)
        profile = [(-.013,-.012),(-.011,-.017),(-.004,-.019),(.003,-.017),
                   (.006,-.013),(.007,.009),(.005,.015),(.001,.018),(-.012,.018)]
        rows = []
        for t in (-1,-.986,-.952,-.88,-.72,-.44,0,.44,.72,.88,.952,.986,1):
            y = -.521+t*.072
            z = .799+.003*(1-t*t)
            x = width_at(y,z)+well(y,z)+.013+.011*(1-t*t)
            rows.append([(s*(x+dx),y,z+dz*(1-.18*t**8)) for dx,dz in profile])
        loft('Handle pull',rows,blue)
        lock = (s*(width_at(-.612,.8)+.014),-.612,.8)
        turned('Lock seat',[(0,.001),(.001,.001),(.002,.011),(0,.012)],seal,lock,side=s,count=24)
        turned('Door cylinder',[(.001,.0001),(.003,.0001),(.003,.008),(.002,.0095),(.001,.01)],
               alloy,lock,side=s,count=24)
        rounded('Lock slot',(lock[0]+s*.0032,lock[1],lock[2]),(.0005,.002,.013),dark,.0002)
        fit('Side repeater seal',.89,.709,.038,.017,seal,[(.94,-.008),(1,0),(.98,.003)])
        fit('Side repeater',.89,.709,.036,.015,materials['Indicator'],
            [(1,.002),(1,.006),(.95,.008),(.79,.01),(.55,.011),(.27,.0115)])
