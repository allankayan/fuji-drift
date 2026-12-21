"""BNR34 lettering. Profiles in millimetres, read left-to-right from outside."""
from math import cos, pi, sin
import bmesh
import bpy
from coachwork import chassis, loft, materials, objects, seal, width_at
from details import alloy, turned
from tail import rail_depth

chrome = alloy.copy()
chrome.name = 'Badge chrome'
finish = chrome.node_tree.nodes.get('Principled BSDF').inputs
finish['Base Color'].default_value = (.78,.79,.8,1)
finish['Metallic'].default_value = .88
finish['Roughness'].default_value = .16
red = materials['Stop • lens']


def stamp(name, outlines, pos, material, thickness, bevel, scale=1, angle=0, parent=chassis):
    """Extrude a set of closed contours, including counters, in the badge plane."""
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '2D'
    data.fill_mode = 'BOTH'
    data.extrude = thickness*.0005*scale
    data.bevel_depth = bevel*.001*scale
    data.bevel_resolution = 1 if scale > .6 else 0
    data.materials.append(material)
    for outline in outlines:
        path = data.splines.new('POLY')
        path.use_cyclic_u = True
        path.points.add(len(outline)-1)
        for point, (u,v) in zip(path.points, outline):
            point.co = (u*.001*scale, v*.001*scale, 0, 1)
    part = objects.new(name, data)
    bpy.data.collections['Bodywork'].objects.link(part)
    part.parent = parent
    part.location = pos
    part.rotation_euler = (pi/2,0,angle)


def polish(part):
    mesh = part.data
    # Blender may bridge collinear points along the tops of adjacent
    # glyphs with empty triangles. Remove them before bending the stamping.
    empty = {t.polygon_index for t in mesh.loop_triangles if t.area==0 and
             len(mesh.polygons[t.polygon_index].vertices)==3}
    if empty:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.index in empty],context='FACES')
        bm.to_mesh(mesh)
        bm.free()
    # Bend the back of each stroke onto the same pressing it is glued to.
    if part.name.startswith(('V-spec','Grade','Skyline script')):
        for v in mesh.vertices:
            x = part.location.x+v.co.x
            offset = .0032 if part.name.startswith('Grade enamel') else .0014
            v.co.z += rail_depth(x)+part.location.y+offset
        mesh.update()
    if part.name.startswith('Fender'):
        x,y,z = part.location
        sign = 1 if x > 0 else -1
        for v in mesh.vertices:
            v.co.z += width_at(y+sign*v.co.x,z+v.co.y)-width_at(y,z)
        mesh.update()
    # Crown the flat faces and preserve bevel normals around cut-outs.
    height = max(abs(v.co.y) for v in mesh.vertices)
    normals = [(0.,0.,0.)]*len(mesh.loops)
    for face in mesh.polygons:
        if face.normal.z < .999:
            continue
        for index in face.loop_indices:
            x,y,_ = mesh.vertices[mesh.loops[index].vertex_index].co
            normals[index] = (.027*x/height,.116*y/height,1.)
    mesh.normals_split_custom_set(normals)


def shifted(path, x, y=0):
    return [(u+x,v+y) for u,v in path]


