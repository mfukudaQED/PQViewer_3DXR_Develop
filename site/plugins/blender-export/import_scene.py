# SPDX-License-Identifier: MPL-2.0
"""Import a PQViewer Blender Export scene without evaluating its contents."""

import argparse
import base64
import json
import math
import sys
from array import array
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector


def number(value, label, lo=-1e9, hi=1e9):
    """Accept only finite scalars in the requested interval."""
    if type(value) not in (int, float) or not lo <= value <= hi:
        raise ValueError(f"Invalid {label}: {value!r}")
    return float(value)


def vector(value, label, lo=-1e9, hi=1e9):
    """Read an XYZ or RGB triplet."""
    if not isinstance(value, list) or len(value) != 3:
        raise ValueError(f"Invalid {label}: expected three values")
    return tuple(number(x, label, lo, hi) for x in value)


def finish(rec):
    """Return the color, opacity, and Principled BSDF weights."""
    return (
        vector(rec["color"], "sRGB color", 0, 1),
        number(rec["opacity"], "opacity", 0, 1),
        number(rec.get("roughness", 0.35), "roughness", 0, 1),
        number(rec.get("metallic", 0), "metallic", 0, 1),
    )


def mesh_indices(items, vertices, size, label):
    """Validate indexed meshes without rebuilding a coordination shell."""
    if not isinstance(items, list):
        raise ValueError(f"Invalid {label} list")
    for indices in items:
        if (not isinstance(indices, list) or len(indices) != size
                or any(type(i) is not int or not 0 <= i < len(vertices) for i in indices)
                or len(set(indices)) != size):
            raise ValueError(f"Invalid {label}: {indices!r}")


def components(values, size, label, minimum=-1e9, maximum=1e9):
    """Validate a fixed-length numeric vector."""
    if not isinstance(values, list) or len(values) != size:
        raise ValueError(f"Invalid {label}: expected {size} values")
    return tuple(number(x, label, minimum, maximum) for x in values)


def validate_overlays(data):
    """Validate optional vector display segments and modeled Objects."""
    if "vectorField" in data:
        field = data["vectorField"]
        if not isinstance(field["name"], str) or not isinstance(field["segments"], list):
            raise ValueError("Invalid vector field")
        for segment in field["segments"]:
            vector(segment["start"], "segment start")
            vector(segment["end"], "segment end")
            finish(segment)
            if "radii" in segment:
                radii = components(segment["radii"], 2, "segment radii", 0)
                if max(radii) <= 0:
                    raise ValueError("Vector shaft/head needs a positive radius")
            else:
                number(segment["widthPx"], "line width", .01, 1000)
    ids = set()
    for obj in data.get("objects", []):
        if not all(isinstance(obj[k], str) and obj[k] for k in ("id", "name")) or obj["id"] in ids:
            raise ValueError("Objects require unique string IDs and names")
        ids.add(obj["id"])
        transform = obj["transform"]
        vector(transform["position"], "object position")
        vector(transform["scale"], "object scale", 1e-9)
        q = components(transform["rotation"], 4, "object quaternion", -1.00001, 1.00001)
        if abs(sum(x*x for x in q) - 1) > 1e-4:
            raise ValueError("Object rotation must be a unit quaternion")
        finish(obj)
        kind = obj["type"]
        if kind in ("sphere", "ellipsoid"):
            vector(obj["radii"], "object radii", 1e-9)
        elif kind in ("cylinder", "arrow", "box"):
            components(obj["dimensions"], {"cylinder": 2, "arrow": 4, "box": 3}[kind],
                       "object dimensions", 1e-9)
        elif kind in ("plane", "polyhedron", "orbital"):
            vertices = obj["vertices"]
            for v in vertices:
                vector(v, "object vertex")
            for part in obj["parts"]:
                mesh_indices(part["triangles"], vertices, 3, "object triangle")
                finish(part)
            if "edges" in obj:
                edges = obj["edges"]
                mesh_indices(edges["indices"], vertices, 2, "object edge")
                finish(edges)
                number(edges["widthPx"], "object outline width", .01, 1000)
            if "normals" in obj:
                if len(obj["normals"]) != len(vertices):
                    raise ValueError("Object normals do not match vertices")
                for n in obj["normals"]:
                    vector(n, "object normal", -1, 1)
        else:
            raise ValueError(f"Unsupported object type: {kind!r}")


