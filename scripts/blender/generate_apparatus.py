"""
Milestone 2 Generator: Precision Kinetic Architectural Instrument (hero-apparatus.glb).

Articulated Multi-Part Hierarchy (Y-up in glTF / Z-up in Blender):
- Stratum_01..04 : Slender contoured superellipse travertine plates with central apertures (StoneMat)
- Collar_01..03  : Slim recessed brushed copper alignment rings between strata (CoreAccentMat)
- Rib_01..05     : Slender crescent/parabolic ceramic calibration ribs with 'RibFlex' Shape Key (StoneMat)
- Core_Lens      : Lenticular oblate inference nucleus at [0, 0, 0] (CoreAccentMat)
- Core_Ring      : Razor-thin precision-chamfered encircling metallic bezel (CoreAccentMat)

Modes:
- --mode preview   : renders 4 Cycles studio previews (m2_apparatus_hero/exploded/aircast/aegis.png)
- --mode export    : exports tmp/apparatus-raw.glb
- --mode build-all : runs preview + export
"""

import argparse
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bmesh
import bpy
from mathutils import Euler, Vector

from materials import (
    bake_m2_copper_maps,
    bake_m2_stone_maps,
    configure_cycles_device,
    create_m2_copper_material,
    create_m2_stone_material,
    hex_to_linear_rgba,
)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate Milestone 2 Hero Apparatus")
    parser.add_argument("--mode", choices=["preview", "export", "build-all"], default="build-all")
    parser.add_argument("--out", default="tmp/apparatus-raw.glb")
    parser.add_argument("--render-dir", default="tmp/renders")
    parser.add_argument("--bake-dir", default="tmp/textures")
    parser.add_argument("--bake-samples", type=int, default=48)
    parser.add_argument("--render-samples", type=int, default=48)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _apply_rot_scale(obj: bpy.types.Object):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)