def nissan():
    # A roll on each rim of the open casting leaves the lid visible
    # right through the ring. The bridge crowns above the flanges.
    centre = (0,-2.260,.799)
    turned('Ring bedding', [(0,.032),(.0018,.032),(.0018,.0435),(0,.0435)],
           seal,centre,count=96)
    turned('Nissan ring', [(.001,.033),(.004,.033),(.005,.0334),(.006,.0345),
                           (.0064,.0355),(.0068,.038),(.0065,.0395),(.0058,.041),
                           (.005,.042),(.003,.0425),(.001,.0425)],chrome,centre,count=96)
    bar = [(-.048,.85),(-.0477,.94),(-.047,1),(-.039,1),(0,1.08),
           (.039,1),(.047,1),(.0477,.94),(.048,.85)]
    loft('Nissan bridge', [[(x,-2.260-d,.799+k*z) for d,z in [
        (.005,-.009),(.007,-.010),(.009,-.010),(.0102,-.0097),(.011,-.0088),
        (.0114,-.007),(.0114,.007),(.011,.0088),(.0102,.0097),(.009,.010),
        (.007,.010),(.005,.009)]] for x,k in bar],chrome)
    n = [(0,0),(0,12),(3.8,12),(9,4.7),(9,12),(12,12),(12,0),(8.3,0),(3,7.4),(3,0)]
    s = [(0,0),(0,2.7),(7.3,2.7),(8,3.1),(8,4.2),(7.4,4.7),(2.7,4.7),
         (1.3,5),(.3,6.1),(0,7.3),(0,9.3),(.4,10.6),(1.6,11.7),(3,12),
         (11,12),(11,9.3),(3.9,9.3),(3.2,8.9),(3.2,7.9),(3.9,7.4),(8.6,7.4),
         (10,7),(11,6),(11.3,4.6),(11.3,2.7),(10.9,1.4),(9.8,.4),(8.5,0)]
    a = [(0,0),(4.9,12),(9.3,12),(14.3,0),(10.6,0),(9.8,2.2),(4.4,2.2),(3.5,0)]
    paths = [n,[(14.1,0),(14.1,12),(17.4,12),(17.4,0)],shifted(s,19.5),shifted(s,32.4),
             shifted(a,44.1),shifted([(5.3,4.9),(8.8,4.9),(7.1,9.2)],44.1),shifted(n,59.5)]
    stamp('Nissan inlay',[shifted(path,-35.75,-6) for path in paths],(0,-2.2716,.799),seal,.4,.06)


def gtr(pos, scale=1, angle=0, parent=chassis):
    # The compressed G and T share the top line. A second red pressing
    # follows the flared serifs inside the chromed R.
    g = [(-3.5,33),(-31,33),(-35,32.6),(-37.6,31.4),(-39.6,29),(-40.7,26.6),(-41,24),(-41,17),(-40.7,14),(-39.6,11.8),
         (-37.4,9.7),(-35,8.5),(-32,8),(-2,8),(-2,22),(-19,22),(-19,17),(-12,17),(-12,14),
         (-26,14),(-29,15),(-30,18),(-30,23),(-29,26),(-26,27),(-3.5,27)]
    t = [(0,33),(41,33),(41,27),(26,27),(26,8),(15,8),(15,27),(0,27)]
    r = [(-38,3),(22,3),(29,2),(32,.9),(34,-.4),(36,-2.5),(37.5,-5.5),(38,-8),(37.6,-10.7),(36.7,-13),(34,-16),
         (29,-18),(23,-19),(32,-28),(39,-29),(39,-33),(17,-33),(3,-19),
         (-18,-19),(-18,-28),(-12,-29),(-12,-33),(-38,-33),(-38,-29),
         (-32,-28),(-32,-2),(-38,-1)]
    hole = [(-18,-4),(18,-4),(21,-5),(22,-7),(21,-10),(18,-11),(-18,-11)]
    enamel = [(-36,1.5),(22,1.5),(28,.6),(31,-.5),(33,-1.9),(34.5,-3.6),(35.5,-5.6),(36,-8),
              (35,-12),(32,-15),(27,-16.6),(19,-17.5),(31,-29.4),(37,-30.5),
              (37,-31.6),(18,-31.6),(4,-17.4),(-19.6,-17.4),(-19.6,-29.4),
              (-14,-30.5),(-14,-31.6),(-36,-31.6),(-36,-30.5),(-30.4,-29.4),
              (-30.4,-.8),(-36,.3)]
    window = [(-19.6,-2.4),(18,-2.4),(22,-3.6),(23.8,-7),(22.5,-11),(18,-12.6),(-19.6,-12.6)]
    stamp('GT-R brightwork',[g,t,r,hole],pos,chrome,3.3,1.14,scale,angle,parent)
    x,y,z = pos
    face = (x+.003*scale*sin(angle),y-.003*scale*cos(angle),z)
    stamp('R enamel',[enamel,window],face,red,.65,.38,scale,angle,parent)


