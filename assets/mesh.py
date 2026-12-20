"""Shared Blender geometry and contact bake. Local coordinates are X, height, Z."""
from math import sin, cos, sqrt, tau

import bmesh
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree


def linear(hex_value):
    def decode(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(decode(((hex_value >> shift) & 255) / 255) for shift in (16, 8, 0))


class Shell:
    """The vertex colours include material tint and a short range visibility bake."""
    def __init__(self):
        self.vertices, self.faces, self.tint, self.smooth = [], [], [], []

    def point(self, v, tint):
        self.tint.append(linear(tint))
        self.vertices.append((v[0], -v[2], v[1]))
        return len(self.vertices)-1

    def face(self, indices, smooth=False):
        self.faces.append(indices)
        self.smooth.append(smooth)

    def skins(self, contours, wrap=False, close=False, reverse=False, smooth=True):
        a = contours[0]
        if close:
            self.face(a[::-1])
        for b in contours[1:]:
            for i in range(len(b) if wrap else len(b)-1):
                j = (i+1) % len(b)
                face = (a[i], a[j], b[j], b[i])
                self.face(face[::-1] if reverse else face, smooth)
            a = b
        if close:
            self.face(a)

    def rail(self, points, r, tint, steps=9, caps=True):
        rings, n = [], None
        p = list(map(V, points))
        for i, v in enumerate(p):
            t = (p[min(i+1, len(p)-1)]-p[max(0, i-1)]).normalized()
            if n is None:
                n = V((1, 0, 0)) if abs(t.x) < .85 else V((0, 0, 1))
            n = (n-t*n.dot(t)).normalized()
            b = t.cross(n)
            radius = r[i] if isinstance(r, list) else r
            rings.append([self.point(v+radius*(n*cos(j*tau/steps)+b*sin(j*tau/steps)), tint)
                          for j in range(steps)])
        self.skins(rings, True, caps)

    def hoop(self, centre, x, y, radius, tint, segments=32, steps=8):
        x, y = V(x), V(y)
        pts = [V(centre)+x*cos(i*tau/segments)+y*sin(i*tau/segments) for i in range(segments+1)]
        self.rail(pts, radius, tint, steps, False)

    def box(self, pos, size, tint, radius=.015, tilt=0):
        mesh = bmesh.new()
        bmesh.ops.create_cube(mesh, size=1.)
        for v in mesh.verts:
            for i in range(3):
                v.co[i] *= size[i]
        if radius:
            bmesh.ops.bevel(mesh, geom=list(mesh.edges), offset=min(radius, .49*min(size)),
                            segments=3 if radius >= .05 else 2, affect='EDGES', profile=.5)
        mesh.verts.index_update()
        offset = len(self.vertices)
        for v in mesh.verts:
            x, y, z = v.co
            self.point(V(pos)+V((x, cos(tilt)*y-sin(tilt)*z, sin(tilt)*y+cos(tilt)*z)), tint)
        for f in mesh.faces:
            self.face([v.index+offset for v in f.verts])
        mesh.free()

    def mesh(self, name):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        data.validate()
        data.polygons.foreach_set('use_smooth', self.smooth)
        data.update()
        uv = data.uv_layers.new(name='Surface')
        coords = []
        # Use metre-scale triplanar projections. End grain and top panels
        # use the dominant face axis to keep a constant scale at the bow.
        for f in data.polygons:
            a = max(range(3), key=lambda i: abs(f.normal[i]))
            for i in f.vertices:
                x, back, y = data.vertices[i].co
                u, v = ((-back, y), (x, y), (-back, x))[a]
                coords.extend((u*.49, v*.49))
        uv.data.foreach_set('uv', coords)
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        return data


def finish(group, layers, reach=.86, bias=.004, samples=36, transparent=("Screen",)):
    vertices, triangles = [], []
    meshes = {k: shape.mesh(group+'.'+k) for k, shape in layers.items()}
    for key, mesh in meshes.items():
        if key in transparent:
            continue
        base = len(vertices)
        triangles.extend(tuple(i+base for i in tri.vertices) for tri in mesh.loop_triangles)
        vertices.extend(v.co for v in mesh.vertices)
    tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    rays = []
    for i in range(samples):
        r = sqrt((i+.5)/samples)
        rays.append(V((r*cos(i*2.399963), r*sin(i*2.399963), sqrt(1-r*r))))
    for key, mesh in meshes.items():
        colors = mesh.color_attributes.new(name='Contact', type='BYTE_COLOR', domain='POINT')
        values = []
        for v, tint in zip(mesh.vertices, layers[key].tint):
            n = v.normal
            p = v.co+bias*n
            orient = n.to_track_quat('Z', 'Y')
            blocked = 0
            for d in rays:
                hit = tree.ray_cast(p, orient @ d, reach)[3]
                if hit is not None:
                    blocked += 1-hit/reach
            light = .23+.77*(1-blocked/len(rays))**2.25
            values.extend([c*light for c in tint]+[1.])
        colors.data.foreach_set('color', values)
        print(mesh.name, len(mesh.loop_triangles), 'triangles')
