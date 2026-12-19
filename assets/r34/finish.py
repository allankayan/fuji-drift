"""Build the game model from r34-blockout.blend in a background Blender session."""
from math import radians
from os import environ
from pathlib import Path

import sys

import bmesh
import bpy

root = Path(bpy.data.filepath).parent
sys.path.insert(0, str(root))
sys.dont_write_bytecode = True
from coachwork import reshape

vehicle = bpy.data.collections['01   |   BNR34']
objects = bpy.data.objects
chassis = objects['Chassis']
materials = bpy.data.materials
seal = materials['Rubber • seals']
alloy = materials['Machined alloy']
white = materials['Plate • porcelain']
red = materials['Stop • lens']
green = materials['Plate • enamel']


def select(group):
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:
        o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]


def surface(name, image):
    mat = materials.new(name)
    mat.use_nodes = True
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
    data.bevel_resolution = 0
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
    o.data = o.data.copy()
    vehicle.objects.link(o)
    o.data.body = text
    o.data.size = size
    o.data.materials[0] = material
    o.location = pos
    return o


reshape(line)

# Keep the registration and badges sharp at oblique angles.
objects['Registration'].location.x = .015
district = objects['District']
district.data.body = '静岡 330'
district.data.size = .041
district.location.z = .455
font = bpy.data.fonts.load(environ.get('R34_FONT', '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'))
district.data.font = font
label('わ', (-.128, -2.264, .39), .048, green).data.font = font
label('NISSAN', (0, -2.266, .799), .016, seal)
spec = label('V·spec', (.633, -2.25, .66), .046, white)
spec.data.shear = .2
label('II', (.72, -2.25, .66), .048, red).data.shear = .2
emboss = objects['Trunk • emboss']
emboss.data.size = .055
emboss.data.space_character = 1.94
emboss.data.materials[0] = alloy
rotor = seal.copy()
rotor.name = 'Brake disc'
stop = red.copy()
stop.name = 'High stop'
objects['High stop'].data.materials[0] = stop
objects['Exhaust • bore'].location.y = -2.265
objects['Bonnet • NACA duct'].location.z += .004
for o in list(vehicle.all_objects):
    if o.type == 'FONT' and o.data.body in ('GT', 'R'):
        o.scale.x = 1.5
        o.data.shear = .1
    if o.name.startswith('Headlight •'):
        o.location.y += .018
    if o.name.startswith('Rotor.'):
        o.data.materials[0] = rotor
    if o.name.startswith('18in barrel'):
        o.data.materials[0] = seal
    if o.name.startswith('Spoke.'):
        for v in o.data.vertices:
            if abs(v.co.x) > .09:
                v.co.x *= 1.025
    if o.name.startswith(('Projector •', 'Grille • rib', 'Side intake • lip')):
        objects.remove(o, do_unlink=True)

# Inset grilles, lid shut lines, valance trim and exposed registration fasteners.
mesh_wire = materials['Graphite • aero']
for i in range(-23, 24):
    line([(i*.016, 2.252, .252), (i*.016, 2.252, .418)], .002, mesh_wire)
for i in range(-19, 20):
    x = i*.017
    for slope in (-1, 1):
        line([(x-.043*slope, 2.247, .593), (x+.043*slope, 2.247, .7)], .0017, mesh_wire)
for sign in (-1, 1):
    for i in range(9):
        x = sign*(.534+.019*i)
        for slope in (-1, 1):
            line([(x-.032*slope, 2.235, .269), (x+.032*slope, 2.235, .361)], .002, mesh_wire)
    line([(sign*.118, -2.263, .462), (sign*.118, -2.265, .462)], .009, alloy)
    line([(sign*.118, -2.263, .462), (sign*.118, -2.266, .462)], .004)
    line([(sign*.56, .796, .949), (sign*.36, .838, .945),
          (sign*.06, .858, .95)], .007)
    line([(sign*.55, .791, .951), (sign*.19, .824, .96),
          (sign*.018, .834, .96)], .005)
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
ink = materials.new('Contour')
ink.use_backface_culling = True
ink.diffuse_color = (.002, .005, .019, 1)


def contour(o):
    # Inverted hull. One shared ink draw per attachment after batching.
    mesh = o.data.copy()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if o.name.startswith('Greenhouse'):
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if mesh.materials[f.material_index] == glass],
                         context='FACES')
    bm.normal_update()
    width = .002 if o.name.startswith('Spoke') else .0045
    for v in bm.verts:
        v.co += v.normal * width
    bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.clear()
    mesh.materials.append(ink)
    outline = objects.new('Ink', mesh)
    vehicle.objects.link(outline)
    outline.parent = o.parent
    outline.matrix_basis = o.matrix_basis


def project(o, material, uv):
    mesh = o.data
    layer = mesh.uv_layers.active or mesh.uv_layers.new()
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
    if name.startswith(('Body •', 'Greenhouse', 'Tail • bumper', 'Nose • bumper', 'Mirror • housing',
                        'Wing •', 'Spoke.', 'Rocker shoe', 'Exhaust • tip', 'Pull', 'Plate • surround')):
        contour(o)
    if name.startswith(('Body •', 'Greenhouse')):
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=radians(28))
    if name.startswith(('Tail • ruby', 'Tail • light ring', 'Tail • center')):
        outer = abs(o.location.x) > .6
        cx, radius = (310, .10) if outer else (936, .078)
        material = rings if name.startswith('Tail • light ring') else tail
        project(o, material, lambda x, y, z: lens(cx + 280*x/radius, 320 - 286*z/radius))
    elif name.startswith('Headlight • reflector'):
        project(o, head, lambda x, y, z: lens(12 + 1530*(abs(x)/.987-.388), 1063 - 1630*(z-.589)))
    elif name.startswith(('Tail • inset', 'Marker • lens')):
        fog = o.location.y < 0 and o.location.x > 0
        project(o, head, lambda x, y, z: lens(939 + x*4130, (1060 if fog else 817) - 3300*z))
    elif name.startswith('245/40'):
        sign = -1 if name.endswith('L') else 1
        project(o, tire, lambda x, y, z: lens(626 + sign*y*1860, 627 - z*1860))
# Batch within each attachment so suspension, steering and spin stay independent.
groups = {}
for o in vehicle.all_objects:
    if o.type == 'MESH':
        groups.setdefault(o.parent, []).append(o)
for parent, parts in groups.items():
    parts.sort(key=lambda o: not o.name.startswith(("Body •", "245/40")))
    select(parts)
    if len(parts) > 1:
        bpy.ops.object.join()
    part = bpy.context.object
    part.name = 'Bodywork' if parent == chassis else parent.name + '.Parts'
    bpy.ops.object.material_slot_remove_unused()

select(list(vehicle.all_objects))
bpy.ops.export_scene.gltf(filepath=str(root / 'r34.glb'), export_format='GLB',
                          use_selection=True, export_yup=True, export_extras=True,
                          export_image_format='WEBP', export_image_quality=94)
