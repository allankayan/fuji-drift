"""BNR34 body sections in metres, Blender +Y forward, Z up."""
from math import cos, sin, pi, sqrt, radians
import bmesh
import bpy

objects = bpy.data.objects
materials = bpy.data.materials
blue = materials['TV2 • Bayside blue']
seal = materials['Rubber • seals']
trim = materials['Graphite • aero']
chassis = objects['Chassis']


def loft(name, rows, material, cyclic=False):
    """Connect successive section rings with outward facing quads."""
    n = len(rows[0])
    faces = []
    for row in range(len(rows) if cyclic else len(rows)-1):
        a,b = row*n, ((row+1)%len(rows))*n
        for i in range(n):
            j = (i+1)%n
            faces.append((a+i, a+j, b+j, b+i))
    if not cyclic:
        faces.extend([list(range(n))[::-1], list(range(n*(len(rows)-1), n*len(rows)))])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p for row in rows for p in row], [], faces)
    mesh.materials.append(material)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=radians(36))
    # Only replace source meshes. New parts with repeated names (e.g.
    # six spokes on each wheel) must get independent Blender objects.
    part = objects.get(name) if name in (
        'Body • quarter panels & hood', 'Greenhouse • pillars, glazing & crown',
        'Nose • bumper', 'Tail • bumper', 'Splitter', 'Valance') else None
    if part is None:
        part = objects.new(name, mesh)
        bpy.data.collections['Bodywork'].objects.link(part)
        part.parent = chassis
    else:
        part.modifiers.clear()
        part.data = mesh
    return part


def rounded(name, center, size, material, radius, tilt=0):
    x, y, z = (s/2 for s in size)
    o = loft(name, [[(a*x, b*y, h) for a,b in [(-1,-1), (1,-1), (1,1), (-1,1)]]
                    for h in [-z,z]], material)
    o.location = center
    o.rotation_euler.x = tilt
    bevel = o.modifiers.new('Round corners', 'BEVEL')
    bevel.width = radius
    bevel.segments = 3
    return o


