"""Bake local contact shading per rigid attachment, independent of the racetrack."""
from math import cos, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def bake(mesh):
    # Keep glass transmissive. Don't let a stationary caliper or arch
    # leave a rotating shadow on the rim.
    opaque = [m.name != 'Smoked glass' for m in mesh.materials]
    faces = [f.vertices[:] for f in mesh.loop_triangles if opaque[f.material_index]]
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], faces, all_triangles=True)
    # Cosine-weighted hemisphere, golden angle azimuth.
    rays = []
    for i in range(32):
        r = sqrt((i+.5)/32)
        rays.append(Vector((r*cos(i*2.399963), r*sin(i*2.399963),sqrt(1-r*r))))
    occlusion = mesh.color_attributes.new(name='Contact', type='BYTE_COLOR', domain='POINT')
    values = []
    for vertex in mesh.vertices:
        normal = vertex.normal
        point = vertex.co+.002*normal
        orient = normal.to_track_quat('Z','Y')
        blocked = 0
        for direction in rays:
            distance = tree.ray_cast(point, orient @ direction, .22)[3]
            if distance is not None:
                blocked += 1-distance/.22
        light = .23+.77*(1-blocked/len(rays))**2
        values.extend((light,light,light,1))
    occlusion.data.foreach_set('color', values)
