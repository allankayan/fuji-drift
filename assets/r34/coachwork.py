"""BNR34 body sections in metres, Blender +Y forward, Z up."""
from math import cos, sin, pi, sqrt, radians, atan2
import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

objects = bpy.data.objects
materials = bpy.data.materials
blue = materials['TV2 • Bayside blue']
seal = materials['Rubber • seals']
trim = materials['Graphite • aero']
chassis = objects['Chassis']


def skin_tree(part):
    """Local projection surface for trim fitted after the shell is shaped."""
    mesh = part.data
    return BVHTree.FromPolygons([v.co for v in mesh.vertices],
                                [f.vertices[:] for f in mesh.loop_triangles],all_triangles=True)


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


def curved(points, distance=.01, steps=5):
    """Quadratic fillets with equal setbacks on both legs of a corner."""
    pts = [Vector(p) for p in points]
    for i, p in enumerate(pts):
        a, b = pts[i-1]-p, pts[(i+1) % len(pts)]-p
        d = min(distance, .48*a.length, .48*b.length)
        for k in range(steps+1):
            t = k/steps
            yield p + d*((1-t)**2*a.normalized()+t*t*b.normalized())


def rounded(name, center, size, material, radius, tilt=0):
    x, y, z = (s/2 for s in size)
    o = loft(name, [[(a*x, b*y, h) for a,b in [(-1,-1), (1,-1), (1,1), (-1,1)]]
                    for h in [-z,z]], material)
    o.location = center
    o.rotation_euler.x = tilt
    bevel = o.modifiers.new('Round corners', 'BEVEL')
    # Leave a land between opposing bevels on shallow seals and plates.
    bevel.width = min(radius, .49*min(size))
    bevel.segments = 3
    return o


def window_seals(roof,line):
    # Follow the *subdivided* boundary. A raised outer bead, a recessed
    # edge and the quarter window trim all follow the same glass opening.
    bm = bmesh.new()
    bm.from_mesh(roof.data)
    bm.normal_update()
    edges = {e for e in bm.edges if sum(f.material_index==2 for f in e.link_faces)==1}
    while edges:
        start = min(edges,key=lambda e:e.index)
        edges.remove(start)
        ring = list(start.verts)
        while ring[-1] != ring[0]:
            e = next(e for e in ring[-1].link_edges if e in edges)
            edges.remove(e)
            ring.append(e.other_vert(ring[-1]))
        side = min(abs(v.co.x) for v in ring) > .56
        line([tuple(v.co+.001*v.normal) for v in ring],.0042 if side else .003,seal)
    bm.free()
    for s in (-1,1):
        # Rain channel at the transition into the roof.
        line([(s*x,y,z) for x,y,z in [
            (.717,.706,.929),(.71,.631,.975),(.677,.407,1.118),
            (.636,.227,1.227),(.61,.138,1.272),(.592,.063,1.299),
            (.578,-.011,1.31),(.568,-.129,1.326),(.567,-.34,1.333),
            (.568,-.565,1.329),(.571,-.731,1.316),(.579,-.835,1.294),
            (.596,-.925,1.26),(.647,-1.107,1.16),(.699,-1.349,1.016)]],.0032)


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
        pillar = -.637+.218*(z-1)
        front, back = f-df, b+db
        posts = [front-.032, front-.061, front-.155, pillar+.164, pillar+.046, pillar,
                 pillar-.048, pillar-.096, back+.229, back+.19, back+.15]
        if i >= 9:
            posts = [front+(back-front)*t for t in (.07,.12,.19,.34,.44,.51,.59,.65,.78,.85,.92)]
        points = [(w*u, f-df*d, z) for u,d in
                  [(0,0),(.46,.13),(.795,.36),(.904,.54),(.936,.64),(.976,.78),(1,1)]]
        # Round the upper corners and give the side windows a shallow bow.
        for k,y in enumerate(posts):
            bow = .014*(1-((y+.34)/1.18)**2)
            inset = .028 if k in (0,1,8,9,10) and i == 7 else 0
            points.append((w+bow-(.006 if 1 <= k <= 9 and 2 <= i <= 7 else 0), y + (-inset if k<2 else inset),z))
        points += [(w*u, b+db*d, z) for u,d in
                   [(1,1),(.98,.79),(.91,.53),(.88,.46),(.74,.27),(.45,.095),(0,0)]]
        rows.append(points + [(-x,y,z) for x,y,z in points[-2:0:-1]])
    roof = loft('Greenhouse • pillars, glazing & crown', rows, blue)
    roof.data.materials.append(seal)
    roof.data.materials.append(materials['Smoked glass'])
    piano = seal.copy()
    piano.name = 'Window frames'
    roof.data.materials.append(piano)
    n = len(rows[0])
    for face in roof.data.polygons:
        j,i = divmod(face.index,n)
        i = min(i,n-1-i)
        if 1 <= j <= 7 and i <= 3:
            face.material_index = 1 if j in (1,7) or i == 3 else 2
        if 1 <= j <= 7 and 7 <= i <= 16:
            face.material_index = 3 if j in (1,7) or i in (7,11,12,15,16) else 2
        if 3 <= j <= 7 and i >= 19:
            face.material_index = 1 if j in (3,7) or i == 19 else 2
    roof.data.polygons[-2].material_index = 1
    subsurf = roof.modifiers.new('Pillar radii', 'SUBSURF')
    subsurf.levels = 2
    bpy.context.view_layer.objects.active = roof
    bpy.ops.object.modifier_apply(modifier=subsurf.name)
    window_seals(roof,line)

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
    (-2.232,.721,.914), (-2.212,.761,.937), (-2.161,.814,.952),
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