def cabin(line):
    # The window openings follow the roof instead of the square corners of
    # the blockout. Split each side into A pillar, door, B pillar and quarter.
    # Height, front and rear glass centres, half beam, fore/aft glass bows.
    levels = [
        (.842, .991, -1.78, .782, .15, .16),
        (.91, .902, -1.67, .784, .15, .14),
        (.937, .856, -1.632, .778, .15, .14),
        (.969, .804, -1.582, .771, .145, .14),
        (.988, .769, -1.545, .766, .14, .136),
        (1.13, .52, -1.31, .724, .121, .117),
        (1.237, .322, -1.12, .677, .108, .104),
        (1.274, .246, -1.048, .655, .097, .097),
        (1.293, .202, -1.007, .642, .091, .093),
        (1.311, .15, -.96, .626, .08, .08),
        (1.329, .083, -.897, .603, .075, .068),
        (1.344, -.018, -.816, .552, .061, .055),
        (1.354, -.136, -.725, .444, .04, .037),
        (1.36, -.252, -.621, .255, .018, .014)]
    rows = []
    for i, (z, f, b, w, df, db) in enumerate(levels):
        pillar = -.62+.15*(z-1)
        front, back = f-df, b+db
        posts = [front-.037, front-.063, front-.139, pillar+.075, pillar+.045,
                 pillar+.027, pillar-.046, back+.262, back+.231, back+.195]
        if i >= 9:
            posts = [front+(back-front)*t for t in (.07,.12,.19,.41,.5,.61,.68,.78,.85,.92)]
        points = [(w*u, f-df*d, z) for u,d in
                  [(0,0),(.46,.13),(.795,.36),(.904,.54),(.936,.64),(.976,.78),(1,1)]]
        # Round the upper corners and give the side windows a shallow bow.
        for k,y in enumerate(posts):
            bow = .014*(1-((y+.34)/1.18)**2)
            inset = .012 if k in (0,1,7,8,9) and i == 7 else 0
            points.append((w+bow, y + (-inset if k<2 else inset),z))
        points += [(w*u, b+db*d, z) for u,d in
                   [(1,1),(.98,.79),(.91,.53),(.88,.46),(.74,.27),(.45,.095),(0,0)]]
        rows.append(points + [(-x,y,z) for x,y,z in points[-2:0:-1]])
    roof = loft('Greenhouse • pillars, glazing & crown', rows, blue)
    roof.data.materials.append(seal)
    roof.data.materials.append(materials['Smoked glass'])
    n = len(rows[0])
    for face in roof.data.polygons:
        j,i = divmod(face.index,n)
        i = min(i,n-1-i)
        if 1 <= j <= 7 and i <= 3:
            face.material_index = 1 if j in (1,7) or i == 3 else 2
        if 1 <= j <= 7 and 6 <= i <= 15:
            face.material_index = 1 if j in (1,7) or i in (7,10,11,14,15) else (0 if i == 6 else 2)
        if 3 <= j <= 7 and i >= 18:
            face.material_index = 1 if j in (3,7) or i == 18 else 2
    roof.data.polygons[-2].material_index = 1
    roof.modifiers.new('Pillar radii', 'SUBSURF').levels = 2

    # Shaped bolsters, integrated head restraints and a low rear bench.
    cloth = materials['Seat cloth']
    for s in (-1,1):
        cx = s*.359
        sections = [(.76,-.295,.237,.088), (.907,-.343,.222,.087),
                    (.982,-.364,.217,.077), (1.008,-.379,.172,.07),
                    (1.031,-.387,.131,.066), (1.165,-.421,.117,.059),
                    (1.191,-.424,.108,.05), (1.2,-.425,.085,.033)]
        loft('Sport seat '+str(s), [[(cx+w*cos(i*pi/10),y+d*sin(i*pi/10),z)
                                      for i in range(20)] for z,y,w,d in sections], trim)
        rounded('Headrest '+str(s), (cx,-.465,1.116), (.191,.046,.128), cloth,.022,.27)
        rounded('Backrest '+str(s), (cx,-.287,.906), (.327,.066,.207), cloth,.032,.3)
        rounded('Rear seat '+str(s), (cx,-1.135,.91), (.541,.23,.231), trim,.072,.35)
        rounded('Rear headrest '+str(s), (cx,-1.196,1.02), (.244,.115,.111), cloth,.041,.22)
        rounded('Door card '+str(s), (s*.676,-.283,.852), (.176,1.73,.178), trim,.035)
        line([(s*x,y,.937) for x,y in [(.759,.67),(.767,.41),(.767,-.63),(.746,-1.23)]],.009,seal)
    rounded('Parcel shelf', (0,-1.284,.932), (1.391,.427,.069), seal,.027)
    rounded('Dashboard', (0,.596,.872), (1.421,.478,.172), trim,.059)
    rounded('Gauge hood', (.352,.48,.952), (.397,.31,.139), seal,.059)
    rounded('Centre display', (0,.477,.966), (.214,.165,.092), seal,.023)
    rounded('Display glass', (0,.39,.967), (.173,.012,.06), cloth,.004)
    rounded('Interior mirror', (0,.279,1.196), (.237,.049,.067), seal,.022)
    rounded('Mirror insert', (0,.254,1.196), (.207,.007,.048), cloth,.003)
    line([(0,.279,1.2),(0,.204,1.286)],.009,seal)
    # Right-hand drive, inclined rim and three spokes.
    def wheel(a, r):
        return (.36+r*cos(a), .254+.3*r*sin(a), .896+.954*r*sin(a))
    line([wheel(i*pi/24,.174) for i in range(49)],.017,seal)
    for a in (0,pi,1.5*pi):
        line([wheel(a,.01),wheel(a,.164)],.018,trim)
    rounded('Horn pad', (.36,.246,.89), (.143,.088,.109), trim,.036,-.32)


def ease(a, b, x):
    t = min(1.,max(0.,(x-a)/(b-a)))
    return t*t*(3-2*t)


# Half-width at the shoulder and deck height at successive stations.
# The doors tuck in below the belt. The broadest section is at the arches.
stations = [
    (-2.245,.701,.895), (-2.23,.771,.931), (-2.172,.829,.955),
    (-2.064,.842,.959), (-1.88,.854,.962), (-1.61,.865,.962),
    (-1.33,.870,.957), (-1.06,.857,.948), (-.76,.831,.933),
    (-.48,.826,.922), (.03,.821,.91), (.54,.824,.893),
    (.78,.836,.884), (1.08,.861,.873), (1.33,.867,.859),
    (1.60,.857,.832), (1.88,.842,.79), (2.04,.833,.755),
    (2.132,.814,.729), (2.19,.777,.707), (2.223,.657,.695),
    (2.23,.447,.69)]


