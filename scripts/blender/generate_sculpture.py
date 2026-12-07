"""
Headless Blender 5.2 LTS generator for the Milestone 0 Soft Pillowed Sculpture.

Generates a single clean sculptural mesh made of two nested, quad-subdivided
pillowed monolith lobes with:
- Real-world scale (~2.1 m tall, centered at origin)
- Applied transforms and smooth normals
- Clean Smart UV unwrap
- 3 Shape Keys: Basis, SplitTension, KineticTorsion
- Modes:
    --mode preview : renders 3 studio inspection PNGs into tmp/renders/
    --mode export  : exports raw GLB into tmp/sculpture-raw.glb
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate Tactile Kinetic Studio sculpture")
    parser.add_argument("--mode", choices=["preview", "export"], required=True)
    parser.add_argument("--out", default="tmp/sculpture-raw.glb")
    parser.add_argument("--render-dir", default="tmp/renders")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_clay_material(name="TravertineClay"):
    mat = bpy.data.materials.new(name=name)
    if not mat.node_tree:
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    # Travertine matte porcelain/clay base (#CFC6B8 linear approx)
    bsdf.inputs["Base Color"].default_value = (0.625, 0.568, 0.482, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.78
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.05
        bsdf.inputs["Coat Roughness"].default_value = 0.45

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_pillowed_lobe(name: str, scale_xyz: tuple[float, float, float], z_offset: float, tilt_deg: float):
    """Create a clean quad-topology pillowed organic stone lobe."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    # Start from a proportioned box with subtle loop cuts -> 18 quads -> subsurf 4 = 9,216 tris/lobe
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(
        bm,
        edges=bm.edges[:],
        cuts=1,
        use_grid_fill=True,
    )
    bm.to_mesh(mesh)
    bm.free()

    # Spherize / pillow slightly before subdivision
    for v in mesh.vertices:
        p = v.co
        # Superellipsoid-inspired soft cushion blending cube and sphere
        norm = max(p.length, 1e-5)
        sphere_p = p / norm * 0.62
        v.co = p.lerp(sphere_p, 0.55)
        v.co.x *= scale_xyz[0]
        v.co.y *= scale_xyz[1]
        v.co.z *= scale_xyz[2]

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Smooth quad subdivision (level 4 -> 18 * 4^4 = 4,608 quads = 9,216 tris per lobe)
    sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    sub.levels = 4
    sub.render_levels = 4
    bpy.ops.object.modifier_apply(modifier=sub.name)

    # Organic gentle saddle / pillowing sculpting in bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Subtle asymmetric architectural waist and soft ridge
        waist = 1.0 - 0.11 * math.exp(-(z * z) * 2.2)
        pillow = 1.0 + 0.045 * math.sin(x * 3.1 + 0.4) * math.cos(y * 2.7)
        v.co.x = x * waist * pillow
        v.co.y = y * waist * pillow
    bm.to_mesh(obj.data)
    bm.free()

    # Apply tilt & vertical offset into geometry directly
    rot = Euler((math.radians(tilt_deg), math.radians(tilt_deg * 0.4), 0.0), "XYZ").to_matrix().to_4x4()
    trans = Matrix.Translation((0.0, 0.0, z_offset))
    obj.data.transform(trans @ rot)
    obj.select_set(False)
    return obj


def build_sculpture():
    # Two nested pillowed lobes joined into one sculptural object with clean seam
    upper = make_pillowed_lobe("LobeUpper", (0.76, 0.52, 0.92), z_offset=0.38, tilt_deg=4.5)
    lower = make_pillowed_lobe("LobeLower", (0.82, 0.56, 0.84), z_offset=-0.42, tilt_deg=-4.5)

    bpy.ops.object.select_all(action="DESELECT")
    upper.select_set(True)
    lower.select_set(True)
    bpy.context.view_layer.objects.active = upper
    bpy.ops.object.join()

    sculpture = bpy.context.view_layer.objects.active
    sculpture.name = "HeroSculpture"

    # Center bounding box around origin (0, 0, 0)
    coords = [v.co.copy() for v in sculpture.data.vertices]
    center = sum(coords, Vector()) / len(coords)
    for v in sculpture.data.vertices:
        v.co -= center

    # Apply transforms cleanly
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Smooth normals
    for poly in sculpture.data.polygons:
        poly.use_smooth = True

    # Smart UV unwrap (clean UV island layout for future baked ORM/Normal maps)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Assign studio clay material
    mat = create_clay_material()
    sculpture.data.materials.append(mat)

    # Classify vertices into upper vs lower lobe via Z threshold on Basis
    # (Upper lobe vertices were generated above z ~= -0.02 relative to center)
    vert_count = len(sculpture.data.vertices)
    half = vert_count // 2  # join preserves exact vertex ordering: upper first, lower second

    # Basis Shape Key
    basis = sculpture.shape_key_add(name="Basis", from_mix=False)
    basis.interpolation = "KEY_LINEAR"

    # Shape Key 1: SplitTension — serene monolith parts cleanly with architectural poise
    split_key = sculpture.shape_key_add(name="SplitTension", from_mix=False)
    for i, v in enumerate(split_key.data):
        base = basis.data[i].co
        is_upper = i < half
        sign = 1.0 if is_upper else -1.0
        # Part cleanly along an oblique architectural axis with subtle radial fullness
        offset = Vector((0.11 * sign, 0.04 * sign, 0.13 * sign))
        radial = Vector((base.x * 0.06, base.y * 0.09, 0.0))
        v.co = base + offset + radial

    # Shape Key 2: KineticTorsion — subtle counter-twist & vertical elongation across middle acts
    torsion_key = sculpture.shape_key_add(name="KineticTorsion", from_mix=False)
    for i, v in enumerate(torsion_key.data):
        base = basis.data[i].co
        is_upper = i < half
        sign = 1.0 if is_upper else -1.0
        angle = 0.28 * sign + base.z * 0.16
        c, s = math.cos(angle), math.sin(angle)
        rx = base.x * c - base.y * s
        ry = base.x * s + base.y * c
        v.co = Vector((rx * 0.96, ry * 1.06, base.z * 1.08 + 0.06 * sign))

    # Print mesh budget stats
    tris = sum(max(len(p.vertices) - 2, 0) for p in sculpture.data.polygons)
    print(f"[blender] HeroSculpture verts={vert_count} polys={len(sculpture.data.polygons)} tris={tris}")
    return sculpture