def well(y,z):
    # Drawn steel behind the pull. The lip rolls into a deeper bowl.
    r = ((y+.516)/.085)**2 + ((z-.769)/.04)**2
    return .021*ease(1,.04,r)


def width_at(y,z):
    # A single surface for door, swept wheel lip and shoulder. The
    # radial section becomes a vertical return below axle height.
    w,h = section(y)
    d = abs(abs(y)-axle)
    r = sqrt(d*d + max(0,z-hub)**2)
    belt = .492-.032*y
    shoulder = max(0,(z-belt)/(h-belt))
    lower = max(0,(belt-z)/(belt-.17))
    panel = w - .05*lower**1.65 - .008*shoulder**2 - .071*shoulder**9
    # Short return below the swage, with the upper shoulder drawn out
    # over the rear wheels. Avoid a ridge around the entire wheel opening.
    panel -= (.006*ease(belt+.007,belt-.014,z)+.004*ease(.32,.23,z))*ease(.41,.64,d)
    panel += .006*ease(.53,.71,z)*ease(.916,.798,z)*ease(-.4,-1.23,y)
    lip = .89-.032*(d/opening)**2-.03*ease(.36,.14,z)
    lip -= .006*ease(.361,opening,r)
    return panel+(lip-panel)*ease(.49,.374,r)-well(y,z)


def split(y):
    # Shared vertical datum for the return, bumper top and shut line.
    return .576 if y > 0 else .572+.056*min(.34,max(0,-y-1.69))


def return_width(y, z):
    fold = ease(1.693,1.703,abs(y))*ease(split(y),split(y)-.012,z)
    return width_at(y,z)-(.023+.036*ease(.44,.22,z))*fold


def bumper_end(y, z, width):
    # Carry the rolled arch onto the bumper before relaxing into its
    # broader section. Both ends meet the quarter at the same shut line.
    junction = split(y)
    width += (width_at(y,junction)-width)*ease(junction-.10,junction,z)
    return width+(width_at(y,z)-width)*ease(1.814,1.693,abs(y))


def flank_normals(mesh):
    # At the arch the sampling grid turns from vertical to radial.
    # Derive normals from the actual panel surface there, so reflections
    # do not change direction at the transition between the two grids.
    normals = [(0.,0.,0.)]*len(mesh.vertices)
    for vertex in mesh.vertices:
        x,y,z = vertex.co
        if abs(y) > 2.024 or abs(x) < .748:
            continue
        if abs(abs(x)-return_width(y,z)) > .0001 or z > section(y)[1]-.004:
            continue
        step = .001
        panel = width_at if z >= split(y)-.00001 else return_width
        dy = panel(y-step,z)-panel(y+step,z)
        dz = panel(y,z-step)-panel(y,z+step)
        size = sqrt(4*step*step+dy*dy+dz*dz)
        normals[vertex.index] = ((2 if x>0 else -2)*step/size,dy/size,dz/size)
    mesh.normals_split_custom_set_from_vertices(normals)


def roof_normals(mesh):
    normals = [(0.,0.,0.)]*len(mesh.vertices)
    for vertex in mesh.vertices:
        x,y,z = vertex.co
        blend = ease(1.307,1.35,z)
        if blend:
            crown = (.114*x+.43*x**5,.222*(y+.436),1.)
            normals[vertex.index] = tuple((1-blend)*a+blend*b for a,b in zip(vertex.normal,crown))
    mesh.normals_split_custom_set_from_vertices(normals)