def section(y):
    # Cubic Hermite interpolation keeps highlights continuous from one
    # station to the next without rounding away the bonnet and boot edges.
    for i, (a, *_) in enumerate(stations[:-1]):
        b = stations[i+1][0]
        if y <= b:
            before, after = stations[max(0,i-1)], stations[min(len(stations)-1,i+2)]
            t = (y-a)/(b-a)
            result = []
            for axis in (1,2):
                start, end = stations[i][axis], stations[i+1][axis]
                m = (end-before[axis])*(b-a)/(b-before[0])
                n = (after[axis]-start)*(b-a)/(after[0]-a)
                result.append(start+(end-start)*ease(0,1,t)+t*(1-t)*((1-t)*m-t*n))
            return result
    return stations[-1][1:]


axle = 1.3325
hub = .3266
opening = .355


def width_at(y,z):
    # A single surface for door, swept wheel lip and shoulder. The
    # radial section becomes a vertical return below axle height.
    w,h = section(y)
    d = abs(abs(y)-axle)
    r = sqrt(d*d + max(0,z-hub)**2)
    belt = .537-.025*y
    shoulder = max(0,(z-belt)/(h-belt))
    lower = max(0,(belt-z)/(belt-.17))
    panel = w - .046*lower**1.9 - .013*shoulder**2 - .069*shoulder**9
    panel += (.003*ease(.018,0,abs(z-belt))-.003)*ease(.41,.59,d)
    lip = .89-.03*(d/opening)**2-.029*ease(.36,.14,z)
    lip -= .008*ease(.364,opening,r)
    return panel+(lip-panel)*ease(.477,.366,r)


def flank_normals(mesh):
    # At the arch the sampling grid turns from vertical to radial.
    # Derive normals from the actual panel surface there, so reflections
    # do not change direction at the transition between the two grids.
    normals = [(0.,0.,0.)]*len(mesh.vertices)
    for vertex in mesh.vertices:
        x,y,z = vertex.co
        if not (.73 < abs(y) < 1.99 and abs(x) > .76):
            continue
        if abs(abs(x)-width_at(y,z)) > .0001 or z > section(y)[1]-.004:
            continue
        step = .001
        dy = width_at(y-step,z)-width_at(y+step,z)
        dz = width_at(y,z-step)-width_at(y,z+step)
        size = sqrt(4*step*step+dy*dy+dz*dz)
        normals[vertex.index] = ((2 if x>0 else -2)*step/size,dy/size,dz/size)
    mesh.normals_split_custom_set_from_vertices(normals)


def skin(y):
    w,h = section(y)
    d = abs(abs(y)-axle)
    low = .17+ease(1.71,1.96,abs(y))*(.094 if y<0 else .035)
    belt = .537-.025*y
    levels = [low,low+.02,low+.052,low+.092,hub,hub+.062, belt-.035,
              belt-.011,belt,belt+.009,belt+.035]
    levels += [belt+(h-belt)*t for t in (.21,.41,.59,.7,.78,.85,.9,.946,.978,1.)]
    if d < .59:
        # Keep quads dense on the roll. Transition to the ordinary
        # cross section before the straight vertical door seams.
        z = hub+sqrt(max(0,opening**2-d*d))
        start = z if d <= opening+.000001 else low
        roll = [start+(z-start)*t for t in (0,.25,.5,.75)]
        roll += [z+(h-z)*t for t in (0,.015,.037,.067,.11,.17,.24,.32,.41,.51,
                                      .61,.71,.80,.88,.94,.98,1.)]
        transition = ease(.383,.59,d)
        levels = [a+(b-a)*transition for a,b in zip(roll,levels)]
    return [(w-.105,levels[0])]+[(width_at(y,z),z) for z in levels]


