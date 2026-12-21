"""Pack the editable, unbatched car with Cycles materials for studio lighting."""
from math import cos, sin, tau
import bpy
from mathutils import Vector
from coachwork import chassis, objects, materials, skin_tree


def node(tree, kind, x, y):
    part = tree.nodes.new('ShaderNode'+kind)
    part.location = (x,y)
    return part


def texture(tree, image, x, y):
    tex = node(tree,'TexImage',x,y)
    tex.image = image
    return tex


def scale(tree, channel, gain, bias, x, y):
    part = node(tree,'Math',x,y)
    part.operation = 'MULTIPLY_ADD'
    tree.links.new(channel,part.inputs[0])
    part.inputs[1].default_value = gain
    part.inputs[2].default_value = bias
    return part.outputs[0]


def normal_map(tree, color, strength, coat=False, uv='UVMap'):
    normal = node(tree,'NormalMap',-315,-420 if coat else -120)
    normal.uv_map = uv
    normal.inputs['Strength'].default_value = strength
    tree.links.new(color,normal.inputs['Color'])
    inputs = tree.nodes.get('Principled BSDF').inputs
    tree.links.new(normal.outputs[0],inputs['Coat Normal' if coat else 'Normal'])


def paint(tree, images):
    inputs = tree.nodes.get('Principled BSDF').inputs
    flakes = texture(tree,images['metallic'],-1150,400)
    split = node(tree,'SeparateColor',-790,400)
    tree.links.new(flakes.outputs['Color'],split.inputs[0])
    tree.links.new(split.outputs['Blue'],inputs['Metallic'])
    tree.links.new(scale(tree,split.outputs['Green'],.81,0,-330,245),inputs['Roughness'])
    sparkle = node(tree,'MixRGB',-320,600)
    sparkle.inputs[1].default_value = (.001,.052,.455,1)
    sparkle.inputs[2].default_value = (.004,.142,.91,1)
    tree.links.new(split.outputs['Red'],sparkle.inputs[0])
    tree.links.new(sparkle.outputs[0],inputs['Base Color'])
    coat = texture(tree,images['lacquer'],-1150,-90)
    normal_map(tree,coat.outputs['Color'],.009,coat=True)
    tree.links.new(scale(tree,coat.outputs['Alpha'],.084,.052,-700,-140),inputs['Coat Roughness'])


def relief(tree, image, strength, bias, gain):
    inputs = tree.nodes.get('Principled BSDF').inputs
    data = texture(tree,image,-1150,90)
    normal_map(tree,data.outputs['Color'],strength)
    shade = node(tree,'MixRGB',-320,360)
    shade.blend_type = 'MULTIPLY'
    shade.inputs[0].default_value = 1.
    shade.inputs[1].default_value = inputs['Base Color'].default_value
    tree.links.new(scale(tree,data.outputs['Alpha'],gain,bias,-680,360),shade.inputs[2])
    tree.links.new(shade.outputs[0],inputs['Base Color'])


def lens(tree, image):
    # The colour atlas spans both sizes of lamp. Each moulding has a
    # second UV set centred on its own optical axis for the reflector.
    inputs = tree.nodes.get('Principled BSDF').inputs
    atlas = next((n for n in tree.nodes if n.type=='TEX_IMAGE'),None)
    coords = node(tree,'UVMap',-1390,-80)
    coords.uv_map = 'Prism'
    facets = texture(tree,image,-1150,-80)
    tree.links.new(coords.outputs[0],facets.inputs[0])
    # Blender uses upwards V. The face of the clear coat stays smooth.
    normal = node(tree,'VectorMath',-715,-140)
    normal.operation = 'MULTIPLY_ADD'
    normal.inputs[1].default_value = (1,-1,0)
    normal.inputs[2].default_value = (0,1,1)
    tree.links.new(facets.outputs[0],normal.inputs[0])
    normal_map(tree,normal.outputs[0],.83,uv='Prism')
    split = node(tree,'SeparateColor',-715,100)
    tree.links.new(facets.outputs[0],split.inputs[0])
    backing = node(tree,'MixRGB',-310,370)
    backing.blend_type = 'MULTIPLY'
    backing.inputs[0].default_value = .7
    if atlas:
        atlas.location = (-880,470)
        tree.links.new(atlas.outputs[0],backing.inputs[1])
    else:
        backing.inputs[1].default_value = inputs['Base Color'].default_value
    tree.links.new(split.outputs['Blue'],backing.inputs[2])
    tree.links.new(backing.outputs[0],inputs['Base Color'])
    inputs['Metallic'].default_value = .32
    inputs['Roughness'].default_value = .255