def skin(y):
    w,h = section(y)
    d = abs(abs(y)-axle)
    low = .17+ease(1.71,1.96,abs(y))*(.094 if y<0 else .035)
    low += .034*ease(1.65,1.693,-y)*ease(1.91,1.76,-y)
    belt = .492-.032*y
    levels = [low,low+.02,low+.05,low+.084,low+.12,
              .5*(low+.12+belt-.032),belt-.032,belt-.013,belt-.006,
              belt,belt+.006,belt+.017,belt+.039]
    # Extra cross-sections over the concave handgrip area.
    levels += [belt+(h-belt)*t for t in (.21,.41,.517,.552,.57,.59,.614,.641,.67,
               .698,.728,.747,.763,.78,.8,.82,.85,.88,.91,.94,.97,.99,1.)]
    if d < .59:
        # Keep quads dense on the roll. Transition to the ordinary
        # cross section before the straight vertical door seams.
        z = hub+sqrt(max(0,opening**2-d*d))
        start = z if d <= opening+.000001 else low
        roll = [start+(z-start)*t for t in (0,.25,.5,.75)]
        roll += [z+(h-z)*t for t in (.0,.007,.015,.025,.037,.053,.067,.085,.11,.14,
                 .17,.205,.24,.28,.32,.366,.41,.46,.51,.56,.61,.66,.71,.76,.80,.843,
                 .88,.916,.946,.972,.989,1.)]
        # Settle the upper rows onto the waist before the pressed line
        # begins. Keep the axle-height rows around the vertical lip.
        transition = ease(.365,.41,d) if abs(y)<axle else ease(.383,.59,d)
        if abs(y)<axle:
            for i in range(6):
                levels[i] = roll[i]+(levels[i]-roll[i])*ease(.383,.59,d)
        levels = [a+(b-a)*transition for a,b in zip(roll,levels)]
    if abs(y) > 1.645:
        # Keep the seam at the same vertex index from arch to bumper.
        # Sliding it between rows would pull a triangle out of the panel
        # wherever the radial grid changes spacing.
        seam = split(y)
        base = max(hub,levels[0])
        joint = [levels[0]+(base-levels[0])*i/4 for i in range(4)]
        joint += [base+(seam-.012-base)*i/12 for i in range(13)]
        joint += [seam-.005,seam,seam+.008]
        joint += [seam+.008+(h-seam-.008)*i/16 for i in range(1,17)]
        t = ease(1.645,1.687,abs(y))*ease(2.16,2.095,abs(y))
        levels = [a+(b-a)*t for a,b in zip(levels,joint,strict=True)]
    outer = [(return_width(y,z),z) for z in levels]
    # Curl up inside the sill, including where the nose tapers sharply.
    return [(min(w-.105,outer[0][0]-.035),levels[0]+.003)]+outer


def pull_pockets(bm):
    # Replace the rectangular patch with concentric elliptical edge loops.
    # Reflections follow the rolled edge even within a few cm of the handle.
    cy,cz = -.516,.769
    for side in (-1,1):
        faces = set()
        for f in bm.faces:
            x,y,z = f.calc_center_median()
            if side*x < .72 or not -.64 < y < -.4:
                continue
            belt = .492-.032*y
            if .41 < (z-belt)/(section(y)[1]-belt) < .8:
                faces.add(f)
        boundary = {v for f in faces for e in f.edges if any(n not in faces for n in e.link_faces)
                    for v in e.verts}
        bmesh.ops.delete(bm,geom=list(faces),context='FACES')
        def angle(v):
            return atan2((v.co.z-cz)/.04,(v.co.y-cy)/.085)
        loop = sorted(boundary,key=angle)
        angles = [angle(v) for v in loop]
        for r in (1.21,1.12,1.05,1.01,1,.98,.955,.92,.875,.82,.76,.696,.62,.54,.46,.38,.30,.22,.15,.07):
            ring = []
            for a in angles:
                y,z = cy+.085*r*cos(a),cz+.04*r*sin(a)
                ring.append(bm.verts.new((side*width_at(y,z),y,z)))
            for i in range(len(ring)):
                bm.faces.new([loop[i-1],loop[i],ring[i],ring[i-1]])
            loop = ring
        bm.faces.new(loop)


