"""Turned parts, exterior fittings and the production wing. Blender +Y forward."""
from math import cos, sin, pi
from coachwork import blue, chassis, loft, materials, objects, rounded, seal, trim, section, width_at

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


def wheels():
    for o in list(objects):
        if o.name.startswith(('Spoke.', 'Hub.', 'Centre cap.', 'Rim edge.', 'Lug.', '18in barrel')):
            objects.remove(o, do_unlink=True)
    for corner in ('FL', 'FR', 'RL', 'RR'):
        wheel = objects['Wheel.'+corner]
        s = 1 if corner[1]=='R' else -1

        def lathe(name, profile, finish, y=0, z=0, n=64):
            return turned(name, profile, finish, (0,y,z), wheel, s, n)

        lathe('Barrel', [(-.109,.234),(.105,.234),(.111,.209),(.092,.205),
                         (.048,.216),(-.109,.219)], trim)
        lathe('Alloy rim', [(.085,.232),(.115,.236),(.12,.235),(.122,.231),(.121,.227),
                             (.116,.222),(.115,.212),(.111,.206),(.102,.204),(.08,.209)], metal)
        lathe('Turned lip', [(.115,.236),(.119,.237),(.122,.235),(.1225,.232),
                             (.121,.23),(.119,.23)], alloy)
        lathe('Rotor bell', [(.07,.003),(.079,.003),(.079,.085),(.075,.091),(.07,.091)], trim)
        lathe('Centre', [(.073,.008),(.1,.008),(.106,.028),(.108,.047),
                         (.109,.058),(.106,.064),(.084,.066),(.077,.059)], metal)
        lathe('Cap bezel', [(.105,.016),(.11,.016),(.112,.021),(.111,.024),(.106,.026)], alloy,n=32)
        lathe('Centre cap', [(.107,.001),(.113,.001),(.113,.019),(.111,.021),(.107,.021)], seal,n=32)
        # A short valve stem inside the machined lip.
        lathe('Valve',[(.088,.001),(.113,.001),(.113,.004),(.098,.006),(.088,.006)],
              seal,.103,-.177,12)
        lathe('Valve collar',[(.099,.003),(.105,.003),(.105,.006),(.099,.007)],
              alloy,.103,-.177,12)
        for i in range(5):
            a = 2*pi*i/5+pi/2
            y,z = .042*cos(a),.042*sin(a)
            lathe('Socket', [(.105,.004),(.11,.004),(.111,.009),(.109,.011),(.105,.011)], dark,y,z,16)
            lathe('Wheel nut', [(.108,.002),(.118,.002),(.118,.006),(.116,.0075),(.108,.0075)], alloy,y,z,6)

        # A crowned face on each tapered spoke catches a narrow strip
        # of sky. The back web thins before flaring into the barrel.
        for i in range(6):
            a = i*pi/3+pi/2
            rows = []
            for r,d,w in [(.048,.108,.025),(.057,.11,.023),(.071,.115,.019),
                          (.09,.119,.016),(.15,.122,.014),(.186,.121,.014),
                          (.197,.12,.015),(.206,.118,.017),(.216,.117,.020)]:
                rows.append([(s*(d-h),r*cos(a)-u*w*sin(a),r*sin(a)+u*w*cos(a))
                             for u,h in [(-.79,.029),(-1,.008),(-.96,.004),(-.77,.0018),
                                         (0,0),(.77,.0018),(.96,.004),(1,.008),(.79,.029)]])
            loft('Forged spoke',rows,metal).parent = wheel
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
        loft('Brake casting',rows,gold).parent = upright
        rounded('Pad slot',(s*.096,.123,0),(.006,.013,.063),dark,.002).parent = upright
        for z in (-.055,.055):
            turned('Piston housing',[(.084,.001),(.101,.001),(.102,.018),(.101,.022),
                                     (.098,.024),(.084,.025)],gold,(0,.137,z),upright,s,20)
            turned('Bridge bolt',[(.097,.001),(.105,.001),(.105,.004),(.1,.005)],
                   metal,(0,.148,z),upright,s,8)
        rounded('Pad spring',(s*.101,.123,0),(.003,.004,.046),alloy,.001).parent = upright
        rounded('Bleeder',(s*.082,.118,.095),(.009,.009,.018),metal,.003).parent = upright


def mirrors():
    # Build the rim and the mirror from concentric sections of the same
    # opening. The casing rolls away from the back of the silvered insert.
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
        housing('Mirror face',[(.498,.061,.033),(.499,.079,.047),(.502,.081,.049)],alloy)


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
    rounded('Adjustable blade',(0,-2.135,1.161),(1.47,.172,.016),trim,.006,-.079)