def _create_stratum(
    name: str,
    rx_out: float,
    ry_out: float,
    rx_in: float,
    ry_in: float,
    thickness: float,
    z_center: float,
    asym_offset: tuple[float, float],
    n_seg: int = 56,
    n_rings: int = 3,
    p_exp: float = 0.58,
) -> bpy.types.Object:
    """Create a pure-quad contoured stadium/superellipse stone plate with central aperture."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    rings_top = []
    rings_bot = []
    half_h = thickness * 0.5
    ox, oy = asym_offset

    for r_idx in range(n_rings + 1):
        t = r_idx / n_rings
        ring_t = []
        ring_b = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ca, sa = math.cos(ang), math.sin(ang)
            xi, yi = rx_in * ca, ry_in * sa
            xo = ox + rx_out * math.copysign(abs(ca) ** p_exp, ca)
            yo = oy + ry_out * math.copysign(abs(sa) ** p_exp, sa)
            # Smooth radial blend keeps aperture crisp & circular while outer edge is superellipse
            tb = t * t * (3.0 - 2.0 * t)
            x = xi * (1.0 - tb) + xo * tb
            y = yi * (1.0 - tb) + yo * tb
            crown = 0.005 * math.sin(t * math.pi)
            ring_t.append(bm.verts.new((x, y, half_h + crown)))
            ring_b.append(bm.verts.new((x, y, -half_h - crown)))
        rings_top.append(ring_t)
        rings_bot.append(ring_b)

    for r_idx in range(n_rings):
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            bm.faces.new((rings_top[r_idx][i], rings_top[r_idx + 1][i], rings_top[r_idx + 1][ni], rings_top[r_idx][ni]))
            bm.faces.new((rings_bot[r_idx][ni], rings_bot[r_idx + 1][ni], rings_bot[r_idx + 1][i], rings_bot[r_idx][i]))

    for i in range(n_seg):
        ni = (i + 1) % n_seg
        bm.faces.new((rings_bot[0][i], rings_top[0][i], rings_top[0][ni], rings_bot[0][ni]))
        bm.faces.new((rings_top[-1][i], rings_bot[-1][i], rings_bot[-1][ni], rings_top[-1][ni]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj.location = (0.0, 0.0, z_center)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.014
    bev.segments = 4
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(34.0)
    bpy.ops.object.modifier_apply(modifier=bev.name)

    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    bpy.ops.object.modifier_apply(modifier=wn.name)

    for p in obj.data.polygons:
        p.use_smooth = True

    _apply_rot_scale(obj)
    return obj


def _create_collar(
    name: str,
    r_in: float,
    r_out: float,
    height: float,
    z_center: float,
    n_seg: int = 40,
) -> bpy.types.Object:
    """Create a slim precision-chamfered machined alignment collar ring."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    hh = height * 0.5
    top_in, top_out, bot_in, bot_out = [], [], [], []
    for i in range(n_seg):
        ang = 2.0 * math.pi * i / n_seg
        ca, sa = math.cos(ang), math.sin(ang)
        top_in.append(bm.verts.new((r_in * ca, r_in * sa, hh)))
        top_out.append(bm.verts.new((r_out * ca, r_out * sa, hh)))
        bot_in.append(bm.verts.new((r_in * ca, r_in * sa, -hh)))
        bot_out.append(bm.verts.new((r_out * ca, r_out * sa, -hh)))

    for i in range(n_seg):
        ni = (i + 1) % n_seg
        bm.faces.new((top_in[i], top_out[i], top_out[ni], top_in[ni]))
        bm.faces.new((bot_out[i], bot_in[i], bot_in[ni], bot_out[ni]))
        bm.faces.new((bot_in[i], top_in[i], top_in[ni], bot_in[ni]))
        bm.faces.new((top_out[i], bot_out[i], bot_out[ni], top_out[ni]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj.location = (0.0, 0.0, z_center)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.005
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(35.0)
    bpy.ops.object.modifier_apply(modifier=bev.name)

    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    bpy.ops.object.modifier_apply(modifier=wn.name)

    for p in obj.data.polygons:
        p.use_smooth = True

    _apply_rot_scale(obj)
    return obj


def _create_calibration_rib(
    name: str,
    azimuth_rad: float,
    h_half: float = 0.455,
    r_waist: float = 0.555,
    r_drop: float = 0.065,
    w_max: float = 0.088,
    d_max: float = 0.025,
    n_v: int = 16,
) -> bpy.types.Object:
    """
    Create a sleek curved architectural capsule-ended ceramic calibration arc.
    Stays strictly within the vertical bounds of Stratum_01..Stratum_04 ([-0.52, +0.51]),
    with pivot at [0,0,0], local +X radially outward, local Z tangential, and Shape Key 'RibFlex'.
    """
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    rings = []

    # Dense station sampling near capsule ends (|u| > 0.76) for sleek rounded architectural tips
    body_u = [-0.76 + 1.52 * k / 16 for k in range(17)]
    bot_cap_u = [-0.985, -0.955, -0.91, -0.85]
    top_cap_u = [0.85, 0.91, 0.955, 0.985]
    u_vals = bot_cap_u + body_u + top_cap_u

    for u in u_vals:
        z = h_half * u
        r_mid = r_waist - r_drop * (u * u)

        au = abs(u)
        if au <= 0.76:
            # Gentle confident architectural strap taper across the middle
            taper = 1.0 - 0.12 * (au / 0.76) ** 2
        else:
            # Smooth rounded capsule dome over final 24%
            s = min(0.985, (au - 0.76) / 0.24)
            taper = 0.88 * math.sqrt(max(0.02, 1.0 - s * s))

        w = w_max * taper
        d = d_max * taper

        ring = []
        for j in range(n_v):
            phi = 2.0 * math.pi * j / n_v
            cp, sp = math.cos(phi), math.sin(phi)
            # Softly chamfered superellipse cross-section matching the precision strata
            sc = math.copysign(abs(cp) ** 0.78, cp)
            ss = math.copysign(abs(sp) ** 0.78, sp)
            camber = -0.010 * (sp * sp) * taper
            lx = r_mid + d * sc + camber
            ly = w * ss
            ring.append(bm.verts.new((lx, ly, z)))
        rings.append(ring)

    n_rings = len(rings)
    for k in range(n_rings - 1):
        for j in range(n_v):
            nj = (j + 1) % n_v
            bm.faces.new((rings[k][j], rings[k + 1][j], rings[k + 1][nj], rings[k][nj]))

    # Smooth rounded capsule end poles
    r_tip = r_waist - r_drop
    bot_pole = bm.verts.new((r_tip, 0.0, -h_half))
    top_pole = bm.verts.new((r_tip, 0.0, h_half))
    for j in range(n_v):
        nj = (j + 1) % n_v
        bm.faces.new((bot_pole, rings[0][nj], rings[0][j]))
        bm.faces.new((top_pole, rings[-1][j], rings[-1][nj]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, azimuth_rad)

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    bpy.ops.object.modifier_apply(modifier=wn.name)
    obj.select_set(False)

    for p in obj.data.polygons:
        p.use_smooth = True

    return obj


def _add_rib_flex_shape_key(obj: bpy.types.Object):
    """Add Basis + RibFlex shape key (organic radial expansion & parabolic flex compliance)."""
    basis = obj.shape_key_add(name="Basis", from_mix=False)
    basis.interpolation = "KEY_LINEAR"

    flex = obj.shape_key_add(name="RibFlex", from_mix=False)
    for i, v in enumerate(flex.data):
        b = basis.data[i].co
        u = max(-1.0, min(1.0, b.z / 0.455))
        radial_bow = 0.068 * (1.0 - 0.30 * u * u) + 0.036 * (u * u)
        v.co = Vector((
            b.x + radial_bow,
            b.y * (1.0 + 0.10 * (1.0 - 0.45 * u * u)),
            b.z * 1.06,
        ))


def _create_core_lens() -> bpy.types.Object:
    """Refined lenticular / oblate sculpted nucleus nested at [0, 0, 0]."""
    name = "Core_Lens"
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    for v in bm.verts:
        p = v.co
        norm = max(p.length, 1e-5)
        sp = (p / norm) * 0.56
        bl = p.lerp(sp, 0.85)
        # Lenticular oblate lens: 0.19 radius in XY, ~0.105 half-height in Z
        v.co = Vector((bl.x * 0.34, bl.y * 0.34, bl.z * 0.21))
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 3
    sub.render_levels = 3
    bpy.ops.object.modifier_apply(modifier=sub.name)

    for p in obj.data.polygons:
        p.use_smooth = True

    _apply_rot_scale(obj)
    return obj


def _create_core_ring() -> bpy.types.Object:
    """Razor-thin precision-chamfered encircling metallic bezel around Core_Lens."""
    ring = _create_collar(
        name="Core_Ring",
        r_in=0.200,
        r_out=0.222,
        height=0.022,
        z_center=0.0,
        n_seg=48,
    )
    # Subtle gimbal tilt baked cleanly into local mesh around [0,0,0]
    ring.rotation_euler = (math.radians(14.0), math.radians(-8.0), 0.0)
    _apply_rot_scale(ring)
    return ring


def build_apparatus(bake_dir: str = "tmp/textures", bake_samples: int = 48) -> dict:
    """Build the complete Milestone 2 kinetic instrument and bake Cycles PBR maps."""
    strata_specs = [
        ("Stratum_01", 0.44, 0.30, 0.225, 0.225, 0.142, -0.45, (-0.018, 0.010)),
        ("Stratum_02", 0.41, 0.28, 0.225, 0.225, 0.138, -0.15, (0.015, -0.008)),
        ("Stratum_03", 0.38, 0.265, 0.225, 0.225, 0.136, 0.15, (-0.012, 0.008)),
        ("Stratum_04", 0.35, 0.25, 0.215, 0.215, 0.130, 0.45, (0.014, -0.006)),
    ]
    strata = [_create_stratum(*spec) for spec in strata_specs]

    # 3 slim alignment collars tucked cleanly between strata 01/02, 02/03, 03/04
    collar_specs = [
        ("Collar_01", 0.222, 0.258, 0.088, -0.30),
        ("Collar_02", 0.232, 0.264, 0.048, 0.072),  # tucked cleanly under Stratum_03 so Core_Lens shines
        ("Collar_03", 0.216, 0.250, 0.088, 0.30),
    ]
    collars = [_create_collar(*spec) for spec in collar_specs]

    # 5 curved ceramic calibration ribs around the waist
    ribs = []
    for i in range(5):
        az = i * (2.0 * math.pi / 5.0) + math.radians(16.0)
        rib = _create_calibration_rib(f"Rib_0{i + 1}", azimuth_rad=az)
        ribs.append(rib)

    core_lens = _create_core_lens()
    core_ring = _create_core_ring()

    stone_objects = strata + ribs
    copper_objects = collars + [core_lens, core_ring]
    all_objects = stone_objects + copper_objects

    # Bake 1024x1024 Cycles travertine maps (BaseColor, AO, Roughness, Normal)
    base_img, ao_img, rough_img, normal_img = bake_m2_stone_maps(
        stone_objects=stone_objects,
        bake_dir=bake_dir,
        prefix="apparatus",
        size=1024,
        samples=bake_samples,
    )
    stone_mat = create_m2_stone_material(base_img, ao_img, rough_img, normal_img, name="StoneMat")

    # Bake 256x256 brushed copper maps (Roughness, Normal) for compact GLB budget
    cu_rough_img, cu_normal_img = bake_m2_copper_maps(
        copper_objects=copper_objects,
        bake_dir=bake_dir,
        prefix="copper",
        size=256,
        samples=32,
    )
    copper_mat = create_m2_copper_material(cu_rough_img, cu_normal_img, name="CoreAccentMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    for obj in copper_objects:
        obj.data.materials.clear()
        obj.data.materials.append(copper_mat)

    # Add RibFlex Shape Key AFTER modifiers & UVs are finalized
    for rib in ribs:
        _add_rib_flex_shape_key(rib)

    total_tris = 0
    parts = {}
    for obj in all_objects:
        tris = sum(max(len(p.vertices) - 2, 0) for p in obj.data.polygons)
        total_tris += tris
        parts[obj.name] = obj
        print(f"[apparatus] {obj.name}: tris={tris}, pivot={tuple(round(c, 3) for c in obj.location)}")
    print(f"[apparatus] Total triangles: {total_tris}")

    return {
        "objects": all_objects,
        "stone_objects": stone_objects,
        "copper_objects": copper_objects,
        "strata": strata,
        "collars": collars,
        "ribs": ribs,
        "parts": parts,
        "total_tris": total_tris,
    }


def _setup_gallery_rig(samples: int = 48):
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.22

    world = bpy.data.worlds.new("ApparatusStudioWorld")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba("#ECE7DE")
        bg.inputs["Strength"].default_value = 0.72

    def add_area(name, loc, energy, size, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        direction = Vector((0.0, 0.0, 0.0)) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    add_area("Key45Warm", (3.2, -3.4, 2.4), 240.0, 2.5, (1.0, 0.94, 0.87))
    add_area("FillCool", (-1.8, -2.5, 4.0), 110.0, 3.8, (0.92, 0.96, 1.0))
    add_area("Rim135Crisp", (-3.1, 3.0, 2.0), 220.0, 1.8, (1.0, 0.98, 0.95))

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 54.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def _look_at(cam_obj: bpy.types.Object, target=(0.0, 0.0, 0.0)):
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _snapshot_state(objects):
    state = {}
    for obj in objects:
        sk_vals = {}
        if obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks:
                sk_vals[kb.name] = kb.value
        state[obj.name] = (obj.location.copy(), obj.rotation_euler.copy(), sk_vals)
    return state


def _restore_state(objects, state):
    for obj in objects:
        loc, rot, sk_vals = state[obj.name]
        obj.location = loc.copy()
        obj.rotation_euler = rot.copy()
        if obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks:
                kb.value = sk_vals.get(kb.name, 0.0)


def render_apparatus_previews(apparatus: dict, render_dir: str, samples: int = 48):
    os.makedirs(render_dir, exist_ok=True)
    scene, cam = _setup_gallery_rig(samples=samples)
    parts = apparatus["parts"]
    all_objs = apparatus["objects"]
    ribs = apparatus["ribs"]
    saved = _snapshot_state(all_objs)
    bg = scene.world.node_tree.nodes.get("Background")

    # 1. m25_apparatus_basalt_hero.png — dark #141312 Basalt studio with warm brass rim
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba("#141312")
        bg.inputs["Strength"].default_value = 0.22
    scene.view_settings.exposure = 0.05
    cam.location = (2.35, -3.95, 0.50)
    _look_at(cam, (0.0, 0.0, 0.0))
    scene.render.filepath = os.path.join(render_dir, "m25_apparatus_basalt_hero.png")
    bpy.ops.render.render(write_still=True)

    # 2. m25_apparatus_travertine_hero.png — daylight #ECE7DE Travertine studio
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba("#ECE7DE")
        bg.inputs["Strength"].default_value = 0.72
    scene.view_settings.exposure = 0.20
    cam.location = (2.35, -3.95, 0.50)
    _look_at(cam, (0.0, 0.0, 0.0))
    scene.render.filepath = os.path.join(render_dir, "m25_apparatus_travertine_hero.png")
    bpy.ops.render.render(write_still=True)

    # 3. m25_apparatus_exploded.png — vertical teardown showing capsule ribs, collars & core
    _restore_state(all_objs, saved)
    parts["Stratum_01"].location.z -= 0.42
    parts["Stratum_02"].location.z -= 0.18
    parts["Stratum_03"].location.z += 0.18
    parts["Stratum_04"].location.z += 0.42
    parts["Collar_01"].location.z -= 0.30
    parts["Collar_02"].location.z += 0.12
    parts["Collar_03"].location.z += 0.30
    parts["Core_Ring"].rotation_euler = (math.radians(24.0), math.radians(-12.0), 0.0)
    for rib in ribs:
        az = rib.rotation_euler.z
        rib.location += Vector((0.26 * math.cos(az), 0.26 * math.sin(az), 0.0))
        rib.data.shape_keys.key_blocks["RibFlex"].value = 0.55

    cam.location = (2.85, -4.75, 0.72)
    _look_at(cam, (0.0, 0.0, 0.0))
    scene.render.filepath = os.path.join(render_dir, "m25_apparatus_exploded.png")
    bpy.ops.render.render(write_still=True)

    _restore_state(all_objs, saved)


def export_apparatus_glb(objects: list[bpy.types.Object], out_path: str):
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)

    for obj in objects:
        if obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks:
                kb.value = 0.0

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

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
    print(f"[export] Wrote {out_path} ({size_kb:.1f} KB)")


def main():
    args = parse_args()
    clear_scene()
    apparatus = build_apparatus(bake_dir=args.bake_dir, bake_samples=args.bake_samples)
    if args.mode in ("preview", "build-all"):
        render_apparatus_previews(apparatus, args.render_dir, samples=args.render_samples)
    if args.mode in ("export", "build-all"):
        export_apparatus_glb(apparatus["objects"], args.out)


if __name__ == "__main__":
    main()