def hood_duct(bm):
    # Open only the strip between the two longitudinal hood edges
    # flanking the intake. Keep the existing vertices along both edges.
    patch = [f for f in bm.faces if -.322<f.calc_center_median().x<-.254
             and 1.13<f.calc_center_median().y<1.453 and f.calc_center_median().z>.8]
    sides = {}
    for f in patch:
        for v in f.verts:
            sides.setdefault(v.co.y,set()).add(v)
    bmesh.ops.delete(bm,geom=patch,context='FACES_ONLY')
    rows = []
    for y,ends in sorted(sides.items()):
        left,right = sorted(ends,key=lambda v:v.co.x)
        if y < 1.145 or y > 1.436:
            rows.append([left,right])
            continue
        t = ease(1.43,1.15,y)
        width = .024+.034*t
        depth = .035*ease(1.431,1.135,y)
        row = [left]
        for sign in (-1,1):
            section = [(.008,0),(.007,.0015),(.002,.002),(.0005,.001),(0,-depth)]
            for off,h in section[:: -sign]:
                x = -.283+sign*(width+off)
                f = (x-left.co.x)/(right.co.x-left.co.x)
                z = left.co.z+f*(right.co.z-left.co.z)
                row.append(bm.verts.new((x,y,z+h)))
        rows.append(row+[right])
    for a,b in zip(rows,rows[1:]):
        if len(a)==len(b):
            for i in range(len(a)-1):
                f = bm.faces.new([a[i],a[i+1],b[i+1],b[i]])
                if i not in (0,len(a)-2):
                    f.material_index = 1 if i==5 else 2
        else:
            if len(a)>len(b):
                a,b = b,a
            bm.faces.new([a[0],b[0],b[1]])
            bm.faces.new([a[1],b[-2],b[-1]])
            bm.faces.new([a[0],a[1],b[-2],b[1]])
            cap = bm.faces.new(b[1:-1])
            cap.material_index = 1