ISO_RAMPS = {
    "blueWhiteRed": [(0., (.05, .20, .85)), (.5, (1., 1., 1.)), (1., (.85, .05, .05))],
    "viridis": [(0., (.267, .005, .329)), (.65, (.128, .567, .551)), (1., (.993, .906, .144))],
    "RainbowRGB": [(0., (0., 0., 1.)), (.25, (0., 1., 1.)), (.5, (0., .776, 0.)),
                   (.75, (1., 1., 0.)), (1., (1., 0., 0.))],
}
TURBO_COEFFICIENTS = (
    (.1357, 4.615, -42.66, 132.13, -152.94, 59.286),
    (.0914, 2.194, 4.843, -14.185, 4.277, 2.830),
    (.1067, 12.642, -60.58, 110.36, -89.90, 27.348),
)


def decode_iso_buffer(encoded, length, label, limit=None):
    """Decode exactly the declared number of little-endian Float32 samples."""
    if not isinstance(encoded, str) or len(encoded) != 4 * ((4 * length + 2) // 3):
        raise ValueError(f"Incorrect length for {label}")
    try:
        data = base64.b64decode(encoded, validate=True)
    except ValueError as exc:
        raise ValueError(f"Invalid base64 for {label}") from exc
    if len(data) != 4 * length:
        raise ValueError(f"Incorrect byte count for {label}")
    out = array("f")
    out.frombytes(data)
    if sys.byteorder != "little":
        out.byteswap()
    if any(not math.isfinite(x) or (limit is not None and abs(x) > limit) for x in out):
        raise ValueError(f"Non-finite or out-of-range {label}")
    return out


def validate_isosurfaces(data):
    """Validate version-four meshes and keep decoded buffers for import."""
    recs = data.get("isosurfaces")
    if not isinstance(recs, list) or not recs:
        raise ValueError("Missing isosurfaces")
    for rec in recs:
        count = rec["vertexCount"]
        if type(count) is not int or count <= 0 or count % 3:
            raise ValueError("Isosurface vertices must be grouped into triangles")
        if type(rec["sign"]) is not int or rec["sign"] not in (-1, 1):
            raise ValueError("Invalid isosurface sign")
        finish(rec)
        shifts = rec["shifts"]
        if not isinstance(shifts, list) or not shifts:
            raise ValueError("Missing isosurface shifts")
        for shift in shifts:
            vector(shift, "isosurface shift")
        for label, size, limit in (("positions", count * 3, 1e9), ("normals", count * 3, 1.00001)):
            key = label + "F32"
            rec[label] = decode_iso_buffer(rec.pop(key), size, label, limit)
        if "colormap" in rec:
            if rec["colormap"] not in (*ISO_RAMPS, "turbo"):
                raise ValueError("Unknown isosurface colormap")
            lo, hi = components(rec["scalarRange"], 2, "isosurface scalar range", -3.5e38, 3.5e38)
            if hi < lo:
                raise ValueError("Reversed isosurface scalar range")
            rec["scalars"] = decode_iso_buffer(rec.pop("scalarsF32"), count, "isosurface scalars")


def read_scene(path):
    """Read and validate scene data before modifying Blender state."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("format") != "pqviewer-blender-scene" or data.get("version") not in (1, 2, 3, 4):
        raise ValueError("Expected PQViewer Blender Export scene version 1, 2, 3 or 4")
    if data.get("lengthUnit") != "angstrom" or data.get("colorSpace") != "srgb":
        raise ValueError("Unsupported scene units or color space")
    ids = set()
    for rec in data["atoms"]:
        atom_id = rec["id"]
        if not isinstance(atom_id, str) or atom_id in ids:
            raise ValueError("Atom IDs must be unique strings")
        ids.add(atom_id)
        vector(rec["position"], "atom position")
        number(rec["radius"], "atom radius", 1e-9)
        finish(rec)
    for rec in data["bonds"]:
        if len(rec["atoms"]) != 2 or any(x not in ids for x in rec["atoms"]):
            raise ValueError("Missing bond endpoint ID")
        vector(rec["start"], "bond start")
        vector(rec["end"], "bond end")
        number(rec["radius"], "bond radius", 1e-9)
        finish(rec)
    camera = data["camera"]
    if data["version"] >= 2:
        number(camera["viewportHeightPx"], "viewport height", 1)
        for mesh in data.get("polyhedra", []):
            vertices = mesh["vertices"]
            if not all(isinstance(mesh[k], str) and mesh[k] for k in ("element", "centerId")):
                raise ValueError("Missing polyhedron center")
            vector(mesh["center"], "polyhedron center")
            for vertex in vertices:
                vector(vertex, "polyhedron vertex")
            mesh_indices(mesh["triangles"], vertices, 3, "triangle")
            mesh_indices(mesh["edges"], vertices, 2, "edge")
            if mesh["triangles"]:
                finish(mesh["face"])
            if mesh["edges"]:
                finish(mesh["edge"])
                number(mesh["edge"]["widthPx"], "outline width", .01, 1000)
    eye, target, up = (Vector(vector(camera[k], k)) for k in ("eye", "target", "up"))
    if (eye - target).cross(up).length < 1e-8:
        raise ValueError("Degenerate camera basis")
    number(camera["aspect"], "aspect", 0.01, 100)
    near = number(camera["near"], "near clip", 1e-6)
    number(camera["far"], "far clip", near + 1e-6)
    if camera["projection"] == "orthographic":
        number(camera["orthoHeight"], "orthographic height", 1e-6)
    elif camera["projection"] == "perspective":
        number(camera["verticalFovDeg"], "vertical FOV", 0.01, 179.9)
    else:
        raise ValueError("Unsupported projection")
    if data["version"] >= 3:
        validate_overlays(data)
    if data["version"] == 4:
        validate_isosurfaces(data)
    return data


def srgb_to_linear(channel):
    """Convert an sRGB channel to a linear shader input."""
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def make_material(style):
    """Create a shared material for one finish."""
    color, opacity, roughness, metallic = style
    mat = bpy.data.materials.new("PQViewer finish")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    rgba = (*map(srgb_to_linear, color), 1)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    mat.diffuse_color = (*rgba[:3], opacity)
    if opacity < 1:
        transparent = nodes.new("ShaderNodeBsdfTransparent")
        mix = nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = opacity
        links.new(transparent.outputs[0], mix.inputs[1])
        links.new(bsdf.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], nodes.get("Material Output").inputs["Surface"])
    return mat


def iso_ramp(name):
    """Sample the viewer's sRGB colormap as a linear-light Blender color ramp."""
    if name == "turbo":
        for i in range(32):
            t = i / 31
            rgb = tuple(max(0., min(1., sum(c * t**j for j, c in enumerate(row))))
                        for row in TURBO_COEFFICIENTS)
            yield t, (*map(srgb_to_linear, rgb), 1.)
        return
    stops = ISO_RAMPS[name]
    # Refine the linear sRGB segments before converting to linear light.
    for (left, a), (right, b) in zip(stops, stops[1:]):
        for i in range(7):
            t = i / 7
            rgb = tuple(x + (y-x) * t for x, y in zip(a, b))
            yield left + (right-left) * t, (*map(srgb_to_linear, rgb), 1.)
    yield stops[-1][0], (*map(srgb_to_linear, stops[-1][1]), 1.)


def import_isosurfaces(data, scene):
    """Import the drawn triangle soup with interpolated scalars and linked periodic copies."""
    if not data.get("isosurfaces"):
        return
    collection = bpy.data.collections.new("PQViewer Isosurfaces")
    scene.collection.children.link(collection)
    for rec in data["isosurfaces"]:
        count = rec["vertexCount"]
        name = "Isosurface " + ("+" if rec["sign"] > 0 else "-")
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(count)
        mesh.vertices.foreach_set("co", rec["positions"])
        mesh.loops.add(count)
        mesh.loops.foreach_set("vertex_index", array("i", range(count)))
        mesh.polygons.add(count // 3)
        mesh.polygons.foreach_set("loop_start", array("i", range(0, count, 3)))
        mesh.polygons.foreach_set("use_smooth", array("b", [1]) * (count // 3))
        mesh.update(calc_edges=True)

        normals = iter(rec["normals"])
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
        mesh.normals_split_custom_set_from_vertices(list(zip(normals, normals, normals)))
        material = make_material(finish(rec))
        material.name = name
        mesh.materials.append(material)
        if "scalars" in rec:
            lo, hi = rec["scalarRange"]
            denom = max(1e-20, hi-lo)
            attr = mesh.attributes.new("pqviewer_iso_scalar", "FLOAT", "POINT")
            attr.data.foreach_set("value", rec["scalars"])
            nodes, links = material.node_tree.nodes, material.node_tree.links
            attribute = nodes.new("ShaderNodeAttribute")
            attribute.attribute_name = attr.name
            subtract = nodes.new("ShaderNodeMath")
            subtract.operation = "SUBTRACT"
            subtract.inputs[1].default_value = lo
            divide = nodes.new("ShaderNodeMath")
            divide.operation = "DIVIDE"
            divide.inputs[1].default_value = denom
            ramp = nodes.new("ShaderNodeValToRGB")
            samples = list(iso_ramp(rec["colormap"]))
            elements = ramp.color_ramp.elements
            elements[0].color, elements[1].color = samples[0][1], samples[-1][1]
            for position, color in samples[1:-1]:
                elements.new(position).color = color
            links.new(attribute.outputs["Fac"], subtract.inputs[0])
            links.new(subtract.outputs[0], divide.inputs[0])
            links.new(divide.outputs[0], ramp.inputs[0])
            links.new(ramp.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
        for index, shift in enumerate(rec["shifts"]):
            obj = bpy.data.objects.new(name if index == 0 else f"{name} [{index}]", mesh)
            collection.objects.link(obj)
            obj.location = shift
            obj["pqviewer_isosurface_sign"] = rec["sign"]


def primitive(kind):
    """Create a unit sphere or a radius-one, length-one cylinder."""
    mesh = bpy.data.meshes.new("PQViewer " + kind)
    bm = bmesh.new()
    if kind == "atom":
        bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=1)
    else:
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32,
                              radius1=1, radius2=1, depth=1)
    bm.normal_update()
    for face in bm.faces:
        face.smooth = kind == "atom" or abs(face.normal.z) < 0.5
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def studio(scene, target, scale, camera_rotation):
    """Add a three-point light setup oriented relative to the imported camera."""
    world = bpy.data.worlds.new("PQViewer studio")
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs["Strength"].default_value = 0.28
    scene.world = world
    lights = bpy.data.collections.new("Studio Lighting")
    scene.collection.children.link(lights)
    for name, offset, power, size in (
        ("Key", (-1.5, 1.6, 2.2), 185, 1.8),
        ("Fill", (1.6, 0.45, 1.25), 70, 1.6),
        ("Rim", (0.3, 1.3, -1.7), 145, 1.2),
    ):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy = power * scale * scale
        lamp.shape = "DISK"
        lamp.size = size * scale
        obj = bpy.data.objects.new(name, lamp)
        lights.objects.link(obj)
        obj.location = target + camera_rotation @ (Vector(offset) * scale)
        obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


def build_polyhedra(data, scene):
    """Create editable face meshes and separate beveled perimeter curves."""
    records = data.get("polyhedra", [])
    if not records:
        return 0
    collection = bpy.data.collections.new("PQViewer polyhedra")
    scene.collection.children.link(collection)
    cam = data["camera"]
    eye = Vector(cam["eye"])
    forward = (Vector(cam["target"]) - eye).normalized()
    materials = {}

    def assign_material(obj, rec):
        """Reuse a finish for matching polyhedra styles."""
        style = finish(rec)
        if style not in materials:
            materials[style] = make_material(style)
        obj.data.materials.append(materials[style])

    for rec in records:
        label = rec["element"] + " " + rec["centerId"]
        if rec["triangles"]:
            name = "Polyhedron faces " + label
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(rec["vertices"], [], rec["triangles"])
            mesh.update()
            obj = bpy.data.objects.new(name, mesh)
            obj["pqviewer_center_id"] = rec["centerId"]
            collection.objects.link(obj)
            assign_material(obj, rec["face"])
        if rec["edges"]:
            name = "Polyhedron edges " + label
            curve = bpy.data.curves.new(name, "CURVE")
            curve.dimensions = "3D"
            curve.bevel_resolution = 2
            curve.use_fill_caps = True
            view_height = cam["orthoHeight"]
            if cam["projection"] == "perspective":
                depth = max(cam["near"], (Vector(rec["center"]) - eye).dot(forward))
                view_height = 2 * depth * math.tan(math.radians(cam["verticalFovDeg"]) / 2)
            curve.bevel_depth = .5 * rec["edge"]["widthPx"] * view_height / cam["viewportHeightPx"]
            for a, b in rec["edges"]:
                spline = curve.splines.new("POLY")
                spline.points.add(1)
                for point, index in zip(spline.points, (a, b)):
                    point.co = (*rec["vertices"][index], 1)
            obj = bpy.data.objects.new(name, curve)
            obj["pqviewer_center_id"] = rec["centerId"]
            collection.objects.link(obj)
            assign_material(obj, rec["edge"])
    return len(records)


def pixel_radius(camera, width_px, center):
    """Approximate a camera-space line as a world-space radius."""
    if camera["projection"] == "orthographic":
        height = camera["orthoHeight"]
    else:
        eye, target = map(Vector, (camera["eye"], camera["target"]))
        depth = max(camera["near"], (center - eye).dot((target - eye).normalized()))
        height = 2 * depth * math.tan(math.radians(camera["verticalFovDeg"]) / 2)
    return max(1e-8, .5 * width_px * height / camera["viewportHeightPx"])


def append_segment(vertices, faces, start, end, radii):
    """Append an outward-oriented capped cylinder or cone."""
    axis = end - start
    if axis.length < 1e-9:
        return
    rotation = axis.to_track_quat("Z", "Y")
    rings = []
    n = 12
    for center, radius in zip((start, end), radii):
        if radius == 0:
            rings.append([len(vertices)] * n)
            vertices.append(center)
        else:
            rings.append(list(range(len(vertices), len(vertices) + n)))
            vertices.extend(center + rotation @ Vector((radius * math.cos(2*math.pi*i/n),
                            radius * math.sin(2*math.pi*i/n), 0)) for i in range(n))
    a, b = rings
    for i in range(n):
        j = (i+1) % n
        faces.append(tuple(dict.fromkeys((a[i], a[j], b[j], b[i]))))
    if radii[0]:
        faces.append(tuple(reversed(a)))
    if radii[1]:
        faces.append(tuple(b))


def import_vectors(data, scene):
    """Convert displayed segments in bounded batches, keeping display color per face."""
    field = data.get("vectorField")
    if not field or not field["segments"]:
        return
    layer = bpy.data.collections.new("PQViewer vector field")
    scene.collection.children.link(layer)
    layer["pqviewer_source"] = field["name"]
    mat = make_material(((1, 1, 1), 1, .45, 0))
    mat.name = "PQViewer glyph colors"
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "PQViewer RGBA"
    bsdf = nodes["Principled BSDF"]
    links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    transparent = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    links.new(color.outputs["Alpha"], mix.inputs[0])
    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(bsdf.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes["Material Output"].inputs["Surface"])
    segments = field["segments"]
    batch_size = 1024
    for offset in range(0, len(segments), batch_size):
        vertices, faces, colors = [], [], []
        for seg in segments[offset:offset+batch_size]:
            start, end = Vector(seg["start"]), Vector(seg["end"])
            radii = seg.get("radii") or (pixel_radius(data["camera"], seg["widthPx"], (start+end)*.5),) * 2
            n = len(faces)
            append_segment(vertices, faces, start, end, radii)
            rgba = (*map(srgb_to_linear, seg["color"]), seg["opacity"])
            colors.extend([rgba] * (len(faces) - n))
        if not faces:
            continue
        name = f"Vector field {1+offset//batch_size:03d}"
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        mesh.materials.append(mat)
        attribute = mesh.color_attributes.new(name=color.layer_name, type="FLOAT_COLOR", domain="CORNER")
        attribute.data.foreach_set("color", [v for face, c in zip(mesh.polygons, colors)
                                            for _ in face.loop_indices for v in c])
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) < 5
        layer.objects.link(bpy.data.objects.new(name, mesh))


def import_objects(data, scene):
    """Build editable primitives, meshes, and outlines with the original transforms."""
    if not data.get("objects"):
        return
    layer = bpy.data.collections.new("PQViewer Objects")
    scene.collection.children.link(layer)
    primitives = {}
    materials = {}

    def material(rec, single_sided=False):
        """Share finishes and reproduce single-sided planes in Cycles."""
        key = (finish(rec), single_sided)
        if key not in materials:
            m = make_material(key[0])
            if single_sided:
                nodes, links = m.node_tree.nodes, m.node_tree.links
                surface = nodes["Material Output"].inputs["Surface"]
                existing = surface.links[0].from_socket
                side = nodes.new("ShaderNodeNewGeometry")
                transparent = nodes.new("ShaderNodeBsdfTransparent")
                mix = nodes.new("ShaderNodeMixShader")
                links.new(side.outputs["Backfacing"], mix.inputs[0])
                links.new(existing, mix.inputs[1])
                links.new(transparent.outputs[0], mix.inputs[2])
                links.new(mix.outputs[0], surface)
            materials[key] = m
        return materials[key]

    def primitive_mesh(kind, rec):
        """Reuse geometry/material pairs across Objects primitives."""
        key = (kind, finish(rec))
        if key not in primitives:
            if kind in ("atom", "bond"):
                mesh = primitive(kind)
            else:
                mesh = bpy.data.meshes.new("PQViewer " + kind)
                bm = bmesh.new()
                if kind == "box":
                    bmesh.ops.create_cube(bm, size=1)
                else:
                    # Blender's local z-axis points toward the arrow tip.
                    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32,
                                          radius1=1, radius2=0, depth=1)
                    bm.normal_update()
                    for f in bm.faces:
                        f.smooth = abs(f.normal.z) < .9
                bm.to_mesh(mesh)
                bm.free()
            mesh.materials.append(material(rec))
            primitives[key] = mesh
        return primitives[key]

    for rec in data["objects"]:
        tf = rec["transform"]
        loc, scale = Vector(tf["position"]), Vector(tf["scale"])
        x, y, z, w = tf["rotation"]
        rotation = Quaternion((w, x, y, z)).normalized()
        name = rec["name"]
        kind = rec["type"]

        def link(label, geometry, offset=(0, 0, 0), size=(1, 1, 1), transformed=True):
            """Link one part with the current displayed transform."""
            obj = bpy.data.objects.new(label, geometry)
            layer.objects.link(obj)
            obj["pqviewer_object_id"] = rec["id"]
            obj["pqviewer_object_type"] = kind
            if transformed:
                obj.location = loc + rotation @ Vector(offset)
                obj.rotation_mode = "QUATERNION"
                obj.rotation_quaternion = rotation
                obj.scale = size
            return obj

        if kind in ("sphere", "ellipsoid"):
            link(name, primitive_mesh("atom", rec), size=tuple(a*b for a,b in zip(rec["radii"], scale)))
        elif kind == "cylinder":
            r, length = rec["dimensions"]
            link(name, primitive_mesh("bond", rec), size=(r*scale.x, r*scale.y, length*scale.z))
        elif kind == "box":
            link(name, primitive_mesh("box", rec), size=tuple(a*b for a,b in zip(rec["dimensions"], scale)))
        elif kind == "arrow":
            length, sr, hr, head = rec["dimensions"]
            length *= scale.z
            head = min(head*scale.z, length)
            shaft = max(length-head, .0001)
            link(name + " shaft", primitive_mesh("bond", rec), (0, 0, -.5*head), (sr*scale.x, sr*scale.y, shaft))
            link(name + " head", primitive_mesh("cone", rec), (0, 0, .5*(length-head)), (hr*scale.x, hr*scale.y, head))
        else:
            parts = rec["parts"]
            if parts:
                mesh = bpy.data.meshes.new(name + " surface")
                faces = [tri for part in parts for tri in part["triangles"]]
                mesh.from_pydata(rec["vertices"], [], faces)
                mesh.update()
                index = 0
                for j, part in enumerate(parts):
                    mesh.materials.append(material(part, rec.get("singleSided", False)))
                    for face in mesh.polygons[index:index+len(part["triangles"])]:
                        face.material_index = j
                        face.use_smooth = kind == "orbital"
                    index += len(part["triangles"])
                if "normals" in rec:
                    mesh.normals_split_custom_set_from_vertices(rec["normals"])
                link(name, mesh, size=scale)
            style = rec.get("edges")
            if style and style["indices"] and style["opacity"]:
                curve = bpy.data.curves.new(name + " outlines", "CURVE")
                curve.dimensions = "3D"
                curve.bevel_depth = pixel_radius(data["camera"], style["widthPx"], loc)
                curve.bevel_resolution = 2
                curve.use_fill_caps = True
                vertices = [rotation @ Vector(tuple(a*b for a,b in zip(v, scale))) + loc for v in rec["vertices"]]
                for a,b in style["indices"]:
                    spline = curve.splines.new("POLY")
                    spline.points.add(1)
                    spline.points[0].co = (*vertices[a], 1)
                    spline.points[1].co = (*vertices[b], 1)
                curve.materials.append(material(style))
                link(name + " outlines", curve, transformed=False)


def build(data, width, samples, threads):
    """Build linked atom and bond meshes and match the PQViewer camera."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "NONE"
    scene["pqviewer_length_unit"] = "angstrom"
    mesh_base = {k: primitive(k) for k in ("atom", "bond")}
    materials, meshes = {}, {}
    atoms = bpy.data.collections.new("PQViewer atoms")
    bonds = bpy.data.collections.new("PQViewer bonds")
    scene.collection.children.link(atoms)
    scene.collection.children.link(bonds)

    def make_object(kind, name, rec, collection):
        """Create an instance using cached geometry and material."""
        style = finish(rec)
        key = (kind, style)
        if key not in meshes:
            if style not in materials:
                materials[style] = make_material(style)
            mesh = mesh_base[kind].copy()
            mesh.materials.append(materials[style])
            meshes[key] = mesh
        obj = bpy.data.objects.new(name, meshes[key])
        collection.objects.link(obj)
        return obj

    for rec in data["atoms"]:
        if not rec.get("visible") or rec["opacity"] == 0:
            continue
        obj = make_object("atom", rec["element"] + " " + rec["id"], rec, atoms)
        obj.location, obj.scale = rec["position"], (rec["radius"],) * 3
        obj["pqviewer_atom_id"] = rec["id"]
        obj["pqviewer_base_index"] = rec["baseIndex"]
        obj["pqviewer_replica"] = rec["replica"]

    for rec in data["bonds"]:
        start, end = Vector(rec["start"]), Vector(rec["end"])
        direction = end - start
        if direction.length < 1e-9 or rec["opacity"] == 0:
            continue
        obj = make_object("bond", "Bond " + " to ".join(rec["atoms"]), rec, bonds)
        obj.location = (start + end) * 0.5
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
        obj.scale = (rec["radius"], rec["radius"], direction.length)
        obj["pqviewer_atom_a"], obj["pqviewer_atom_b"] = rec["atoms"]

    poly_count = build_polyhedra(data, scene)
    if data["version"] >= 3:
        import_vectors(data, scene)
        import_objects(data, scene)
    if data["version"] == 4:
        import_isosurfaces(data, scene)
    c = data["camera"]
    eye, target, up = (Vector(c[k]) for k in ("eye", "target", "up"))
    z_axis = (eye - target).normalized()
    x_axis = up.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis)
    rotation = Matrix((x_axis, y_axis, z_axis)).transposed()
    camera = bpy.data.cameras.new("PQViewer camera")
    cam = bpy.data.objects.new("PQViewer camera", camera)
    scene.collection.objects.link(cam)
    cam.location, cam.rotation_euler = eye, rotation.to_euler()
    camera.clip_start, camera.clip_end = c["near"], c["far"]
    camera.sensor_fit = "VERTICAL"
    if c["projection"] == "orthographic":
        camera.type = "ORTHO"
        camera.ortho_scale = c["orthoHeight"]
        scale = c["orthoHeight"] / 2
    else:
        camera.type = "PERSP"
        tangent = math.tan(math.radians(c["verticalFovDeg"]) / 2)
        camera.lens = camera.sensor_height / (2 * tangent)
        scale = (eye - target).length * tangent
    scene.camera = cam
    studio(scene, target, max(0.1, scale), rotation)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.threads_mode, scene.render.threads = "FIXED", threads
    scene.render.resolution_x = width
    scene.render.resolution_y = max(1, round(width / c["aspect"]))
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    return len(atoms.objects), len(bonds.objects), poly_count


def main():
    """Create an editable Blender file, a PNG, or both."""
    if not bpy.app.background:
        raise RuntimeError("Run this importer in a separate Blender background process (-b).")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", type=Path)
    parser.add_argument("--blend", type=Path)
    parser.add_argument("--png", type=Path)
    parser.add_argument("--width", type=int, default=1200)
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--threads", type=int, default=4)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not (args.blend or args.png):
        parser.error("provide --blend, --png, or both")
    for output, suffix in ((args.blend, ".blend"), (args.png, ".png")):
        if output and (output.suffix.lower() != suffix or output.exists()):
            parser.error(f"expected a new {suffix} path: {output}")
    if not (16 <= args.width <= 8192 and 1 <= args.samples <= 4096 and 1 <= args.threads <= 64):
        parser.error("width, samples, or threads out of range")
    data = read_scene(args.scene)
    if args.width / data["camera"]["aspect"] > 8192:
        parser.error("render height exceeds 8192 pixels")
    n_atoms, n_bonds, n_polyhedra = build(data, args.width, args.samples, args.threads)
    print(f"PQViewer import: {n_atoms} atoms, {n_bonds} bonds, {n_polyhedra} polyhedra", flush=True)
    if data["version"] >= 3:
        print(f'Overlays: {len(data.get("vectorField", {}).get("segments", []))} vector segments, '
              f'{len(data.get("objects", []))} Objects records', flush=True)
    if data["version"] == 4:
        print("Isosurfaces:", sum(m["vertexCount"] // 3 for m in data["isosurfaces"]),
              "triangles before periodic copies", flush=True)
    if args.png:
        bpy.context.scene.render.filepath = str(args.png.resolve())
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()))
    if args.png:
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