def body(line):
    samples = {round(a+(b-a)*t/4,6) for (a,*_), (b,*_) in zip(stations,stations[1:]) for t in range(4)}
    samples.add(stations[-1][0])
    for s in (-1,1):
        for side in (-1,1):
            for gap in (.0001,.004,.009,.017,.031,.05,.072,.097,.124,.16,.193):
                samples.add(round(s*axle+side*(opening+gap),6))
        for i in range(65):
            samples.add(round(s*axle+opening*cos(pi*i/64),6))
    rows = []
    for y in sorted(samples):
        w,h = section(y)
        flank = skin(y)
        # A pair of raised bonnet character lines fades out at the cowl.
        ridge = ease(.78,1.21,y)*ease(2.23,2.10,y)
        cabin = ease(-1.59,-1.34,y)*ease(.867,.646,y)
        flank += [(.78*w,h+.006), (.704*w,h+.009+.013*ridge),
                  (.669*w,h+.012+.012*ridge-.10*cabin),
                  (.616*w,h+.014-.005*ridge-.125*cabin),
                  (.42*w,h+.024-.125*cabin), (.23*w,h+.029-.125*cabin)]
        # Curve the lower skin behind the bumper and the headlamp buckets.
        def point(x, z):
            back = .08*ease(-2.1,-2.245,y)*ease(.615,.305,z)
            front = .064*ease(2.07,2.22,y)*ease(.749,.56,z)
            front += .022*ease(2.074,2.2,y)*ease(.57,.723,abs(x))*ease(.754,.696,z)
            # Convex boot face. Curl the top of the lid into the deck.
            crown = (.011*(x/.8)**2 + .017*ease(.858,.91,z))*ease(-2.16,-2.245,y)
            return x,y+back-front+crown,z
        rows.append([point(x,z) for x,z in flank] + [point(0,h+.031-.125*cabin)] +
                    [point(-x,z) for x,z in reversed(flank)])
    shell = loft('Body • quarter panels & hood',rows,blue)
    shell.data.materials.append(seal)
    n = len(rows[0])
    edge = len(flank)-7
    for face in shell.data.polygons[:-2]:
        i = face.index % n
        inside = (edge+2 <= i < n-edge-3 and -1.565 < face.center.y < .828)
        rail = (edge <= i < n-edge-1 and -1.35 < face.center.y < .67)
        if i in (0,n-2,n-1) or inside or rail:
            face.material_index = 1

    bm = bmesh.new()
    bm.from_mesh(shell.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    bm.to_mesh(shell.data)
    bm.free()
    for s in (-1,1):
        # Sculpted skirt with a waist between the flared ends.
        rows = []
        for y in (-.97,-.916,-.78,-.46,0,.49,.79,.92,.97):
            flare = .021*ease(.59,.98,abs(y))
            rows.append([(s*(x+flare),y,z) for x,z in [
                (.766,.132),(.842,.132),(.85,.143),(.851,.159),(.843,.175),
                (.824,.189),(.803,.199),(.798,.211),(.794,.218),(.776,.22),(.763,.195)]])
        loft('Rocker shoe '+str(s), rows,blue)
        # Follow the new panel surfaces with the original shut lines.
        door = [(.7,.873),(.719,.846),(.756,.68),(.768,.47),(.754,.287),(.721,.235),(.692,.221),
                (-.416,.221),(-.49,.246),(-.595,.345),(-.66,.47),(-.704,.592),
                (-.719,.754),(-.704,.874),(-.693,.909)]
        path = []
        for (y,z),(b,h) in zip(door,door[1:]):
            for i in range(6):
                t = i/6
                v,p = y+t*(b-y),z+t*(h-z)
                path.append((s*(width_at(v,p)+.002),v,p))
        line(path,.0025)
        path = []
        for y in sorted(samples):
            if y >= .799:
                w,h = section(y)
                path.append((s*.704*w,y,h+.011+.013*ease(.78,1.21,y)*ease(2.23,2.10,y)))
        line(path,.0021)
    # Flush filler door on the right quarter panel.
    corners = [(-1.686,.727),(-1.686,.819),(-1.673,.833),(-1.541,.833),
               (-1.53,.82),(-1.53,.728),(-1.541,.716),(-1.673,.716),(-1.686,.727)]
    line([(width_at(y,z)+.001,y,z) for y,z in corners],.0026)
    for o in objects:
        if o.name.startswith('Sill return'):
            o.location.x *= .978
        if o.name.startswith(('Pull','Handle recess','Repeater')):
            x,y,z = o.location
            offset = .012 if o.name.startswith('Pull') else .004
            o.location.x = (1 if x>0 else -1)*(width_at(y,z)+offset)


def bumper(name, levels, material):
    rows = []
    for z, reach, w in levels:
        sign = 1 if reach > 0 else -1
        half = [(w*u,reach-sign*d,z) for u,d in [
            (.26,.003),(.5,.009),(.64,.015),(.74,.023),(.82,.033),
            (.877,.046),(.922,.067),(.955,.097),(.978,.135),
            (.99,.179),(.997,.232),(1,.286)]]
        # Return around to the wheel opening, tucked into the rolled arch.
        half += [(w*.998,sign*1.885,z),(w*.991,sign*1.774,z),(w*.985,sign*1.722,z)]
        rows.append(half+[(-x,y,h) for x,y,h in reversed(half)])
    return loft(name,rows,material)


def recess(part, center, size, radius):
    # Cut through the rolled face to leave actual jambs around the inserts.
    tool = rounded('Recess cutter',center,size,seal,radius)
    cut = part.modifiers.new('Pocket','BOOLEAN')
    cut.operation = 'DIFFERENCE'
    cut.object = tool
    bpy.context.view_layer.objects.active = part
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def fascias(line):
    front = bumper('Nose • bumper',[
        (.192,2.284,.842),(.205,2.294,.849),(.223,2.29,.847),
        (.244,2.274,.841),(.28,2.272,.84),(.409,2.282,.846),
        (.469,2.298,.851),(.499,2.303,.854),(.518,2.301,.854),
        (.539,2.289,.851),(.552,2.273,.844),(.564,2.244,.826),
        (.579,2.213,.823)],blue)
    splitter = bumper('Splitter',[(.12,2.301,.856),(.134,2.303,.864),(.147,2.301,.865),
                       (.157,2.285,.852),(.19,2.278,.845),(.206,2.286,.847)],trim)
    rear = bumper('Tail • bumper',[
        (.21,-2.215,.818),(.224,-2.23,.831),(.249,-2.235,.842),
        (.261,-2.232,.839),(.29,-2.244,.839),
        (.329,-2.261,.847),(.395,-2.277,.857),(.445,-2.284,.861),(.49,-2.286,.865),
        (.534,-2.296,.868),(.555,-2.303,.869),(.58,-2.302,.868),(.599,-2.294,.864),
        (.618,-2.277,.859),(.626,-2.245,.85),(.635,-2.211,.841)],blue)
    bumper('Valance',[(.188,-2.187,.791),(.199,-2.213,.805),(.222,-2.218,.818),
                       (.246,-2.221,.823),(.267,-2.215,.818)],trim)
    # The lower apron returns around a recessed diffuser and a
    # full-depth tailpipe. Leave painted reveal on either side.
    recess(rear, (0,-2.273,.22), (1.29,.258,.202), .028)
    rounded('Diffuser', (0,-2.185,.248), (1.275,.091,.132), trim,.018)
    for x in (-.626,-.23,.23,.626):
        rounded('Diffuser vane', (x,-2.223,.248), (.021,.116,.133), blue,.009)
    for sign in (-1,1):
        rounded('Side apron',(sign*.441,-2.227,.279),(.398,.064,.091),blue,.018)
        recess(splitter, (sign*.53,2.265,.172),(.239,.083,.045),.009)
        rounded('Splitter intake',(sign*.53,2.237,.172),(.23,.015,.039),seal,.006)
    recess(rear, (0,-2.315,.407), (.421,.174,.248), .021)
    recess(front, (0,2.31,.339), (.787,.16,.222), .031)
    # The body-colour surround sits proud of the grille mesh.
    line([(-.354,2.251,.575),(-.357,2.25,.664),(-.351,2.249,.688),
          (-.331,2.249,.699),(-.25,2.251,.701),(0,2.255,.704),
          (.25,2.251,.701),(.331,2.249,.699),(.351,2.249,.688),
          (.357,2.25,.664),(.354,2.251,.575)],.013,blue)
    for s in (-1,1):
        # Rounded jambs divide the intercooler and corner intakes.
        loft('Intake post',[[(s*x,y,z) for x,y in [
                (w-.016,d-.043),(w-.011,d+.004),(w-.006,d+.01),(w+.005,d+.01),
                (w+.017,d-.001),(w+.025,d-.052)]]
             for z,w,d in [(.21,.426,2.276),(.239,.418,2.274),(.294,.409,2.265),
                           (.447,.402,2.282),(.498,.405,2.294),(.523,.398,2.278)]],blue)
        rounded('Front number plate tab',(s*.151,2.294,.454),(.057,.014,.025),trim,.005)
        recess(rear, (s*.275,-2.304,.468), (.168,.126,.086), .01)
        recess(front, (s*.607,2.292,.311), (.285,.206,.124), .017)
        recess(front, (s*.648,2.30,.455), (.15,.176,.089), .014)
        # Follow the same rounded perimeter for the lamp carrier
        # and the boot seam. The outside edge wraps into the quarter.
        outline = [(.791,.697),(.79,.69),(.781,.685),(.43,.685),(.407,.687),
                   (.394,.692),(.384,.702),(.379,.717),(.379,.789),(.382,.808),
                   (.389,.826),(.4,.842),(.415,.852),(.433,.86),(.55,.898),
                   (.578,.91),(.597,.919),(.62,.923),(.69,.924),(.722,.919),
                   (.748,.908),(.766,.89),(.781,.865),(.791,.832),(.794,.79)]
        def moulding(x,z,t,depth):
            return (s*(.582+t*(x-.582)),-depth+.028*ease(.705,.806,x),.798+t*(z-.798))
        pocket = loft('Lamp carrier',[[moulding(x,z,t,d) for x,z in outline] for t,d in [
            (.98,2.218),(1,2.244),(1,2.252),(.995,2.255),(.981,2.257),(.957,2.258)]],blue)
        # Keep the face of the moulding smooth across the lamps.
        pocket.data.polygons[-1].use_smooth = False
        line([moulding(x,z,1,2.255) for x,z in outline[1:17]],.002)
        path = [(.598,-2.252,.915),(.596,-2.244,.921)]
        for y in (-2.238,-2.23,-2.215,-2.19,-2.16,-2.11,-2.06,-2.01,-1.94,-1.83,-1.71,-1.59):
            w,h = section(y)
            path.append((.596,y,h+.011))
        line([(s*x,y,z) for x,y,z in path],.0021)
        line([(s*x,y,.638) for x,y in [(.78,-2.195),(.812,-2.155),(.834,-2.092),
                                        (.845,-1.967),(.851,-1.87),(.857,-1.748)]],.0034)
    for bumper_mesh in [front,rear]:
        bevel = bumper_mesh.modifiers.new('Rolled rim','BEVEL')
        bevel.width = .006
        bevel.segments = 3
        bevel.angle_limit = radians(28)
        bevel.harden_normals = True

    for o in list(objects):
        if o.name.startswith(('Plate', 'Registration', 'District')):
            o.location.y += .035
        if o.name == 'Plate':
            o.scale.x *= 1.10
            o.scale.z *= 1.10
        if o.name.startswith(('Tail • reverse','Tail • inset')):
            o.location.y += .027
            o.scale.x *= 1.08
        if o.name.startswith('Intercooler • aperture'):
            o.location.y -= .044
        if o.name.startswith('Core • fin'):
            o.location.y -= .044
        if o.name.startswith('Brake duct'):
            o.location.y -= .047
            o.location.x = -.029 if o.data.vertices[0].co.x > 0 else .029
        if o.name.startswith('Marker •'):
            o.location.y -= .048
            o.location.x *= .648/.64
        if o.name.startswith('Tail • gasket'):
            # Thin separate gaskets leave a sliver of paint between lenses.
            factor = .927 if abs(o.location.x)>.6 else .91
            o.scale.x *= factor
            o.scale.z *= factor
            o.location.y -= .002
        if o.name.startswith('Headlight •'):
            for v in o.data.vertices:
                v.co.y -= .037*ease(.58,.8,abs(v.co.x))
                v.co.x *= .987
            for m in o.modifiers:
                if m.type == 'BEVEL':
                    m.width = .011


def reshape(line):
    for o in list(objects):
        if o.name.startswith(('Arch •', 'Rocker shoe', 'Door shut', 'Bonnet seam', 'Rear lip',
                              'Glass • lower seal', 'Quarter glass •', 'Plate • recess', 'Bumper • strake',
                              'Mirror • housing', 'Mirror • glass', 'Tail • pocket')):
            objects.remove(o, do_unlink=True)
    cloth = trim.copy()
    cloth.name = 'Seat cloth'
    cloth.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (.046,.059,.085,1)
    body(line)
    fascias(line)
    cabin(line)