def skyline():
    # Squared, wide strokes of the lettering below the boot shut line.
    s = [(58,14),(12,14),(10,13),(10,11),(12,10),(50,6),(56,4),(58,1),
         (58,-9),(56,-12),(51,-14),(0,-14),(0,-8),(46,-8),(48,-7),(48,-5),
         (46,-4),(8,0),(2,2),(0,5),(0,13),(2,17),(7,19),(58,19)]
    k = [(0,-14),(0,19),(10,19),(10,7),(17,7),(41,19),(56,19),(25,3),
         (57,-14),(40,-14),(17,-1),(10,-1),(10,-14)]
    y = [(0,19),(15,19),(30,8),(45,19),(59,19),(35,1),(35,-14),(25,-14),(25,1)]
    l = [(0,19),(10,19),(10,-7),(49,-7),(49,-14),(0,-14)]
    i = [(0,19),(11,19),(11,-14),(0,-14)]
    n = [(0,-14),(0,19),(10,19),(46,-3),(46,19),(56,19),(56,-14),(46,-14),(10,8),(10,-14)]
    e = [(55,19),(55,13),(10,13),(10,6),(52,6),(52,0),(10,0),(10,-8),(55,-8),
         (55,-14),(0,-14),(0,19)]
    for glyph,x in zip([s,k,y,l,i,n,e],[-261,-178,-97,-14,61,97,181]):
        path = [((u+x+12)*.97,v*.88) for u,v in glyph]
        stamp('Skyline script',[path],(0,-2.256,.648),chrome,1.8,1.15)


def vspec():
    v = [(0,13),(7,13),(13,-7),(26,13),(33,13),(17,-12),(9,-12)]
    dot = [(30,0),(35,0),(35,-4),(30,-4)]
    s = [(61,6),(44,6),(40,5),(38,2),(38,-3),(40,-5),(55,-5),(55,-8),
         (38,-8),(38,-12),(56,-12),(59,-11),(61,-9),(61,-3),(59,-1),
         (44,-1),(44,2),(61,2)]
    p = [(66,-18),(66,6),(86,6),(89,5),(90,2),(90,-8),(88,-11),(85,-12),(72,-12),(72,-18)]
    hole = [(72,2),(84,2),(84,-8),(72,-8)]
    e = [(116,-12),(98,-12),(95,-10),(94,-7),(94,2),(96,5),(99,6),
         (113,6),(116,5),(118,3),(118,-5),(100,-5),(100,-8),(116,-8)]
    counter = [(100,2),(112,2),(112,-1),(100,-1)]
    c = [(144,6),(126,6),(123,5),(122,2),(122,-8),(123,-11),(126,-12),
         (144,-12),(144,-8),(128,-8),(128,2),(144,2)]
    paths = [[(u+.15*z,z) for u,z in path] for path in [v,dot,s,p,hole,e,counter,c]]
    stamp('V-spec',paths,(.523,-2.243,.641),chrome,1.8,.4)
    numeral = [[(0,14),(23,14),(23,10),(20,10),(20,-8),(23,-8),(23,-12),
                (0,-12),(0,-8),(3,-8),(3,10),(0,10)],[(9,10),(14,10),(14,-8),(9,-8)]]
    stamp('Grade surround',numeral,(.675,-2.243,.641),chrome,1.8,1.1)
    stamp('Grade enamel',numeral,(.675,-2.245,.641),red,.5,.13)


def badges():
    for o in list(objects):
        if o.name.startswith('Trunk •') or (o.type=='FONT' and o.data.body in ('GT','R')):
            objects.remove(o, do_unlink=True)
    nissan()
    vspec()
    skyline()
    gtr((.296,-2.259,.769),1.02,.016)
    gtr((0,2.252,.642),1.14,pi)
    for side in (-1,1):
        for axle in ('F','R'):
            wheel = objects['Wheel.'+axle+('L' if side < 0 else 'R')]
            gtr((side*.122,0,0),.384,side*pi/2,wheel)
        fender_mark(side)


def fender_mark(side):
    # Separate chrome and enamel layers on each wing.
    z,y = .376,.88
    x = width_at(y,z)
    def layer(name,paths,mat,depth,bevel):
        stamp(name,paths,(side*(x+depth),y,z),mat,1,bevel,1,side*pi/2)
    shield = [(-25,24),(25,24),(21,-12),(0,-26),(-21,-12)]
    layer('Fender edge',[shield],chrome,.0028,.95)
    layer('Fender enamel', [[(a*.9,b*.9) for a,b in shield]],red,.0041,.34)
    g = [(-1,17),(-18,17),(-16,-9),(-1,-18),(-1,6),(-10,6),
         (-10,1),(-6,1),(-6,-8),(-11,-5),(-13,12),(-1,12)]
    t = [(1,17),(19,17),(18,11),(13,11),(11,-11),(5,-15),(7,11),(1,11)]
    layer('Fender GT',[g,t],chrome,.0052,.45)
