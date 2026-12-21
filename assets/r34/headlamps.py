"""Glass, reflectors and bulb caps. Positive Y points out of the nose."""
from math import cos, sin, tau
from coachwork import curved, loft, seal, trim, materials, blue, width_at
from details import alloy, metal, turned


def depth(x,z):
    return 2.266-.104*(x-.35)-.127*max(0,(x-.578)/.247)**2-.22*(z-.586)


def headlamps(line):
    glass = materials['Smoked glass'].copy()
    glass.name = 'Headlamp glass'
    glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .18
    chrome = alloy.copy()
    chrome.name = 'Reflector bowls'
    outline = [(.36,.578),(.373,.654),(.382,.691),(.393,.702),(.494,.711),(.589,.721),
               (.653,.729),(.715,.735),(.751,.734),(.783,.724),(.804,.709),(.819,.685),
               (.824,.657),(.826,.613),(.821,.591),(.802,.58),(.742,.574),(.61,.571),
               (.49,.571),(.382,.572)]
    border = list(curved(outline,.008,3))
    for sign in (-1,1):
        # The outer edge rolls back into the wing. Subdivide the cover
        # along the crown so its sky reflection follows the same curve.
        def shell(name, sections, finish):
            rows = []
            for t, d in sections:
                row = []
                for a,b in border:
                    x,z = .592+(a-.592)*t,.65+(b-.65)*t
                    row.append((sign*x,depth(x,z)+d,z))
                rows.append(row)
            loft(name,rows,finish)
        shell('Headlamp tub',[(.96,-.099),(1,-.068),(1,-.057),
             (.84,-.055),(.68,-.055),(.5,-.055),(.32,-.055),(.12,-.055)],trim)
        shell('Headlamp cover',[(.97,-.006),(1,-.002),(.991,.002),(.97,.005),
             (.882,.0065),(.74,.008),(.58,.009),(.42,.01),(.28,.011),(.13,.011)],glass)
        rim = [[(sign*(.592+(x-.592)*k),depth(x,z)+d,.65+(z-.65)*k)
                for k,d in [(.94,-.061),(.935,-.017),(.94,-.004),(.96,.002),
                            (.98,.004),(1,.003),(1.01,0),(1.006,-.066)]] for x,z in border]
        loft('Lamp return',rim,seal,cyclic=True)
        line([(sign*x,depth(x,z)-.003,z) for x,z in outline[2:12]],.004,blue)

        def reflector(cx,cz,w,h,corner,facets):
            def point(i,k,d):
                angle = tau*i/48
                x = cos(angle)
                z = sin(angle)
                x = cx+w*k*x/max(abs(x),.001)**corner
                z = cz+h*k*z/max(abs(z),.001)**corner
                return sign*x,depth(x,z)-d,z

            rows = []
            for i in range(48):
                rows.append([point(i,k,d) for k,d in [
                    (.12,.05),(.12,.046),(.29,.045),(.44,.042),(.58,.038),
                    (.72,.032),(.81,.026),(.86,.021),(.89,.014),(.92,.01),
                    (.965,.009),(1,.012),(1,.044),(.98,.05)]])
            bowl = loft('Faceted parabola',rows,chrome,cyclic=True)
            if facets:
                for f in bowl.data.polygons:
                    if 1 <= f.index % len(rows[0]) <= 7:
                        f.use_smooth = False
            edge = [point(i,.965,.008) for i in range(49)]
            line(edge,.0014,alloy)
            centre = (sign*cx,depth(cx,cz),cz)
            r = .007 if w<.04 else .011
            turned('Bulb shield',[(.048,.0001),(.025,.0001),(.023,r*.5),(.024,r*.87),
                                  (.028,r),(.048,r)],alloy,centre,count=24)
            turned('Ceramic socket',[(.042,r*.68),(.038,r),(.04,r*1.39),(.052,r*1.45)],
                   metal,centre,count=24)
            if w>.04:
                line([(sign*cx,depth(cx,cz)-.026,cz),
                      (sign*cx,depth(cx,cz)-.021,cz-.021),
                      (sign*cx,depth(cx,cz)-.02,cz-h+.004)],.002,metal)
        reflector(.478,.643,.079,.054,.36,False)
        reflector(.643,.655,.079,.055,.5,True)
        reflector(.759,.656,.033,.047,.25,True)
        # Thin split between front wing and bumper.
        line([(sign*(width_at(y,.576)+.002),y,.576) for y in
              (1.586,1.604,1.631,1.658,1.68,1.693,1.714,1.74,1.77,1.79,1.85,1.89,1.94,1.99,2.035,2.075)],.0019)
