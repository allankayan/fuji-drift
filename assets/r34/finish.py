"""Build the game model from r34-blockout.blend in a background Blender session."""
from math import atan2, radians, tau
from os import environ
from pathlib import Path

import sys

import bpy

root = Path(bpy.data.filepath).parent
sys.path.insert(0, str(root))
sys.dont_write_bytecode = True
from coachwork import reshape, flank_normals, roof_normals
from details import exterior
from tail import rear
from headlamps import headlamps
from emblems import badges, polish
from occlusion import bake

vehicle = bpy.data.collections['01   |   BNR34']
objects = bpy.data.objects
chassis = objects['Chassis']
materials = bpy.data.materials
seal = materials['Rubber • seals']
red = materials['Stop • lens']
green = materials['Plate • enamel']


def select(group):
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:
        o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]


def surface(name, image):
    mat = materials.new(name)
    nodes = mat.node_tree.nodes
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = bpy.data.images.load(str(root / (image + '.webp')), check_existing=True)
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = .33
    mat.node_tree.links.new(texture.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def line(points, radius=.003, material=seal):
    data = bpy.data.curves.new('Coachwork', 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 1 if radius > .004 else 0
    data.materials.append(material)
    spline = data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for point, co in zip(spline.points, points):
        point.co = (*co, 1)
    o = objects.new('Coachwork', data)
    vehicle.objects.link(o)
    o.parent = chassis


def label(text, pos, size, material):
    o = objects['Registration'].copy()
    o.name = 'Registration • '+text
    o.data = o.data.copy()
    vehicle.objects.link(o)
    o.data.body = text
    o.data.size = size
    o.data.materials[0] = material
    o.location = pos
    return o


reshape(line)

# Keep the registration and badges sharp at oblique angles.
objects['Registration'].data.size *= 1.14
objects['Registration'].data.resolution_u = 10
objects['Registration'].scale.x *= .86
district = objects['District']
district.data.body = '静岡 330'
district.data.size = .055
font = bpy.data.fonts.load(environ.get('R34_FONT', '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'))
district.data.font = font
label('わ', (-.132, -2.258, .386), .048, green).data.font = font
rotor = seal.copy()
rotor.name = 'Brake disc'
stop = red.copy()
stop.name = 'High stop'
objects['High stop'].data.materials[0] = stop
exterior(line)
rear(line)
headlamps(line)
badges()
for o in list(vehicle.all_objects):
    if o.name.startswith(('Headlight •', 'Projector •', 'Grille • rib', 'Side intake • lip')):
        objects.remove(o, do_unlink=True)

# Inset grille mesh.
mesh_wire = materials['Graphite • aero']
for i in range(-23, 24):
    line([(i*.016, 2.255, .252), (i*.016, 2.255, .418)], .0024, mesh_wire)
for i in range(-19, 20):
    x = i*.017
    for slope in (-1, 1):
        line([(x-.043*slope, 2.247, .593), (x+.043*slope, 2.247, .7)], .0017, mesh_wire)
for sign in (-1, 1):
    for i in range(13):
        x = sign*(.503+.017*i)
        for slope in (-1, 1):
            line([(x-.032*slope, 2.235, .25), (x+.032*slope, 2.235, .373)], .002, mesh_wire)
# More segments on small rolled edges, without subdividing the whole body.
for o in vehicle.all_objects:
    for mod in o.modifiers:
        if mod.type == 'BEVEL' and mod.width >= .007:
            mod.segments = 3

select([o for o in vehicle.all_objects if o.type != 'EMPTY'])
bpy.ops.object.convert(target='MESH')
tail = surface('Ruby optics', 'optics')
rings = surface('Brake optics', 'optics')
head = surface('Clear optics', 'optics')
glass = materials['Smoked glass']
glass.diffuse_color = (.055, .105, .17, .42)
glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .42
tire = surface('Sidewalls', 'rubber')


# Tune the base layers in the shared model so viewers without the game's
# probe and microstructure shaders still get the correct material classes.
for name, color, metallic, roughness in [
    ('Brake disc', (.244,.235,.213), .78, .435),
    ('Stainless exhaust', (.542,.484,.413), .88, .22),
    ('Mirror silver', (.68,.736,.79), .99, .072),
    ('Reflector bowls', (.83,.863,.92), .9, .19),
    ('Seat cloth', (.046,.059,.085), 0., .83),
    ('Window frames', (.006,.008,.012), 0., .197),
    ('Carbon twill', (.034,.04,.055), .51, .34),
    ('Rubber • tread', (.021,.02,.021), 0., .82),
    ('Smoked glass', (.02,.04,.07), 0., .09),
    ('Headlamp glass', (.08,.11,.14), 0., .067),
]:
    inputs = materials[name].node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (*color,1)
    inputs['Metallic'].default_value = metallic
    inputs['Roughness'].default_value = roughness
tire.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = .71

for name in ('TV2 • Bayside blue','TV2 • shoulder','Carbon twill','Ruby optics',
             'Brake optics','Clear optics','Indicator','High stop'):
    inputs = materials[name].node_tree.nodes.get('Principled BSDF').inputs
    inputs['Coat Weight'].default_value = 1.
    inputs['Coat Roughness'].default_value = .19 if name == 'Carbon twill' else .1
    if name.startswith('TV2'):
        inputs['Base Color'].default_value = (.002,.114,.75,1)
        inputs['Metallic'].default_value = .72
        inputs['Roughness'].default_value = .33


def project(o, material, uv):
    mesh = o.data
    layer = mesh.uv_layers.active
    mesh.materials[0] = material
    for loop in mesh.loops:
        p = mesh.vertices[loop.vertex_index].co
        layer.data[loop.index].uv = uv(*p)


# Coordinates in the artist's 1254 px atlas, origin at top left.
def lens(u, v):
    return u/1254, 1-v/1254


for o in list(vehicle.all_objects):
    if o.type != 'MESH':
        continue
    mesh = o.data
    name = o.name
    # Keep one named UV set when Blender joins the mixed primitives.
    layer = mesh.uv_layers.active or mesh.uv_layers.new()
    layer.name = 'UVMap'
    # Blender initialises each new quad to a separate unit square.
    # Untextured parts should share vertices across those boundaries.
    layer.data.foreach_set('uv',[0.]*(2*len(mesh.loops)))
    # Object-space box projection with a uniform physical texel size.
    # Work in the parent attachment's coordinates even on rotated fittings.
    if mesh.materials[0].name in ('TV2 • Bayside blue','TV2 • shoulder','Graphite • aero',
                                   'Gunmetal','Machined alloy','Stainless exhaust','Carbon twill'):
        transform = o.matrix_local
        orient = transform.to_3x3().inverted_safe().transposed()
        vertices = [transform @ v.co for v in mesh.vertices]
        for f in mesh.polygons:
            normal = orient @ f.normal
            axis = max(range(3),key=lambda i: abs(normal[i]))
            for index in f.loop_indices:
                x,y,z = vertices[mesh.loops[index].vertex_index]
                u,v = ((y,z),(x,z),(x,y))[axis]
                layer.data[index].uv = (u/.144,v/.144)
    if name.startswith(('GT-R brightwork', 'R enamel', 'Skyline script', 'V-spec',
                        'Grade', 'Fender', 'Nissan inlay')):
        polish(o)
    if name.startswith(('Body •', 'Greenhouse')):
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=radians(28))
    if name.startswith('Greenhouse'):
        roof_normals(mesh)
    if name.startswith('Body •'):
        flank_normals(mesh)
    if name.startswith(('Tail • ruby', 'Tail • light ring', 'Tail • center')):
        outer = abs(o.location.x) > .6
        cx, radius = (310, .10) if outer else (936, .078)
        material = rings if name.startswith('Tail • light ring') else tail
        project(o, material, lambda x, y, z: lens(cx + 280*x/radius, 320 - 286*z/radius))
    elif name.startswith(('Tail • inset', 'Marker • lens')):
        fog = o.location.y < 0 and o.location.x > 0
        project(o, head, lambda x, y, z: lens(939 + x*3660, (1060 if fog else 817) - 2720*z))
    elif name.startswith('245/40'):
        sign = -1 if name.endswith('L') else 1
        project(o, tire, lambda x, y, z: lens(626 + sign*y*1895, 627 - z*1895))
        for face in mesh.polygons:
            if face.material_index != 1:
                continue
            # Unwrap the tread around X with an unbroken UV seam at pi.
            centre = atan2(face.center.z,face.center.y)/tau
            for index in face.loop_indices:
                x,y,z = mesh.vertices[mesh.loops[index].vertex_index].co
                angle = atan2(z,y)/tau
                layer.data[index].uv = (.5+x/.216,8*(angle+round(centre-angle)))


def export_game():
    # These are closed solids. Skip the inward-facing surfaces in the
    # rasterizer, while leaving the glazing and thin trim double sided.
    for name in ('Sidewalls','Rubber • tread','Gunmetal','Machined alloy','Brake disc',
                 'Brembo • gold','Stainless exhaust','Exhaust liner','Badge chrome'):
        materials[name].use_backface_culling = True
    # Batch within each attachment so suspension, steering and spin stay independent.
    groups = {}
    for o in vehicle.all_objects:
        if o.type == 'MESH':
            groups.setdefault(o.parent, []).append(o)
    for parent, parts in sorted(groups.items(),key=lambda g:g[0].name):
        parts.sort(key=lambda o: not o.name.startswith(("Body •", "245/40")))
        select(parts)
        if len(parts) > 1:
            bpy.ops.object.join()
        part = bpy.context.object
        part.name = 'Bodywork' if parent == chassis else parent.name + '.Parts'
        bpy.ops.object.material_slot_remove_unused()
        if parent.name.startswith('Wheel.R'):
            # The wheels on the same side are identical. Share the buffers
            # while leaving each axle's transform and upright independent.
            part.data = objects[parent.name.replace('Wheel.R','Wheel.F')+'.Parts'].data
        else:
            bake(part.data)

    select(list(vehicle.all_objects))
    bpy.ops.export_scene.gltf(filepath=str(root / 'r34.glb'), export_format='GLB',
                              use_selection=True, export_yup=True, export_extras=True,
                              export_vertex_color='ACTIVE', export_image_format='WEBP', export_image_quality=94)


if '--studio' in sys.argv:
    from studio import save_studio
    save_studio(root, vehicle)
else:
    export_game()