def brake_finish():
    # Fine concentric wear follows the rotor axis through wheel rotation.
    tree = materials['Brake disc'].node_tree
    inputs = tree.nodes.get('Principled BSDF').inputs
    coords = node(tree,'TexCoord',-1110,150)
    wear = node(tree,'TexWave',-800,150)
    wear.wave_type = 'RINGS'
    wear.rings_direction = 'X'
    tree.links.new(coords.outputs['Object'],wear.inputs['Vector'])
    wear.inputs['Scale'].default_value = 386.
    wear.inputs['Distortion'].default_value = .24
    tree.links.new(scale(tree,wear.outputs['Fac'],.126,.31,-420,340),inputs['Roughness'])
    bump = node(tree,'Bump',-415,20)
    bump.inputs['Strength'].default_value = .29
    bump.inputs['Distance'].default_value = .000055
    tree.links.new(wear.outputs['Fac'],bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'],inputs['Normal'])


def heated_glass():
    # The game filters subpixel heater wires in the glass shader.
    # For Cycles, fit thin copper lines to the inside of the actual pane.
    copper = materials.new('Heater • copper')
    inputs = copper.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (.24,.063,.014,1.)
    inputs['Metallic'].default_value = .64
    track = bpy.data.curves.new('Printed conductors','CURVE')
    track.dimensions = '3D'
    track.bevel_depth = .00039
    track.bevel_resolution = 0
    track.materials.append(copper)
    pane = objects['Greenhouse • pillars, glazing & crown']
    glass = skin_tree(pane)
    for row in range(31,39):
        z = (row+.5)/31
        line = track.splines.new('POLY')
        line.points.add(80)
        for i,point in enumerate(line.points):
            x = (1-i/40)*(.699-.46*(z-.99))
            p,n,_,_ = glass.ray_cast((x,-2,z),(0,1,0))
            point.co = (*(p-n*.00052),1)
    heater = objects.new('Rear window heater',track)
    pane.users_collection[0].objects.link(heater)
    heater.parent = chassis


def aim(part, position, target):
    part.location = position
    part.rotation_euler = (Vector(target)-Vector(position)).to_track_quat('-Z','Y').to_euler()


def lighting(scene):
    # A continuous sweep avoids a hard horizon through the windows and
    # leaves room for the original front, left and rear elevation cameras.
    floor = objects['Cyclorama']
    collection = floor.users_collection[0]
    rings = [(10,.003)]
    for i in range(1,21):
        a = tau*i/80
        rings.append((10+5*sin(a),.003+5*(1-cos(a))))
    rings.append((15,13))
    mesh = bpy.data.meshes.new('Continuous cove')
    n = 96
    vertices = [(r*cos(tau*i/n),r*sin(tau*i/n),z) for r,z in rings for i in range(n)]
    faces = [tuple(range(n))]
    for k in range(len(rings)-1):
        for i in range(n):
            j = (i+1)%n
            faces.append((k*n+i,(k+1)*n+i,(k+1)*n+j,k*n+j))
    mesh.from_pydata(vertices,[],faces)
    mesh.shade_smooth()
    mesh.materials.append(floor.active_material)
    floor.data = mesh
    floor.modifiers.clear()
    floor.location = (0,0,0)
    floor.scale = (1,1,1)
    inputs = floor.active_material.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (.043,.051,.069,1.)
    inputs['Roughness'].default_value = .355
    sky = scene.world.node_tree.nodes.get('Background').inputs
    sky[0].default_value = (.82,.9,1,1)
    sky[1].default_value = .18

    def light(name,position,target,power,width,height,color=(1,1,1)):
        lamp = objects.get(name)
        if not lamp:
            lamp = objects.new(name,bpy.data.lights.new(name,'AREA'))
            collection.objects.link(lamp)
        lamp.data.shape = 'RECTANGLE'
        lamp.data.size = width
        lamp.data.size_y = height
        lamp.data.energy = power
        lamp.data.color = color
        lamp.hide_set(True)
        aim(lamp,position,target)

    light('Silk • key',(-1.6,.1,5.6),(0,0,0),405,6.45,1.69)
    light('Strip • side',(-4.3,.32,2.97),(0,0,1.16),153,7.8,.28)
    light('Strip • sky',(4.4,-.54,3.61),(0,0,1.),294,6,.54,(.85,.927,1))
    light('Rim • edge',(2.95,4.67,1.96),(0,.7,1.09),285,4.5,.9)
    light('Rear • softbox',(-1.36,-4.5,3.22),(0,-1.,.51),175,4.8,.46,(1,.94,.87))
    light('Rear • fill',(1.66,-3.9,1.82),(0,-1.1,.63),24,2.5,.46)
    light('Wheels • fill',(-3.48,-.17,1.08),(0,.1,.4),30,5.5,.68,(1,.94,.84))
    light('Wall • horizon',(5.6,7.9,2.6),(8.5,10.36,.41),2450,6,2.5,(.77,.899,1.))
    light('Accent • column',(-4.8,5.18,1.9),(0,-.4,.72),68,1.63,3.2,(.79,.889,1))
    aim(scene.camera,(-5.65,-7.35,1.685),(0,-.43,.681))
    scene.camera.data.lens = 64.
    for name,p in [('Rear',(0,-8,1.27)),('Left',(-9,0,1.68)),('Front',(0,8,1.22))]:
        aim(objects[name],p,(0,0,.668))
    aim(objects['Front three-quarter'],(-5.36,7.19,1.647),(0,.22,.635))
    objects['Front three-quarter'].data.lens = 63.


def organize(vehicle):
    # Keep the attachment hierarchy, but put related pieces beside each
    # other in the Outliner before saving the unbatched scene.
    groups = bpy.data.collections
    cabin = groups.new('Interior')
    vehicle.children.link(cabin)
    wheels = {}
    for corner in ('FL','FR','RL','RR'):
        wheels[corner] = groups.new('Wheel and brake • '+corner)
        groups['Running gear'].children.link(wheels[corner])
    for part in list(vehicle.all_objects):
        if part.type=='EMPTY':
            continue
        x,y,z = part.matrix_local @ ((Vector(part.bound_box[0])+Vector(part.bound_box[6]))*.5)
        if part.parent.name.startswith(('Wheel.','Upright.')):
            group = wheels[part.parent.name[-2:]]
        elif part.name.startswith(('Sport seat','Headrest','Backrest','Rear seat','Rear headrest',
                                    'Door card','Parcel shelf','Dashboard','Gauge hood','Centre display',
                                    'Display glass','Interior mirror','Mirror insert','Horn pad')):
            group = cabin
        elif y>1.92:
            group = groups['Front fascia']
        elif y<-1.73:
            group = groups['Rear panel & wing']
        elif part.name.startswith(('Mirror','Blade','Wiper','Pivot cap','Washer','Side repeater',
                                   'Handle','Door cylinder','Lock','Fender')) or z>.93:
            group = groups['Glass & trim']
        else:
            group = groups['Bodywork']
        if part.name.startswith('Coachwork'):
            if y>2.2:
                part.name = 'Grille wire'
            elif z>.93:
                part.name = 'Window trim'
            elif y<-1.73:
                part.name = 'Rear panel seam'
            else:
                part.name = 'Panel trim'
        if group not in part.users_collection:
            for old in part.users_collection:
                old.objects.unlink(part)
            group.objects.link(part)

    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view = area.spaces.active
            view.shading.type = 'MATERIAL'
            view.shading.studio_light = 'studio.exr'
            view.shading.studiolight_background_alpha = 0.
            view.overlay.show_overlays = False


def save_studio(root, vehicle):
    images = {}
    for name in ('lacquer','metallic','prisms','tread','twill'):
        image = bpy.data.images.load(str(root / (name+'.webp')),check_existing=True)
        image.colorspace_settings.name = 'Non-Color'
        image.alpha_mode = 'CHANNEL_PACKED'
        images[name] = image
    for part in vehicle.all_objects:
        side = part.name.startswith('Side repeater') and part.data.materials[0].name=='Indicator'
        if not side and not part.name.startswith(('Tail • ruby','Tail • light ring','Tail • center')):
            continue
        mesh = part.data
        uv = mesh.uv_layers.new(name='Prism')
        radius = .10 if abs(part.location.x)>.6 else .078
        for loop in mesh.loops:
            x,y,z = mesh.vertices[loop.vertex_index].co
            if side:
                x,z,radius = y-.89,z-.709,.136
            uv.data[loop.index].uv = (.5+.48958*x/radius,.5+.48958*z/radius)
        mesh.uv_layers['UVMap'].active_render = True
        mesh.uv_layers.active_index = 0

    paint(materials['TV2 • Bayside blue'].node_tree,images)
    relief(materials['Carbon twill'].node_tree,images['twill'],.29,.21,1.28)
    relief(materials['Rubber • tread'].node_tree,images['tread'],.85,.12,1.13)
    for name in ('Ruby optics','Brake optics','Indicator'):
        lens(materials[name].node_tree,images['prisms'])
    for name in ('Gunmetal','Machined alloy','Stainless exhaust'):
        tree = materials[name].node_tree
        normal_map(tree,texture(tree,images['lacquer'],-765,-120).outputs[0],.013)
    tire = materials['Sidewalls'].node_tree
    rubber = next(n for n in tire.nodes if n.type=='TEX_IMAGE')
    rubber.location = (-795,310)
    shade = node(tire,'MixRGB',-350,370)
    shade.blend_type = 'MULTIPLY'
    shade.inputs[0].default_value = 1.
    shade.inputs[2].default_value = (.52,.52,.52,1)
    tire.links.new(rubber.outputs[0],shade.inputs[1])
    tire.links.new(shade.outputs[0],tire.nodes.get('Principled BSDF').inputs['Base Color'])
    bump = node(tire,'Bump',-350,-110)
    bump.inputs['Strength'].default_value = .38
    bump.inputs['Distance'].default_value = .002
    tire.links.new(rubber.outputs[0],bump.inputs['Height'])
    tire.links.new(bump.outputs[0],tire.nodes.get('Principled BSDF').inputs['Normal'])
    brake_finish()
    heated_glass()
    glass = materials['Smoked glass'].node_tree.nodes.get('Principled BSDF').inputs
    glass['Base Color'].default_value = (.005,.011,.021,1)
    glass['Alpha'].default_value = .63
    glass['Specular IOR Level'].default_value = .31
    metal = materials['Gunmetal'].node_tree.nodes.get('Principled BSDF').inputs
    metal['Base Color'].default_value = (.23,.237,.25,1)
    metal['Metallic'].default_value = .86
    metal['Roughness'].default_value = .206

    # Keep the asset independent of the file system, including the two
    # colour atlases. Text and registration numbers are already geometry.
    for image in bpy.data.images:
        if image.source=='FILE' and image.users and not image.packed_file:
            image.filepath = bpy.path.relpath(image.filepath)
            image.pack()
    for material in materials:
        if not material.node_tree or not material.users:
            continue
        bsdf = material.node_tree.nodes.get('Principled BSDF')
        if bsdf:
            material.diffuse_color = (*bsdf.inputs['Base Color'].default_value[:3],bsdf.inputs['Alpha'].default_value)
            material.roughness = bsdf.inputs['Roughness'].default_value
            material.metallic = bsdf.inputs['Metallic'].default_value

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 2560
    scene.render.resolution_y = 1440
    scene.render.resolution_percentage = 100
    scene.camera = bpy.data.objects['Rear three-quarter']
    lighting(scene)
    cameras = scene.camera.users_collection[0]
    for name,position,focus,focal in [
        ('Detail • rear lamps',(1.37,-3.32,1.01),(.43,-2.215,.755),49),
        ('Detail • rear quarter',(1.99,-2.86,.895),(.65,-1.936,.622),48),
        ('Detail • wheel',(1.98,-1.89,.61),(.8,-1.33,.34),34),
        ('Detail • door',(-2.31,-.85,.913),(-.78,-.29,.72),31),
    ]:
        data = bpy.data.cameras.new(name)
        data.lens = focal
        camera = bpy.data.objects.new(name,data)
        cameras.objects.link(camera)
        aim(camera,position,focus)
        camera.hide_set(True)
    organize(vehicle)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = bpy.data.objects['Chassis']
    bpy.ops.wm.save_as_mainfile(filepath=str(root / 'r34-studio.blend'),compress=True,copy=True)
