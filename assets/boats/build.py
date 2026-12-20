"""Rebuild the two moored hulls from concept/photoreal/23-skiff.png.
blender -b --factory-startup --python-exit-code 1 -P assets/boats/build.py
Coordinates in source and at runtime are starboard, height above water, bow.
"""
from pathlib import Path
from math import sin, cos, pi, tau
from collections import defaultdict
import sys

import bpy
from mathutils import Vector as V

root = Path(__file__).parent
sys.path.insert(0, str(root.parent))
sys.dont_write_bytecode = True
from mesh import Shell, finish

bpy.ops.wm.read_factory_settings(use_empty=True)


white, deck, blue, trim = 0xfffcf4, 0xcac9be, 0x164770, 0x242931
steel, chrome, black, hemp = 0x8b908e, 0xe7eeed, 0x171b1e, 0xcac1aa


def launch(motor):
    layers = defaultdict(Shell)
    hull, fittings, metal = (layers[k] for k in ('Hull', 'Equipment', 'Nickel'))
    length = 8.44 if motor else 6.36
    beam = 1.53 if motor else 1.24
    stern = -.5*length

    # A shallow V bottom, two spray chines and a rolled gunwale. The skin
    # returns along the inside of the cockpit, ending on the sole.
    def sheer(z):
        f = (z-stern)/length
        width = beam*(1-f**3.57-.158*(1-f)**4)
        height = (1.01 if motor else .76)+.42*f**3.88+.06*(1-f)**4
        return width, height

    for side in (-1, 1):
        sections, rub, gunwale = [], [], []
        for i in range(49):
            f = i/48
            z = stern+f*length
            w, h = sheer(z)
            rise = .43*f**4
            profile = [
                (0, -.62+rise, 0x3c453d), (.56, -.38+rise, 0x49564e), (.78, -.21+rise, 0x424e45),
                (.834, .008+rise*.51, 0x383c32), (.852, .08+rise*.46, 0x657364),
                (.86, .112+rise*.35, 0xada894), (.885, .24+rise*.45, 0xeee9da),
                (.936, .58*h, white), (.964, .64*h, 0xdcd8cd), (.956, .67*h, 0xb7b4ab),
                (.979, h-.166, 0xf3ebdf), (1, h-.123, blue), (1, h-.074, blue),
                (.998, h-.026, 0xe0ded2), (.993, h, white), (.913, h+.003, white),
                (.885, h-.024, 0xf4f3ec), (.831, h*.61, 0xefe9dc),
                (.787, .343, deck), (.749, .305, 0xb3b4ab), (0, .303, deck)]
            sections.append([hull.point((a*w*side, b, z-.78*f**6*max(0., 1-b/h)), c) for a,b,c in profile])
            rub.append((w*side, h-.084, z))
            gunwale.append((.96*w*side, h+.003, z))
        hull.skins(sections, reverse=side<0)
        fittings.rail(rub, .043, 0x1d4e7e if motor else 0x456355)
        fittings.rail(gunwale, .027, deck)
        # Bench supports and reinforced stringers along the inner hull.
        for i in range(8):
            z = stern+.29+length*i*.099
            w, h = sheer(z)
            slope=.78*((z-stern)/length)**6
            hull.rail([(side*w*.76,.319,z-slope), (side*w*.82,.71*h,z-slope*.33), (side*w*.87,h-.03,z)],
                      .048, white, 8)
        # Fenders with eyes, lanyards and moulded shoulders.
        for j in ((-.29, .039, .263) if motor else (-.25,.214)):
            z = j*length
            w, h = sheer(z)
            x = side*(w+.141)
            fittings.rail([(x+side*.041*t, h-.92+t, z+.081*t)
                           for t in (0., .027, .08, .117, .61, .67, .69, .756)],
                          [.077,.117,.146,.15,.15,.119,.074,.054], 0xe9e6d9, 14)
            fittings.rail([(x+side*.03,h-.17,z+.06), (x-side*.03,h+.016,z+.12),
                           (side*w*.83,h+.078,z+.156), (side*w*.73,h*.68,z+.165)], .019, hemp)
        # Tubular stanchions and two low grab rails either side of the bow.
        for t in ((.196,.294) if motor else (.206,)):
            a = t*length
            points = []
            for dz, dy in [(-.351,.0),(-.345,.115),(-.33,.16),(-.289,.178),(.276,.18),(.322,.166),(.34,.12),(.341,0)]:
                w, h = sheer(a+dz)
                points.append((side*.94*w,h+dy,a+dz))
            metal.rail(points,.022,chrome)
            for x,y,z in (points[0],points[-1]):
                metal.box((x,y+.018,z),(.11,.031,.13),steel)
    w, h = sheer(stern)
    hull.box((0,(h-.22)*.5,stern+.018),(w*1.94,h+.21,.133),0xe0ddd2,.052)
    fittings.box((0,h-.081,stern-.056),(w*1.97,.086,.057),blue)
    hull.box((0,h+.016,stern+.016),(w*2,.063,.193),white,.026)
    foredeck = []
    for i in range(15):
        z = length*(.306+.194*i/14)
        w,h = sheer(z)
        foredeck.append([hull.point((w*t,h+.014+.022*(1-t*t),z),white) for t in (-.96,-.44,0,.44,.96)])
    hull.skins(foredeck, reverse=True)
    w,h = sheer(.306*length)
    # Match the raked stem below the locker lid. A rectangular panel
    # pierces the narrowing bow before meeting the cockpit floor.
    panel=[]
    for level, ratio in ((.304,.65),(.55*h,.843),(.68*h,.875),(h,.94)):
        z=.306*length-.78*.806**6*(1-level/h)
        panel.append([hull.point((w*t*ratio,level,z),0xf7f4e3) for t in (1.,0.,-1.)])
    hull.skins(panel)
    fittings.box((0,.74*h,.306*length-.052),(.435,.26,.062),0xa7aaa0,.032)
    for x,z in [(0,.445*length),(-.81*beam,stern+.28),(.81*beam,stern+.28)]:
        _,y = sheer(z)
        metal.box((x,y+.049,z),(.14,.071,.32),steel,.021)
        for d in (-.081,.081):
            metal.rail([(x,y+.052,z+d),(x,y+.166,z+d)],.027,steel)
        metal.rail([(x,y+.183,z-.21),(x,y+.169,z-.12),(x,y+.165,z+.12),(x,y+.183,z+.21)],.024,chrome)
    # A length of laid line coiled against the raised bow locker.
    for i in range(7):
        fittings.hoop((.213+.027*cos(i*5.2),.36+.043*i, .215*length),
                      (.319+.037*cos(i),0,0), (.037*sin(i),.019,.282),.026,hemp,24,6)

    if not motor:
        for i,z in enumerate((-1.71,-.11,1.53)):
            w,h = sheer(z)
            hull.box((0,h-.19,z),(w*1.83,.112,.44),0xd2c29f,.036)
            for t in [-.73,.73]:
                hull.box((w*t,.445,z),(.092,.272,.31),deck)
                metal.box((w*t,h-.126,z),(.042,.021,.042),steel)
        for s in (-1,1):
            x = .41*s
            fittings.rail([(x,.77,-2.36),(x*.61,.89,2.38)],[.044,.034],0xb58a58)
            fittings.rail([(x,.77,-2.37),(x,.77,-2.19)],.065,0x77634e)
            fittings.box((x*.61,.867,2.05),(.26,.061,1.04),0xcda970,.036)
            metal.hoop((1.1*s,.855,-.64),(.11,0,0),(0,.105,0),.023,chrome)
        finish('Dinghy', layers)
        return

    # Pedestal seat and the moulded instrument console.
    metal.rail([(0,.308,-1.12),(0,1.02,-1.12)],.103,steel,16)
    metal.rail([(0,.308,-1.12),(0,.364,-1.12)],.292,steel,22)
    fittings.box((0,1.061,-1.12),(.976,.178,.94),0x897864,.087)
    fittings.box((0,1.153,-1.12),(.963,.159,.943),0xdecfb1,.076)
    for i in (-1,0,1):
        fittings.box((.319*i,1.5,-1.51),(.349,.87,.185),0xe6d7b8,.071,-.142)
    hull.box((0,.894,.061),(1.19,1.18,.784),white,.136)
    hull.box((0,1.321,-.162),(1.262,.316,.522),0xedebe1,.095,.114)
    fittings.box((0,1.336,-.435),(1.08,.24,.064),0x292f33,.036,.114)
    for i in range(3):
        x=.26*(i-1)
        metal.rail([(x,1.34,-.468),(x,1.34,-.505)],.092,chrome,16)
        fittings.rail([(x,1.34,-.505),(x,1.34,-.513)],.081,black,16)
        metal.rail([(x,1.34,-.518),(x-.024,1.405,-.518)],.007,white,6)
    fittings.rail([(0,1.13,-.29),(0,1.35,-.67)],[.129,.072],black)
    metal.hoop((0,1.35,-.69),(.264,0,0),(0,.227,.14),.028,trim)
    for a in range(3):
        theta = a*tau/3+.52
        metal.rail([(0,1.35,-.69),(.256*cos(theta),1.35+.228*sin(theta),-.69+.14*sin(theta))],.025,steel)
    metal.rail([(0,1.35,-.69),(0,1.35,-.744)],.07,chrome)
    fittings.rail([(.558,1.299,-.311),(.63,1.589,-.35)],.021,black)
    fittings.rail([(.63,1.56,-.35),(.63,1.661,-.35)],.052,trim)
    hull.box((0,.614,1.031),(1.128,.62,.919),0xe8e5dc,.055)
    hull.box((0,.947,1.031),(1.186,.099,.939),0xf3f1e8,.041)
    for s in (-1,1):
        metal.box((s*.42,.891,1.52),(.095,.132,.029),steel)
    # Curved windscreen and stainless surround.
    pane = layers['Screen']
    screen, upper, lower = [], [], []
    for i in range(17):
        t = i/8-1
        z=.397-.273*t**4
        top = (t*.591,2.177-.082*t**6,z-.22)
        low = (t*.634,1.462,z)
        screen.append([pane.point(v,0x9db9c4) for v in [low,top]])
        upper.append(top)
        lower.append(low)
        if i in (0,16):
            metal.rail([low,top],.031,chrome)
    pane.skins(screen)
    metal.rail(upper,.029,chrome)
    metal.rail(lower,.039,steel)
    for x in (-.48,-.17,.17,.48):
        metal.rail([(x,1.488,.39),(x,1.493,.442)],.018,steel)
    # Bimini battens load the ribs. Canvas dips between bows, not through them.
    fabric = layers['Canvas']
    def canopy(x, z):
        span = (z+2.98)/4.21
        belly = sin(pi*span*3)**2
        y = 3.52-.175*x*x-.053*belly+.008*sin(x*18+z)*belly
        return (x,y,z)
    rows = []
    for j in range(34):
        z = -2.98+4.21*j/33
        row = []
        for i in range(25):
            x = (i/12-1)*1.426
            color = 0xe9dfc9 if i < 4 or i > 20 else 0x385c9b
            row.append(fabric.point(canopy(x,z),color))
        rows.append(row)
    fabric.skins(rows,reverse=True)
    for side in (-1,1):
        seam = [canopy(1.426*side,-2.98+4.21*j/33) for j in range(34)]
        skirt = []
        for j,(x,y,z) in enumerate(seam):
            skirt.append([fabric.point((x,y,z),0xf1eddd),fabric.point((x,y-.144-.014*sin(3*j),z),0xb3a99b)])
        fabric.skins(skirt,reverse=side<0)
        fittings.rail(seam,.015,0xede7df,6)
        for h,z,Z in [(1.07,-2.34,-2.98),(1.07,-2.34,-1.58),(1.09,1.61,-.17),(1.09,1.61,1.23)]:
            w,h=sheer(z)
            x = side*w*.927
            metal.rail([(x,h,z),(side*1.37,3.141,Z)],.028,chrome)
            metal.box((x,h+.064,z),(.118,.131,.15),steel,.029)
            fittings.box((side*1.37,3.113,Z),(.089,.12,.085),black)
        fittings.rail([(side*1.19,1.086,-3.86),(side*1.365,3.187,-2.957)],.015,0x53504b)
    for z in [-2.98,-1.58,-.17,1.23]:
        metal.rail([(x,y-.026,v) for x,y,v in (canopy(1.409*i/9,z) for i in range(-9,10))],.032,steel)
    # Outboard with trim bracket, a split cowling, grille and fuel hose.
    for x in (-.276,.276):
        metal.box((x,.891,stern-.119),(.142,.541,.204),trim,.026)
        metal.rail([(x,.925,stern-.213),(x,.84,stern-.54)],.08,steel)
    fittings.box((0,.502,stern-.531),(.426,1.73,.474),0x383b40,.129,-.043)
    fittings.box((0,.221,stern-.639),(.754,.08,.74),0x555b5e,.036)
    fittings.box((0,1.613,stern-.553),(.924,1.048,1.103),0x616469,.204)
    fittings.box((0,1.322,stern-.551),(.939,.136,1.118),0x1d2023,.062)
    fittings.box((0,1.617,stern-.557),(.937,.121,1.105),0x31343d,.048)
    for i in range(5):
        fittings.box((0,1.766+.04*i,stern-1.106),(.59,.024,.021),black,.007)
    fittings.rail([(-.213,1.3,stern-.345),(-.6,1.301,stern-.256),(-.76,1.2,stern),(-.761,.58,stern+.336)],.043,trim)
    hull.box((0,.824,-3.274),(2.62,.224,.71),white,.066)
    finish('Launch', layers)


launch(False)
launch(True)
bpy.ops.export_scene.gltf(filepath=str(root/'skiffs.glb'), export_format='GLB', export_yup=True,
                          export_materials='NONE', export_vertex_color='ACTIVE')