def setup_studio_render(sculpture, render_dir):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    if hasattr(scene.eevee, "taa_samples"):
        scene.eevee.taa_samples = 48

    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    # Tone mapping (AgX / Filmic)
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.15

    # World background matching Option A Sunlit Travertine (#ECE7DE -> linear)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.835, 0.795, 0.725, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    def add_area_light(name, loc, rot_deg, energy, size, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        return lobj

    # 3-point photography studio rig
    add_area_light("Key45Warm", (3.2, -3.2, 2.6), (58, 0, 45), 240.0, 2.8, (1.0, 0.94, 0.86))
    add_area_light("OverheadCool", (0.0, 0.0, 4.5), (0, 0, 0), 140.0, 4.2, (0.92, 0.96, 1.0))
    add_area_light("Rim135Crisp", (-3.2, 3.0, 1.8), (68, 0, -135), 220.0, 2.2, (1.0, 0.98, 0.95))

    # Camera helper
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 65.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def look_at(cam, target=(0.0, 0.0, 0.0)):
        direction = Vector(target) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    os.makedirs(render_dir, exist_ok=True)

    # 1. Front calm monolith (Basis)
    sculpture.data.shape_keys.key_blocks["SplitTension"].value = 0.0
    sculpture.data.shape_keys.key_blocks["KineticTorsion"].value = 0.0
    cam_obj.location = (0.0, -5.4, 0.1)
    look_at(cam_obj)
    scene.render.filepath = os.path.join(render_dir, "preview_front.png")
    bpy.ops.render.render(write_still=True)

    # 2. 3/4 view with subtle SplitTension (0.45) to show catchlights & chamfered seam
    sculpture.data.shape_keys.key_blocks["SplitTension"].value = 0.55
    sculpture.data.shape_keys.key_blocks["KineticTorsion"].value = 0.3
    cam_obj.location = (3.4, -4.4, 1.15)
    look_at(cam_obj)
    scene.render.filepath = os.path.join(render_dir, "preview_3q.png")
    bpy.ops.render.render(write_still=True)

    # 3. Silhouette check (dark rim contrast, full split)
    sculpture.data.shape_keys.key_blocks["SplitTension"].value = 0.9
    sculpture.data.shape_keys.key_blocks["KineticTorsion"].value = 0.5
    if bg:
        bg.inputs["Color"].default_value = (0.03, 0.028, 0.026, 1.0)
        bg.inputs["Strength"].default_value = 0.2
    cam_obj.location = (2.4, -5.0, 0.2)
    look_at(cam_obj)
    scene.render.filepath = os.path.join(render_dir, "preview_silhouette.png")
    bpy.ops.render.render(write_still=True)


def export_glb(sculpture, out_path):
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    # Reset shape key values to 0 before export
    for kb in sculpture.data.shape_keys.key_blocks:
        kb.value = 0.0

    bpy.ops.object.select_all(action="DESELECT")
    sculpture.select_set(True)
    bpy.context.view_layer.objects.active = sculpture

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_morph=True,
        export_morph_normal=True,
        export_materials="EXPORT",
        export_yup=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[blender] Exported raw GLB: {out_path} ({size_kb:.1f} KB)")


def main():
    args = parse_args()
    clear_scene()
    sculpture = build_sculpture()
    if args.mode == "preview":
        setup_studio_render(sculpture, args.render_dir)
    else:
        export_glb(sculpture, args.out)


if __name__ == "__main__":
    main()