def body(line):
    samples = {round(a+(b-a)*t/4,6) for (a,*_), (b,*_) in zip(stations,stations[1:]) for t in range(4)}
    samples.add(stations[-1][0])
    samples.update((1.136,1.145,1.15,1.16,1.18,1.24,1.304,1.361,1.405,1.43,1.436,1.445))
    samples.update(round(-.64+.013*i,6) for i in range(19))
    samples.update(round(-.96+.04*i,6) for i in range(49))
    for s in (-1,1):
        samples.update(round(s*(.732+.012*i),6) for i in range(21))
        samples.update(s*y for y in (1.693,1.695,1.701,1.711,1.753,1.791,1.836,1.929,1.98))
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
            # Return inside the fascia, including the number plate well.
            back = .132*ease(-2.02,-2.245,y)*ease(.641,.50,z)
            front = .064*ease(2.07,2.22,y)*ease(.749,.56,z)
            lens = ease(.345,.406,abs(x))*ease(.731,.692,z)*ease(.53,.582,z)
            front += (.043+.083*ease(.576,.779,abs(x)))*ease(1.995,2.195,y)*lens
            # Convex boot face. Curl the top of the lid into the deck.
            crown = (.016*(x/.8)**2 + .017*ease(.875,.945,z))*ease(-2.16,-2.245,y)
            return x,y+back-front+crown,z
        rows.append([point(x,z) for x,z in flank] + [point(0,h+.031-.125*cabin)] +
                    [point(-x,z) for x,z in reversed(flank)])
    shell = loft('Body • quarter panels & hood',rows,blue)
    shell.data.materials.append(seal)
    shell.data.materials.append(trim)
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
    pull_pockets(bm)
    hood_duct(bm)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(shell.data)
    bm.free()
    for s in (-1,1):
        # Rising spats terminate the sill extrusion ahead of the tyre.
        rows = []
        for i in range(49):
            y = -.973+i*1.946/48
            end = ease(.51,.968,abs(y))
            x0 = width_at(y,.222)
            rows.append([(s*x,y,z) for x,z in [
                (.758,.126),(.824+.022*end,.126),(.837+.022*end,.13),
                (.842+.022*end,.139),(.844+.022*end,.154+.021*end),
                (.841+.022*end,.167+.027*end),(.833+.022*end,.178+.031*end),
                (.813+.032*end,.188+.035*end),(x0+.009,.199+.038*end),
                (x0+.002,.207+.043*end),(x0+.001,.221+.041*end),
                (x0-.029,.221+.041*end),(.758,.187)]])
        loft('Rocker shoe '+str(s),rows,blue)
        # Bezier shut lines follow the outer skin. Include the lower
        # door return and the two short joints in the rocker mouldings.
        door = [[(.69,.879),(.76,.824),(.776,.454),(.754,.305)],
                [(.754,.305),(.749,.26),(.728,.235),(.694,.228)],
                [(.694,.228),(.498,.22),(-.24,.22),(-.419,.228)],
                [(-.419,.228),(-.581,.241),(-.688,.566),(-.701,.729)],
                [(-.701,.729),(-.706,.81),(-.689,.884),(-.683,.916)]]
        path = []
        for span in door:
            for i in range(32):
                t = i/32
                coeff = [(1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3]
                y,z = [sum(a*b for a,b in zip(coeff,v)) for v in zip(*span)]
                path.append((s*(width_at(y,z)+.0001),y,z))
        line(path,.0021)
        for k in (6,42):
            line([(x+s*.0006,y,z) for x,y,z in rows[k][1:11]],.0014)
        path = []
        for y in sorted(samples):
            if y >= .799:
                w,h = section(y)
                path.append((s*.704*w,y,h+.011+.013*ease(.78,1.21,y)*ease(2.23,2.10,y)))
        line(path,.0021)
    # Rolled edge of the fuel door. All stations follow the curved
    # quarter, including the small amount of crown across the flap.
    corners = list(curved([(-.078,-.061),(-.078,.061),(.078,.061),(.078,-.061)],.017))
    edge = []
    for a,b in zip(corners,corners[1:]+corners[:1]):
        count = max(1,int((b-a).length/.009))
        edge += [a.lerp(b,k/count) for k in range(count)]
    def flap_point(p,k,offset):
        y,z = -1.608+k*p.x,.779+k*p.y
        return width_at(y,z)+offset,y,z
    line([flap_point(p,1,.00025) for p in edge+edge[:1]],.00155)
    loft('Fuel door',[[flap_point(p,k,d) for p in edge] for k,d in
          [(.94,-.008),(.978,-.001),(.977,.0007),(.965,.0014),(.936,.0018),
           (.88,.0019),(.74,.002),(.54,.0021),(.34,.0022),(.14,.0023)]],blue)
    for o in objects:
        if o.name.startswith('Sill return'):
            o.location.x *= .978


def bumper(name, levels, material):
    rows = []
    for z, reach, w in levels:
        half = [(w*u,reach-d,z) for u,d in [
            (.26,.003),(.5,.009),(.64,.015),(.74,.023),(.82,.033),
            (.877,.046),(.922,.067),(.955,.097),(.978,.135),
            (.99,.179),(.997,.232),(1,.286)]]
        # Return around to the wheel opening, tucked into the rolled arch.
        for y in (1.887,1.836,1.791,1.753,1.737,1.711,1.701,1.695,1.693):
            end = ease(1.94,1.69,y)
            width = w+(.857-w-.027*ease(.36,.17,z))*end
            height = z-.003*ease(.564,.579,z)
            half.append((bumper_end(y,height,width),y,height))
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
        (.539,2.289,.851),(.552,2.273,.846),(.564,2.244,.838),
        (.579,2.213,.827)],blue)
    splitter = bumper('Splitter',[(.12,2.299,.856),(.134,2.300,.864),(.147,2.299,.865),
                       (.157,2.285,.852),(.19,2.278,.845),(.206,2.286,.847)],trim)
    for sign in (-1,1):
        recess(splitter, (sign*.53,2.265,.172),(.239,.083,.045),.009)
        rounded('Splitter intake',(sign*.53,2.237,.172),(.23,.015,.039),seal,.006)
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
                           (.447,.402,2.282),(.498,.405,2.289),(.523,.398,2.278)]],blue)
        rounded('Front number plate tab',(s*.151,2.292,.454),(.057,.014,.025),trim,.005)
        recess(front, (s*.607,2.292,.311), (.285,.206,.124), .017)
        recess(front, (s*.648,2.30,.455), (.15,.176,.089), .014)
    bevel = front.modifiers.new('Rolled rim','BEVEL')
    bevel.width = .006
    bevel.segments = 3
    bevel.angle_limit = radians(28)
    bevel.harden_normals = True

    for o in list(objects):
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


def reshape(line):
    for o in list(objects):
        if o.name.startswith(('Arch •', 'Rocker shoe', 'Door shut', 'Bonnet seam', 'Rear lip',
                              'Glass • lower seal', 'Quarter glass •', 'Plate • recess', 'Bumper • strake',
                              'Mirror • housing', 'Mirror • glass', 'Tail • pocket', 'Tail • gasket',
                              'Tail • reverse', 'Tail • inset', 'Tail • bumper', 'Valance',
                              'Plate • surround', 'Pull', 'Handle recess', 'Repeater')):
            objects.remove(o, do_unlink=True)
    cloth = trim.copy()
    cloth.name = 'Seat cloth'
    cloth.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (.046,.059,.085,1)
    body(line)
    fascias(line)
    cabin(line)