def exterior(line):
    spoiler()
    mirrors()
    wheels()
    for name in ('Exhaust • bore','Exhaust • tip','Bonnet • NACA duct'):
        objects.remove(objects[name], do_unlink=True)
    pipe = (-.459,0,.231)
    turned('Rolled exhaust',[(2.04,.069),(2.27,.072),(2.295,.073),(2.30,.071),
                             (2.30,.068),(2.298,.066),(2.266,.065),(2.04,.063)],alloy,pipe)
    # Blackened bore begins beyond the lower apron.
    turned('Soot',[(2.265,.0001),(2.27,.0001),(2.27,.06),(2.288,.065),
                   (2.289,.067),(2.265,.066)],dark,pipe)
    turned('Silencer',[(1.61,.01),(2.115,.01),(2.13,.089),(2.1,.102),(1.61,.102)],metal,pipe)
    for x in (-.32,-.16,.16,.32):
        rounded('Undertray rib',(x,-1.944,.173),(.028,.541,.058),trim,.01)
    # The duct and its surround follow the slope of the hood.
    profile = [(1.15,.058),(1.163,.057),(1.192,.053),(1.277,.037),(1.344,.026),(1.431,.025)]
    for lift, extra, finish in [(.003,.007,metal),(.005,0,dark)]:
        loft('NACA', [[(-.283+u*(w+extra),y,section(y)[1]+.029+lift+z)
                       for u,z in [(-1,-.018),(1,-.018),(1,0),(-1,0)]]
                      for y,w in profile],finish)
    for s in (-1,1):
        line([(s*x,y,.141) for x,y in [(0,2.304),(.428,2.298),(.65,2.28),(.757,2.251),
              (.794,2.226),(.833,2.182),(.856,2.116),(.864,1.996),(.86,1.779)]],.003,metal)
        line([(s*x,y,z) for x,y,z in [(.468,2.276,.249),(.482,2.277,.241),(.69,2.251,.239),
              (.739,2.235,.243),(.767,2.207,.257)]],.007,blue)
        rounded('Washer nozzle',(s*.321,.88,.915),(.02,.027,.012),seal,.005)
        # Corner vanes, lower intake returns and a rolled splitter edge.
        loft('Corner vane',[[(s*x,y,z) for x,y in [
                (w-.042,d-.014),(w-.015,d+.009),(w,d),(w+.003,d-.024),(w-.029,d-.07)]]
             for z,w,d in [(.199,.81,2.185),(.217,.813,2.193),(.248,.811,2.185),
                           (.373,.838,2.159),(.418,.84,2.137),(.438,.836,2.118)]],blue)
        # Thin window trim and the rear wiper park position.
        line([(s*x,y,.932) for x,y in [(.787,.61),(.793,.36),(.796,0),(.795,-.64),(.789,-1.17)]],.006)
        line([(s*x,y,z) for x,y,z in [(.11,.881,.944),(.164,.865,.946),(.55,.804,.95)]],.004)
    line([(.289,-1.581,.993),(.271,-1.588,1.003),(.069,-1.55,1.026),(-.153,-1.555,1.021)],.009)
    line([(.265,-1.545,1.018),(.057,-1.58,1.009),(-.221,-1.559,1.01)],.006)
    # A shallow barrel curve across the pressed boot lid keeps the
    # reflected horizon continuous above and below the plate recess.
    lid = []
    for z,depth,half in [
            (.628,2.24,.39),(.644,2.251,.39),(.66,2.252,.39),(.679,2.253,.39),
            (.686,2.256,.38),(.696,2.252,.376),(.729,2.253,.376),
            (.79,2.254,.376),(.816,2.254,.379),(.835,2.253,.392),
            (.852,2.251,.418),(.88,2.248,.517),(.898,2.244,.557),
            (.916,2.234,.59),(.928,2.221,.591),(.932,2.211,.591)]:
        lid.append([(u*half,-depth+.006*u*u,z) for u in (-1,-.98,-.84,-.63,-.35,0,.35,.63,.84,.98,1)]
                   + [(half*.98,-2.186,z),(-half*.98,-2.186,z)])
    loft('Boot lid',lid,blue)
    line([(-.38,-2.254,.686),(0,-2.258,.686),(.38,-2.254,.686)],.002)
    for side in (-1,1):
        # The door handle sits in a shallow rubber-lined finger recess.
        x = side*width_at(-.524,.789)
        rounded('Finger well',(x,-.524,.783),(.019,.151,.049),seal,.009)
        rounded('Lock barrel',(x+side*.015,-.598,.796),(.013,.02,.02),alloy,.006)
    objects['High stop'].location.y -= .012
    rounded('Stop lamp seal',(0,-2.253,.904),(.201,.018,.032),seal,.008)
    for sign in (-1,1):
        centre = (sign*.124,0,.465)
        turned('Plate washer',[(2.263,.003),(2.266,.003),(2.266,.009),
                               (2.265,.01),(2.263,.01)],metal,centre,count=24)
        turned('Plate bolt',[(2.265,.0001),(2.27,.0001),(2.27,.006),
                             (2.269,.007),(2.265,.007)],alloy,centre,count=6)
        for w,h in ((.009,.0016),(.0016,.009)):
            rounded('Screw slot',(sign*.124,-2.2701,.465),(w,.0005,h),seal,.0002)
