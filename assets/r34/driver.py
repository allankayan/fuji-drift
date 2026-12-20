"""Helmet and shoulders seen through the exterior windows, study 27.
blender -b --factory-startup --python-exit-code 1 -P assets/r34/driver.py
"""
from pathlib import Path
from math import sin, cos, tau, copysign
from collections import defaultdict
import sys

import bpy
from mathutils import Vector as V

root = Path(__file__).parent
sys.path.insert(0, str(root.parent))
sys.dont_write_bytecode = True
from mesh import Shell, finish

bpy.ops.wm.read_factory_settings(use_empty=True)

black, rubber, plastic = 0x090b0f, 0x151619, 0x28282c
nickel, shadow = 0x9b9b9e, 0x595c5d
cream, cloth = 0xe7dac3, 0x282d37


def curve(x, n):
    return copysign(abs(x)**n, x)


def section(radius_x, radius_y, n, steps):
    return [(radius_x*curve(cos(a*tau/steps), n), radius_y*curve(sin(a*tau/steps), n))
            for a in range(steps)]


def ruled(shell, rows, color, close=True, reverse=False):
    rings = [[shell.point(p, color) for p in row] for row in rows]
    if reverse:
        rings.reverse()
    shell.skins(rings, True, close)


def vertical(shell, rings, color, n=1., steps=32):
    ruled(shell, [[(cx+x, y, cz-z) for x,z in section(w,d,n,steps)] for y,cx,cz,w,d in rings], color)


def thread(shell, points, width, tint):
    shell.rail(points,width,tint,6,False)


def deliver(name, layers):
    finish(name, layers, reach=.145, bias=.00062, samples=26)


def driver():
    layers = defaultdict(Shell)
    helmet, mask, trim = layers['Pearl'], layers['Visor'], layers['Trim']
    # Pivot under the ear. The chin follows the line of the smoked visor.
    vertical(helmet,[(-.095,0,-.076,.071,.091),(-.084,0,-.051,.105,.12),
                     (-.057,0,-.032,.122,.143),(-.026,0,-.018,.132,.146),
                     (.025,0,-.003,.135,.141),(.069,0,.001,.131,.137),
                     (.104,0,.004,.113,.121),(.128,0,.009,.087,.094),
                     (.143,0,.012,.055,.062),(.15,0,.013,.024,.027)],0xefe9d9,.92,48)
    trim.hoop((0,-.083,-.049),(.107,0,0),(0,0,.119),.003,black,44)
    def visor(t,a,spacer=0):
        k=abs(a)/1.52
        lift = -.042+.102*t+.032*k**2.7*(1.-t)
        return ((.14+spacer-.003*t)*sin(a),lift,
                -.015-(.163+spacer-.021*t)*cos(a))
    for obj,tint,space,dy in [(trim,black,0,.0),(mask,0x141925,.0017,.039)]:
        obj.skins([[obj.point(visor(t/8*(1.-2*dy)+dy,-1.521+j*3.042/36,space),tint)
                  for j in range(37)] for t in range(9)],reverse=True)
    for t in (0,1):
        thread(trim,[visor(t,1.52*i/20) for i in range(-20,21)],.002,rubber)
    for s in (-1,1):
        for r,d,tint in [(.016,.14,plastic),(.009,.142,nickel),(.004,.143,black)]:
            trim.rail([(s*.128,.024,-.024),(s*d,.024,-.024)],r,tint,20)
        trim.rail([(s*x,y,z) for x,y,z in [(.04,.085,-.124),(.045,.101,-.112),(.049,.111,-.1),
                 (.052,.118,-.089),(.054,.125,-.075)]],[.002,.005,.006,.005,.001],plastic,9)
        for j in range(3):
            trim.rail([(s*(.011+.012*j),-.054,-.174+j*.002),
                       (s*(.007+.012*j),-.071,-.174+j*.002)],.002,plastic,7)
        thread(trim,[(s*.132,-.016,-.051),(s*.124,-.026,.027),(s*.099,-.033,.079),
                     (s*.052,-.038,.114),(0,-.039,.119)],.0011,nickel)
    deliver('Helmet',layers)

    layers = defaultdict(Shell)
    suit = belt = layers['Suit']
    vertical(suit,[(.653,.36,.176,.143,.12),(.761,.36,.167,.159,.124),
                   (.897,.36,.191,.186,.121),(.949,.36,.196,.207,.108),
                   (.972,.36,.196,.188,.104),(.998,.36,.196,.133,.085),
                   (1.014,.36,.191,.083,.073),(1.091,.36,.191,.071,.071)],
             cloth,.81,26)
    for s in (-1,1):
        belt.rail([(.36+s*x,y,z) for x,y,z in [(.104,.986,.241),(.141,.989,.202),
                    (.146,.982,.152),(.157,.968,.127),(.168,.951,.118),
                    (.179,.916,.118)]],.0025,cream,6)
    for i in range(2):
        belt.rail([(.36+i*.006,.803,.054),(.36+i*.006,.898,.067),(.36+i*.006,.973,.087),
                   (.36+i*.006,.999,.105)],.00155,shadow,6)
    belt.skins([[belt.point((x+d*.018,y+d*.018,z),shadow if abs(d)==1 else plastic)
                     for d in (-1,-.86,0,.86,1)]
                    for x,y,z in [(.187,.713,.067),(.383,.858,.051),(.503,.958,.098),
                                  (.517,.986,.155),(.54,1.002,.235),(.62,1.014,.412)]])
    for s in (-1,1):
        # The lower arms disappear below the sill. The fists close round
        # the same tilted steering rim as the bodywork export.
        def point(dx,y,z):
            return (.36+s*dx,y,z)
        suit.rail([point(x,y,z) for x,y,z in [
           (.128,.924,.188),(.171,.929,.191),(.198,.898,.167),(.209,.808,.133),
           (.204,.786,.068),(.197,.844,-.097),(.19,.869,-.189),(.177,.899,-.242)]],
           [.047,.069,.074,.061,.061,.053,.044,.039],cloth,15)
        suit.rail([point(.175,.856,-.248),point(.176,.91,-.247),
                   point(.171,.94,-.253)],[.032,.035,.025],rubber,14)
        suit.rail([point(.183,.916,-.22),point(.154,.931,-.241),
                   point(.153,.922,-.266)],[.011,.016,.009],cream,8)
        suit.rail([point(x,y,z) for x,y,z in [
                   (.157,.988,.193),(.219,.974,.189),(.266,.895,.167),
                   (.27,.815,.117),(.255,.824,.004),(.236,.872,-.143)]],
                   .0022,cream,6)
    deliver('Body',layers)


driver()
bpy.ops.export_scene.gltf(filepath=str(root/'driver.glb'), export_format='GLB', export_yup=True,
                          export_materials='NONE', export_vertex_color='ACTIVE')
