"""
Stage 4 Generator: Precision Dark Anodized Titanium Hardware Relics for The Basalt Archive.

Generates 4 articulated, Cycles-baked (512x512 AO + Roughness + Normal + BaseColor)
hardware relics centered at (X=0, Z=0) with plinth bottom flush at Y=0.00 in glTF Y-up space,
overall height 1.45-1.65, plinth radius ~0.68-0.70:

1. relic-aegis.glb       (Warm Amber/Gold #F59E0B)
2. relic-aircast.glb     (Cool Cyan #38BDF8)
3. relic-fraudshield.glb (Crimson Ember #E11D48)
4. relic-helpdesk.glb    (Warm Amber #F59E0B)

Modes:
- --mode preview   : renders 4 dark studio previews (tmp/renders/s4_relic_<name>.png)
- --mode export    : exports tmp/relic-<name>-raw.glb
- --mode build-all : runs export + preview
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
from mathutils import Euler, Matrix, Vector

from materials import (
    bake_s4_titanium_maps,
    configure_cycles_device,
    create_s4_emissive_trim_material,
    create_s4_metal_material,
    create_s4_titanium_material,
    hex_to_linear_rgba,
)

ALL_RELIC_NAMES = ("aegis", "aircast", "fraudshield", "helpdesk")

EXPECTED_NODES = {
    "aegis": {
        "meshes": [
            "Plinth_Base",
            "Plinth_Accent",
            "Gimbal_Outer",
            "Gimbal_Mid",
            "Gimbal_Inner",
            "Core_Faceted",
            "Shroud_Context",
            "Shroud_Tool",
            "Shroud_State",
            "Shroud_Recovery",
        ],
        "empties": [
            "Anchor_Context",
            "Anchor_Tool",
            "Anchor_State",
            "Anchor_Recovery",
            "Anchor_CoreA",
        ],
    },
    "aircast": {
        "meshes": [
            "Plinth_Base",
            "Plinth_Accent",
            "Weather_Mast",
            "Anemometer_Rotor",
            "Solar_Panel",
            "Cloud_Crown",
            "Globe_Socket",
        ],
        "empties": [
            "Anchor_Globe",
            "Anchor_PM25Card",
        ],
    },
    "fraudshield": {
        "meshes": [
            "Plinth_Base",
            "Plinth_Accent",
            "Shield_Body",
            "Shield_Rim",
            "Shield_Face",
            "Hardware_Stack",
            "Ledger_Stack",
        ],
        "empties": [
            "Anchor_Fingerprint",
            "Anchor_OrbitCenter",
        ],
    },
    "helpdesk": {
        "meshes": [
            "Plinth_Base",
            "Plinth_Accent",
            "Core_Cube",
            "Headphones_Assembly",
            "Service_Bell",
            "Ticket_Stack",
        ],
        "empties": [
            "Anchor_HeadsetIcon",
            "Anchor_WorkflowCard",
        ],
    },
}


def g2b(x: float, y: float, z: float) -> Vector:
    """Convert glTF Y-up coordinates (X, Y, Z) to Blender Z-up (X, -Z, Y)."""
    return Vector((x, -z, y))


def b2g(x: float, y: float, z: float) -> Vector:
    """Convert Blender Z-up coordinates (X, Y, Z) to glTF Y-up (X, Z, -Y)."""
    return Vector((x, z, -y))


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate Stage 4 Dark Titanium Hardware Relics")
    parser.add_argument("--relic", choices=[*ALL_RELIC_NAMES, "all"], default="all")
    parser.add_argument("--mode", choices=["preview", "export", "build-all"], default="build-all")
    parser.add_argument("--raw-dir", default="tmp")
    parser.add_argument("--render-dir", default="tmp/renders")
    parser.add_argument("--bake-dir", default="tmp/textures")
    parser.add_argument("--bake-samples", type=int, default=48)
    parser.add_argument("--render-samples", type=int, default=48)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _create_empty(name: str, gltf_pos: tuple[float, float, float]) -> bpy.types.Object:
    """Create an EMPTY anchor object placed precisely in glTF Y-up space."""
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.08
    obj.location = g2b(*gltf_pos)
    bpy.context.collection.objects.link(obj)
    return obj


def _finalize_bmesh(bm: bmesh.types.BMesh):
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


def _new_mesh_obj(
    name: str,
    bm: bmesh.types.BMesh,
    smooth: bool = True,
    location_gltf: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    _finalize_bmesh(bm)
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = g2b(*location_gltf)
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    mesh.update()
    return obj


def _apply_bevel_and_weighted_normal(
    obj: bpy.types.Object,
    bevel_width: float = 0.008,
    bevel_segments: int = 2,
    angle_limit_deg: float = 32.0,
    use_bevel: bool = True,
):
    """Apply crisp hardware bevels and face-area weighted normals (zero shading spikes)."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    if use_bevel and bevel_width > 0.0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bevel_width
        bev.segments = bevel_segments
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(angle_limit_deg)
        bev.use_clamp_overlap = True
        bev.harden_normals = False
        bpy.ops.object.modifier_apply(modifier=bev.name)

    for poly in obj.data.polygons:
        poly.use_smooth = True

    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.weight = 65
    wn.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=wn.name)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    obj.select_set(False)


def _assign_materials_to_obj(obj: bpy.types.Object, mats: list[bpy.types.Material]):
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m)


def _add_prism_ring_to_bm(
    bm: bmesh.types.BMesh,
    profile_rz: list[tuple[float, float]],
    n_seg: int = 8,
    phase_offset: float = math.pi / 8.0,
    material_index: int = 0,
):
    """Add a closed solid stepped/faceted prism around local Z axis (Blender Z-up)."""
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(n_seg):
            ang = phase_offset + 2.0 * math.pi * i / n_seg
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = material_index

    bot_c = bm.verts.new((0.0, 0.0, profile_rz[0][1]))
    top_c = bm.verts.new((0.0, 0.0, profile_rz[-1][1]))
    for i in range(n_seg):
        ni = (i + 1) % n_seg
        fb = bm.faces.new((bot_c, rings[0][ni], rings[0][i]))
        fb.material_index = material_index
        ft = bm.faces.new((top_c, rings[-1][i], rings[-1][ni]))
        ft.material_index = material_index


def _add_box_to_bm(
    bm: bmesh.types.BMesh,
    size_xyz: tuple[float, float, float],
    center_blender: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    material_index: int = 0,
):
    """Add an oriented rectangular prism (Blender coordinates) into an existing BMesh."""
    sx, sy, sz = size_xyz
    mat_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat_loc = Matrix.Translation(Vector(center_blender))
    xform = mat_loc @ mat_rot @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=xform)
    for v in res["verts"]:
        for f in v.link_faces:
            f.material_index = material_index
    return res["verts"]


def _add_cylinder_to_bm(
    bm: bmesh.types.BMesh,
    radius1: float,
    radius2: float,
    depth: float,
    segments: int = 24,
    center_blender: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    material_index: int = 0,
):
    mat_rot = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat_loc = Matrix.Translation(Vector(center_blender))
    xform = mat_loc @ mat_rot
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        matrix=xform,
    )
    for v in res["verts"]:
        for f in v.link_faces:
            f.material_index = material_index


def _add_chamfered_ring_to_bm(
    bm: bmesh.types.BMesh,
    r_in: float,
    r_out: float,
    thickness: float,
    chamfer: float,
    n_seg: int = 40,
    center_blender: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    material_index: int = 0,
):
    """Add a closed pure-quad chamfered ring around local Z, transformed by center & rot."""
    hh = thickness * 0.5
    c = min(chamfer, hh * 0.44, (r_out - r_in) * 0.36)
    loop = [
        (r_in + c, -hh),
        (r_out - c, -hh),
        (r_out, -hh + c),
        (r_out, hh - c),
        (r_out - c, hh),
        (r_in + c, hh),
        (r_in, hh - c),
        (r_in, -hh + c),
    ]
    xform = Matrix.Translation(Vector(center_blender)) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    rings = []
    for r, z in loop:
        ring = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            p = xform @ Vector((r * math.cos(ang), r * math.sin(ang), z))
            ring.append(bm.verts.new(p))
        rings.append(ring)

    m = len(rings)
    for k in range(m):
        r0 = rings[k]
        r1 = rings[(k + 1) % m]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = material_index


def _add_octa_strip_to_bm(
    bm: bmesh.types.BMesh,
    r_in: float,
    r_out: float,
    z_bot: float,
    z_top: float,
    n_seg: int = 8,
    phase_offset: float = math.pi / 8.0,
    material_index: int = 0,
):
    """Add a closed faceted perimeter accent band matching an octagonal plinth channel."""
    loop = [
        (r_in, z_bot),
        (r_out, z_bot),
        (r_out, z_top),
        (r_in, z_top),
    ]
    rings = []
    for r, z in loop:
        ring = []
        for i in range(n_seg):
            ang = phase_offset + 2.0 * math.pi * i / n_seg
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    for k in range(4):
        r0 = rings[k]
        r1 = rings[(k + 1) % 4]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = material_index


def _bake_titanium_preserving_slots(
    titanium_objects: list[bpy.types.Object],
    titanium_placeholder: bpy.types.Material,
    bake_dir: str,
    prefix: str,
    samples: int = 48,
) -> bpy.types.Material:
    """
    Bake 512x512 BaseColor, AO, Roughness, Normal for all titanium objects while preserving
    secondary material slots (e.g. emissive trim inlays, brushed metal accents).
    """
    saved_state = []
    for obj in titanium_objects:
        mats = list(obj.data.materials)
        poly_indices = [p.material_index for p in obj.data.polygons]
        saved_state.append((obj, mats, poly_indices))
        for p in obj.data.polygons:
            p.material_index = 0

    base_img, ao_img, rough_img, normal_img = bake_s4_titanium_maps(
        titanium_objects, bake_dir=bake_dir, prefix=prefix, size=512, samples=samples
    )
    baked_mat = create_s4_titanium_material(
        base_img, ao_img, rough_img, normal_img, name=f"S4_TitaniumMat_{prefix}"
    )

    for obj, orig_mats, orig_indices in saved_state:
        obj.data.materials.clear()
        for m in orig_mats:
            obj.data.materials.append(baked_mat if m == titanium_placeholder else m)
        for p, idx in zip(obj.data.polygons, orig_indices):
            p.material_index = idx
        obj.data.update()

    return baked_mat


# ---------------------------------------------------------------------------
# Relic 1: AEGIS (Warm Amber/Gold #F59E0B)
# ---------------------------------------------------------------------------

def _create_curved_shroud(
    name: str,
    angle_center_deg: float,
    arc_span_deg: float,
    r_in: float,
    r_out: float,
    depth_z: float,
    center_gltf: tuple[float, float, float],
    n_arc: int = 12,
    ti_idx: int = 0,
    trim_idx: int = 1,
) -> tuple[bpy.types.Object, tuple[float, float, float]]:
    """
    Build a faceted curved titanium armor shroud plate around center_gltf in the glTF XY plane
    (facing +Z in glTF, i.e. -Y in Blender), with a subtle recessed emissive inner trim strip.
    Returns (object, front_surface_center_gltf).
    """
    bm = bmesh.new()
    cx, cy, cz = g2b(*center_gltf)
    half_d = depth_z * 0.5

    ang0 = math.radians(angle_center_deg - arc_span_deg * 0.5)
    ang1 = math.radians(angle_center_deg + arc_span_deg * 0.5)

    # Outer main titanium armor arc (loop in r, y_blender)
    # Front face in glTF (+Z) is y_blender = -half_d
    prof_loop = [
        (r_in, -half_d + 0.008),
        (r_in + 0.012, -half_d),
        (r_out - 0.012, -half_d),
        (r_out, -half_d + 0.012),
        (r_out, half_d - 0.012),
        (r_out - 0.012, half_d),
        (r_in + 0.012, half_d),
        (r_in, half_d - 0.008),
    ]

    slices = []
    for s in range(n_arc + 1):
        t = s / n_arc
        a = ang0 + (ang1 - ang0) * t
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for r, yb in prof_loop:
            # In glTF XY plane: x = r*cos(a), y_gltf = r*sin(a) -> z_blender = y_gltf
            p = Vector((cx + r * ca, cy + yb, cz + r * sa))
            ring.append(bm.verts.new(p))
        slices.append(ring)

    m = len(prof_loop)
    for s in range(n_arc):
        r0 = slices[s]
        r1 = slices[s + 1]
        for k in range(m):
            nk = (k + 1) % m
            f = bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
            f.material_index = ti_idx

    # Cap both arc ends cleanly
    for end_ring, flip in ((slices[0], True), (slices[-1], False)):
        c_pos = sum((v.co for v in end_ring), Vector()) / m
        vc = bm.verts.new(c_pos)
        for k in range(m):
            nk = (k + 1) % m
            verts = (vc, end_ring[nk], end_ring[k]) if flip else (vc, end_ring[k], end_ring[nk])
            f = bm.faces.new(verts)
            f.material_index = ti_idx

    # Subtle emissive inner trim strip along inner face facing the gimbal
    trim_ang0 = math.radians(angle_center_deg - arc_span_deg * 0.36)
    trim_ang1 = math.radians(angle_center_deg + arc_span_deg * 0.36)
    trim_loop = [
        (r_in - 0.004, -0.012),
        (r_in + 0.004, -0.012),
        (r_in + 0.004, 0.012),
        (r_in - 0.004, 0.012),
    ]
    trim_slices = []
    for s in range(7):
        t = s / 6.0
        a = trim_ang0 + (trim_ang1 - trim_ang0) * t
        ca, sa = math.cos(a), math.sin(a)
        ring = [bm.verts.new((cx + r * ca, cy + yb, cz + r * sa)) for r, yb in trim_loop]
        trim_slices.append(ring)

    for s in range(6):
        r0 = trim_slices[s]
        r1 = trim_slices[s + 1]
        for k in range(4):
            nk = (k + 1) % 4
            f = bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
            f.material_index = trim_idx

    for end_ring, flip in ((trim_slices[0], True), (trim_slices[-1], False)):
        c_pos = sum((v.co for v in end_ring), Vector()) / 4.0
        vc = bm.verts.new(c_pos)
        for k in range(4):
            nk = (k + 1) % 4
            verts = (vc, end_ring[nk], end_ring[k]) if flip else (vc, end_ring[k], end_ring[nk])
            f = bm.faces.new(verts)
            f.material_index = trim_idx

    obj = _new_mesh_obj(name, bm, smooth=True)
    _apply_bevel_and_weighted_normal(obj, bevel_width=0.006, bevel_segments=2, use_bevel=True)

    r_mid = 0.5 * (r_in + r_out)
    a_mid = math.radians(angle_center_deg)
    front_gltf = (
        center_gltf[0] + r_mid * math.cos(a_mid),
        center_gltf[1] + r_mid * math.sin(a_mid),
        center_gltf[2] + half_d,
    )
    return obj, front_gltf


def _create_aegis_core_faceted(name: str, radius: float, center_gltf: tuple[float, float, float]) -> bpy.types.Object:
    """Create chamfered octahedral/icosahedral titanium core with subtle warm amber seam ring."""
    bm = bmesh.new()
    res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    for v in res["verts"]:
        for f in v.link_faces:
            f.material_index = 0

    # Add precision equatorial warm-amber seam collar around core
    _add_chamfered_ring_to_bm(
        bm,
        r_in=radius * 0.88,
        r_out=radius * 1.03,
        thickness=0.014,
        chamfer=0.003,
        n_seg=24,
        rot_euler=(math.radians(90.0), 0.0, 0.0),
        material_index=1,
    )
    _add_chamfered_ring_to_bm(
        bm,
        r_in=radius * 0.88,
        r_out=radius * 1.03,
        thickness=0.012,
        chamfer=0.003,
        n_seg=24,
        rot_euler=(0.0, math.radians(90.0), 0.0),
        material_index=1,
    )

    obj = _new_mesh_obj(name, bm, smooth=False, location_gltf=center_gltf)
    _apply_bevel_and_weighted_normal(obj, bevel_width=0.010, bevel_segments=2, angle_limit_deg=25.0, use_bevel=True)
    return obj


def build_relic_aegis(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()
    ti_placeholder = bpy.data.materials.new("__TI_AEGIS__")
    amber_trim = create_s4_emissive_trim_material("AegisAmberTrim", "#F59E0B", strength=2.3, base_hex="#C47808")
    brushed_gold = create_s4_metal_material("AegisBrushedGold", "#D9922B", metallic=0.86, roughness=0.28)

    # 1. Plinth_Base (Y: 0.00 -> 0.34, radius 0.70 -> 0.56) + low-profile gimbal stanchions
    bm_plinth = bmesh.new()
    _add_prism_ring_to_bm(
        bm_plinth,
        profile_rz=[
            (0.70, 0.00),
            (0.70, 0.06),
            (0.66, 0.09),
            (0.64, 0.21),
            (0.58, 0.21),  # recessed groove bottom
            (0.58, 0.25),  # recessed groove top
            (0.61, 0.26),
            (0.56, 0.34),
        ],
        n_seg=8,
        phase_offset=math.pi / 8.0,
        material_index=0,
    )
    # Recessed top circular deck housing + twin cradle arms rising cleanly below outer gimbal
    _add_cylinder_to_bm(bm_plinth, 0.44, 0.40, 0.03, segments=16, center_blender=(0.0, 0.0, 0.355), material_index=0)
    for sx in (-1.0, 1.0):
        _add_box_to_bm(
            bm_plinth,
            (0.065, 0.11, 0.14),
            center_blender=(sx * 0.48, 0.0, 0.37),
            rot_euler=(0.0, sx * math.radians(-16.0), 0.0),
            material_index=0,
        )
    plinth_base = _new_mesh_obj("Plinth_Base", bm_plinth, smooth=True)
    _assign_materials_to_obj(plinth_base, [ti_placeholder])
    _apply_bevel_and_weighted_normal(plinth_base, bevel_width=0.008, bevel_segments=2, use_bevel=True)

    # 2. Plinth_Accent (warm amber recessed light strips)
    bm_accent = bmesh.new()
    _add_octa_strip_to_bm(bm_accent, r_in=0.585, r_out=0.618, z_bot=0.215, z_top=0.245, n_seg=8, material_index=0)
    _add_chamfered_ring_to_bm(
        bm_accent, r_in=0.39, r_out=0.425, thickness=0.012, chamfer=0.003, n_seg=32, center_blender=(0.0, 0.0, 0.352), material_index=0
    )
    plinth_accent = _new_mesh_obj("Plinth_Accent", bm_accent, smooth=True)
    _assign_materials_to_obj(plinth_accent, [amber_trim])
    _apply_bevel_and_weighted_normal(plinth_accent, use_bevel=False)

    # 3-5. Concentric Gimbals pivoted cleanly at glTF (0, 0.96, 0)
    core_center_gltf = (0.0, 0.96, 0.0)

    def make_gimbal(name: str, r_in: float, r_out: float, thick: float, rot_b: tuple[float, float, float], has_lugs: bool):
        bm = bmesh.new()
        _add_chamfered_ring_to_bm(bm, r_in=r_in, r_out=r_out, thickness=thick, chamfer=0.009, n_seg=44, rot_euler=rot_b, material_index=0)
        # Inner hairline amber/gold trim strip inside ring bore
        _add_chamfered_ring_to_bm(bm, r_in=r_in - 0.003, r_out=r_in + 0.005, thickness=0.012, chamfer=0.002, n_seg=44, rot_euler=rot_b, material_index=1)
        if has_lugs:
            mat_r = Euler(rot_b, "XYZ").to_matrix()
            r_mid = 0.5 * (r_in + r_out)
            for ang_deg in (0, 90, 180, 270):
                a = math.radians(ang_deg)
                local_pos = mat_r @ Vector((r_mid * math.cos(a), r_mid * math.sin(a), 0.0))
                _add_box_to_bm(bm, (0.036, 0.036, thick + 0.014), center_blender=tuple(local_pos), rot_euler=rot_b, material_index=2)
        obj = _new_mesh_obj(name, bm, smooth=True, location_gltf=core_center_gltf)
        _assign_materials_to_obj(obj, [ti_placeholder, amber_trim, brushed_gold])
        _apply_bevel_and_weighted_normal(obj, bevel_width=0.004, bevel_segments=1, use_bevel=False)
        return obj

    gimbal_outer = make_gimbal("Gimbal_Outer", 0.455, 0.500, 0.056, (math.radians(90.0), 0.0, 0.0), True)
    gimbal_mid = make_gimbal("Gimbal_Mid", 0.362, 0.400, 0.048, (math.radians(90.0), 0.0, math.radians(28.0)), True)
    gimbal_inner = make_gimbal("Gimbal_Inner", 0.278, 0.310, 0.042, (math.radians(74.0), math.radians(14.0), math.radians(-26.0)), False)

    # 6. Core_Faceted at (0, 0.96, 0)
    core_faceted = _create_aegis_core_faceted("Core_Faceted", radius=0.16, center_gltf=core_center_gltf)
    _assign_materials_to_obj(core_faceted, [ti_placeholder, amber_trim])

    # 7-10. Four curved Shroud plates (Top=Context, Left=Tool, Right=State, Bottom=Recovery)
    shroud_specs = [
        ("Shroud_Context", "Anchor_Context", 90.0, 48.0),
        ("Shroud_Tool", "Anchor_Tool", 180.0, 46.0),
        ("Shroud_State", "Anchor_State", 0.0, 46.0),
        ("Shroud_Recovery", "Anchor_Recovery", 270.0, 48.0),
    ]
    shroud_objs = []
    anchor_objs = []
    for s_name, a_name, ang_c, arc_span in shroud_specs:
        s_obj, front_gltf = _create_curved_shroud(
            s_name,
            angle_center_deg=ang_c,
            arc_span_deg=arc_span,
            r_in=0.535,
            r_out=0.605,
            depth_z=0.15,
            center_gltf=core_center_gltf,
            n_arc=12,
        )
        _assign_materials_to_obj(s_obj, [ti_placeholder, amber_trim])
        shroud_objs.append(s_obj)
        anchor_pos = (front_gltf[0], front_gltf[1], front_gltf[2] + 0.02)
        anchor_objs.append(_create_empty(a_name, anchor_pos))

    anchor_core = _create_empty("Anchor_CoreA", (0.0, 0.96, 0.17))
    anchor_objs.append(anchor_core)

    titanium_objs = [plinth_base, gimbal_outer, gimbal_mid, gimbal_inner, core_faceted] + shroud_objs
    _bake_titanium_preserving_slots(titanium_objs, ti_placeholder, bake_dir=bake_dir, prefix="aegis", samples=bake_samples)

    all_meshes = [plinth_base, plinth_accent, gimbal_outer, gimbal_mid, gimbal_inner, core_faceted] + shroud_objs
    all_objects = all_meshes + anchor_objs
    metrics = _verify_s4_relic("aegis", all_meshes, anchor_objs)
    return {"name": "aegis", "objects": all_objects, "meshes": all_meshes, "empties": anchor_objs, "metrics": metrics}


# ---------------------------------------------------------------------------
# Relic 2: AirCast (Cool Cyan #38BDF8)
# ---------------------------------------------------------------------------

def _create_cloud_crown(name: str, center_gltf: tuple[float, float, float]) -> bpy.types.Object:
    """Create a smooth unioned 7-sphere matte slate-alabaster cloud crown via metaballs."""
    mball = bpy.data.metaballs.new(name + "_mball")
    mball.resolution = 0.018
    mball.render_resolution = 0.018
    mball.threshold = 0.6

    # Offsets in glTF space relative to cloud center (0.24, 1.24, -0.06)
    puffs = [
        (0.00, 0.04, 0.00, 0.175),
        (-0.15, -0.01, 0.02, 0.135),
        (0.16, -0.02, 0.01, 0.140),
        (-0.07, 0.12, -0.02, 0.135),
        (0.08, 0.11, -0.01, 0.130),
        (0.01, -0.03, 0.08, 0.125),
        (0.00, -0.03, -0.07, 0.125),
    ]
    for dx, dy, dz, rad in puffs:
        el = mball.elements.new(type="BALL")
        el.co = g2b(dx, dy, dz)
        el.radius = rad

    mb_obj = bpy.data.objects.new(name + "_tmp_mb", mball)
    bpy.context.collection.objects.link(mb_obj)
    mb_obj.location = g2b(*center_gltf)

    bpy.ops.object.select_all(action="DESELECT")
    mb_obj.select_set(True)
    bpy.context.view_layer.objects.active = mb_obj
    bpy.ops.object.convert(target="MESH")
    cloud_obj = bpy.context.active_object
    cloud_obj.name = name

    # Light decimate to stay smooth and within tri budget (~2,800 tris)
    dec = cloud_obj.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = 0.72
    bpy.ops.object.modifier_apply(modifier=dec.name)

    bm = bmesh.new()
    bm.from_mesh(cloud_obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(cloud_obj.data)
    bm.free()

    for poly in cloud_obj.data.polygons:
        poly.use_smooth = True
    cloud_obj.data.update()
    cloud_obj.select_set(False)
    return cloud_obj


def build_relic_aircast(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()
    ti_placeholder = bpy.data.materials.new("__TI_AIRCAST__")
    cyan_trim = create_s4_emissive_trim_material("AircastCyanTrim", "#38BDF8", strength=2.3, base_hex="#1887C2")
    brushed_silver = create_s4_metal_material("AircastBrushedSilver", "#8E99A2", metallic=0.88, roughness=0.26)
    cloud_matte = create_s4_metal_material("AircastCloudAlabaster", "#CFD6DC", metallic=0.05, roughness=0.62)
    solar_silicon = create_s4_metal_material("AircastSolarSilicon", "#12243B", metallic=0.45, roughness=0.22)

    # 1. Plinth_Base (Y: 0.00 -> 0.28, r=0.68) + rear cloud support strut
    bm_plinth = bmesh.new()
    _add_prism_ring_to_bm(
        bm_plinth,
        profile_rz=[
            (0.68, 0.00),
            (0.68, 0.05),
            (0.65, 0.08),
            (0.63, 0.18),
            (0.57, 0.18),
            (0.57, 0.215),
            (0.61, 0.22),
            (0.58, 0.28),
        ],
        n_seg=24,
        phase_offset=math.pi / 24.0,
        material_index=0,
    )
    # Rear sculpted pylon anchoring Cloud_Crown at (0.24, 1.24, -0.06) so nothing floats
    _add_cylinder_to_bm(
        bm_plinth, 0.038, 0.028, 0.88, segments=24, center_blender=tuple(g2b(0.24, 0.70, -0.14)), rot_euler=(math.radians(5.0), 0.0, 0.0), material_index=0
    )
    _add_cylinder_to_bm(
        bm_plinth, 0.058, 0.044, 0.06, segments=24, center_blender=tuple(g2b(0.24, 0.30, -0.18)), material_index=0
    )
    plinth_base = _new_mesh_obj("Plinth_Base", bm_plinth, smooth=True)
    _assign_materials_to_obj(plinth_base, [ti_placeholder])
    _apply_bevel_and_weighted_normal(plinth_base, bevel_width=0.007, bevel_segments=2, use_bevel=True)

    # 2. Plinth_Accent (cool cyan perimeter ring)
    bm_accent = bmesh.new()
    _add_octa_strip_to_bm(bm_accent, r_in=0.575, r_out=0.612, z_bot=0.184, z_top=0.211, n_seg=24, phase_offset=math.pi / 24.0, material_index=0)
    plinth_accent = _new_mesh_obj("Plinth_Accent", bm_accent, smooth=True)
    _assign_materials_to_obj(plinth_accent, [cyan_trim])
    _apply_bevel_and_weighted_normal(plinth_accent, use_bevel=False)

    # 3. Globe_Socket at glTF (0.06, 0.28, 0.0)
    bm_sock = bmesh.new()
    _add_chamfered_ring_to_bm(bm_sock, r_in=0.175, r_out=0.245, thickness=0.05, chamfer=0.009, n_seg=48, center_blender=(0.0, 0.0, 0.025), material_index=0)
    _add_cylinder_to_bm(bm_sock, 0.185, 0.165, 0.024, segments=48, center_blender=(0.0, 0.0, 0.012), material_index=0)
    _add_chamfered_ring_to_bm(bm_sock, r_in=0.165, r_out=0.185, thickness=0.014, chamfer=0.003, n_seg=48, center_blender=(0.0, 0.0, 0.042), material_index=1)
    globe_socket = _new_mesh_obj("Globe_Socket", bm_sock, smooth=True, location_gltf=(0.06, 0.28, 0.0))
    _assign_materials_to_obj(globe_socket, [ti_placeholder, cyan_trim])
    _apply_bevel_and_weighted_normal(globe_socket, use_bevel=False)

    # 4. Weather_Mast on left at (x=-0.46, z=0.05, Y: 0.26 -> 1.38)
    mast_base_gltf = (-0.46, 0.26, 0.05)
    bm_mast = bmesh.new()
    # Stepped base collar + main mast shaft + mid flange + top bearing housing
    _add_cylinder_to_bm(bm_mast, 0.065, 0.052, 0.08, segments=28, center_blender=(0.0, 0.0, 0.04), material_index=0)
    _add_cylinder_to_bm(bm_mast, 0.028, 0.023, 1.06, segments=28, center_blender=(0.0, 0.0, 0.59), material_index=0)
    _add_chamfered_ring_to_bm(bm_mast, 0.024, 0.044, 0.036, 0.006, n_seg=32, center_blender=(0.0, 0.0, 0.60), material_index=0)
    _add_chamfered_ring_to_bm(bm_mast, 0.026, 0.038, 0.014, 0.003, n_seg=32, center_blender=(0.0, 0.0, 1.06), material_index=1)
    _add_cylinder_to_bm(bm_mast, 0.034, 0.026, 0.05, segments=28, center_blender=(0.0, 0.0, 1.10), material_index=2)
    weather_mast = _new_mesh_obj("Weather_Mast", bm_mast, smooth=True, location_gltf=mast_base_gltf)
    _assign_materials_to_obj(weather_mast, [ti_placeholder, cyan_trim, brushed_silver])
    _apply_bevel_and_weighted_normal(weather_mast, use_bevel=False)

    # 5. Anemometer_Rotor with local origin STRICTLY at glTF (-0.46, 1.38, 0.05)
    bm_rotor = bmesh.new()
    _add_cylinder_to_bm(bm_rotor, 0.028, 0.024, 0.08, segments=28, center_blender=(0.0, 0.0, 0.04), material_index=0)
    _add_cylinder_to_bm(bm_rotor, 0.024, 0.010, 0.03, segments=28, center_blender=(0.0, 0.0, 0.095), material_index=1)
    arm_len = 0.165
    for k in range(3):
        ang = 2.0 * math.pi * k / 3.0
        ca, sa = math.cos(ang), math.sin(ang)
        # Radial arm
        _add_cylinder_to_bm(
            bm_rotor,
            0.008,
            0.008,
            arm_len,
            segments=14,
            center_blender=(0.5 * arm_len * ca, 0.5 * arm_len * sa, 0.045),
            rot_euler=(0.0, math.radians(90.0), ang),
            material_index=1,
        )
        # Hemispherical wind cup oriented tangentially
        cup_pos = Vector((arm_len * ca, arm_len * sa, 0.045))
        tangent_ang = ang + math.pi * 0.5
        cup_rot = Euler((math.radians(90.0), 0.0, tangent_ang), "XYZ").to_matrix().to_4x4()
        cup_xform = Matrix.Translation(cup_pos) @ cup_rot
        res = bmesh.ops.create_uvsphere(bm_rotor, u_segments=22, v_segments=14, radius=0.044)
        # Flatten/hollow one hemisphere slightly into a tactile cup silhouette
        for v in res["verts"]:
            if v.co.z > 0.0:
                v.co.z *= -0.35
            v.co = cup_xform @ v.co
            for f in v.link_faces:
                f.material_index = 1
    anemometer_rotor = _new_mesh_obj("Anemometer_Rotor", bm_rotor, smooth=True, location_gltf=(-0.46, 1.38, 0.05))
    _assign_materials_to_obj(anemometer_rotor, [ti_placeholder, brushed_silver])
    _apply_bevel_and_weighted_normal(anemometer_rotor, use_bevel=False)

    # 6. Solar_Panel at glTF (-0.46, 0.86, 0.12)
    bm_solar = bmesh.new()
    tilt = math.radians(-38.0)  # Tilted facing up & forward (+Z in glTF, -Y in Blender)
    # Mounting bracket collar back to mast (mast is at z_gltf=0.05, panel at z_gltf=0.12 -> delta y_b = +0.07)
    _add_box_to_bm(bm_solar, (0.046, 0.09, 0.046), center_blender=(0.0, 0.05, 0.0), material_index=0)
    # Main tilted dark titanium frame
    _add_box_to_bm(bm_solar, (0.26, 0.026, 0.18), center_blender=(0.0, 0.0, 0.0), rot_euler=(tilt, 0.0, 0.0), material_index=0)
    # Dark silicon cell array face slightly proud on front normal
    _add_box_to_bm(bm_solar, (0.225, 0.008, 0.145), center_blender=tuple(Euler((tilt, 0.0, 0.0)).to_matrix() @ Vector((0.0, -0.012, 0.0))), rot_euler=(tilt, 0.0, 0.0), material_index=1)
    # Cyan edge busbar strip
    _add_box_to_bm(bm_solar, (0.228, 0.010, 0.010), center_blender=tuple(Euler((tilt, 0.0, 0.0)).to_matrix() @ Vector((0.0, -0.013, 0.068))), rot_euler=(tilt, 0.0, 0.0), material_index=2)
    solar_panel = _new_mesh_obj("Solar_Panel", bm_solar, smooth=True, location_gltf=(-0.46, 0.86, 0.12))
    _assign_materials_to_obj(solar_panel, [ti_placeholder, solar_silicon, cyan_trim])
    _apply_bevel_and_weighted_normal(solar_panel, bevel_width=0.004, bevel_segments=2, use_bevel=True)

    # 7. Cloud_Crown crowning glTF (0.24, 1.24, -0.06)
    cloud_crown = _create_cloud_crown("Cloud_Crown", (0.24, 1.24, -0.06))
    _assign_materials_to_obj(cloud_crown, [cloud_matte])

    # Anchors
    anchor_globe = _create_empty("Anchor_Globe", (0.06, 0.78, 0.0))
    anchor_pm25 = _create_empty("Anchor_PM25Card", (0.48, 0.56, 0.34))
    anchor_objs = [anchor_globe, anchor_pm25]

    titanium_objs = [plinth_base, globe_socket, weather_mast, anemometer_rotor, solar_panel]
    _bake_titanium_preserving_slots(titanium_objs, ti_placeholder, bake_dir=bake_dir, prefix="aircast", samples=bake_samples)

    all_meshes = [plinth_base, plinth_accent, weather_mast, anemometer_rotor, solar_panel, cloud_crown, globe_socket]
    all_objects = all_meshes + anchor_objs
    metrics = _verify_s4_relic("aircast", all_meshes, anchor_objs)
    return {"name": "aircast", "objects": all_objects, "meshes": all_meshes, "empties": anchor_objs, "metrics": metrics}


# ---------------------------------------------------------------------------
# Relic 3: FraudShield AI (Crimson Ember #E11D48)
# ---------------------------------------------------------------------------

def _heraldic_contour_xy(scale_x: float = 0.38, top_y: float = 0.50, bot_y: float = -0.52, n_side: int = 24) -> list[tuple[float, float]]:
    """
    Generate a clean symmetric heraldic shield 2D contour in glTF (X, Y) centered around (0, 0).
    Total height = top_y - bot_y (~1.02), width = 2 * scale_x (~0.76).
    """
    pts = []
    # Top arched crest from left shoulder (-scale_x, top_y - 0.08) across center (0, top_y) to right shoulder
    for i in range(17):
        t = -1.0 + 2.0 * i / 16.0
        x = t * scale_x
        y = top_y - 0.075 * (t * t)
        pts.append((x, y))

    # Right flank tapering smoothly down to pointed bottom tip (0, bot_y)
    for i in range(1, n_side + 1):
        u = i / n_side
        # Smooth heraldic curve: wide upper body, accelerating taper to bottom point
        x = scale_x * (1.0 - (u ** 1.65))
        y = (top_y - 0.075) * (1.0 - u) + bot_y * u
        pts.append((x, y))

    # Left flank back up from bottom tip
    for i in range(n_side - 1, 0, -1):
        u = i / n_side
        x = -scale_x * (1.0 - (u ** 1.65))
        y = (top_y - 0.075) * (1.0 - u) + bot_y * u
        pts.append((x, y))

    return pts


def _extrude_contour_plate(
    bm: bmesh.types.BMesh,
    pts_xy: list[tuple[float, float]],
    z_front_gltf: float,
    z_back_gltf: float,
    taper_back: float = 0.92,
    material_index: int = 0,
):
    """Add a closed faceted shield plate extruded along glTF Z (Blender -Y)."""
    n = len(pts_xy)
    front_ring = [bm.verts.new(g2b(x, y, z_front_gltf)) for x, y in pts_xy]
    back_ring = [bm.verts.new(g2b(x * taper_back, y * taper_back, z_back_gltf)) for x, y in pts_xy]

    for i in range(n):
        ni = (i + 1) % n
        f = bm.faces.new((front_ring[i], back_ring[i], back_ring[ni], front_ring[ni]))
        f.material_index = material_index

    fc = bm.verts.new(g2b(0.0, 0.0, z_front_gltf))
    bc = bm.verts.new(g2b(0.0, 0.0, z_back_gltf))
    for i in range(n):
        ni = (i + 1) % n
        ff = bm.faces.new((fc, front_ring[i], front_ring[ni]))
        ff.material_index = material_index
        fb = bm.faces.new((bc, back_ring[ni], back_ring[i]))
        fb.material_index = material_index


def _add_contour_bezel_to_bm(
    bm: bmesh.types.BMesh,
    pts_outer: list[tuple[float, float]],
    inner_scale: float,
    z_front_gltf: float,
    z_back_gltf: float,
    material_index: int = 0,
):
    """Create a closed 3D heraldic perimeter bezel frame with chamfered inner/outer walls."""
    n = len(pts_outer)
    pts_inner = [(x * inner_scale, y * inner_scale) for x, y in pts_outer]

    # 4 loops: outer_front, outer_back, inner_back, inner_front
    of_v = [bm.verts.new(g2b(x, y, z_front_gltf)) for x, y in pts_outer]
    ob_v = [bm.verts.new(g2b(x, y, z_back_gltf)) for x, y in pts_outer]
    ib_v = [bm.verts.new(g2b(x, y, z_back_gltf)) for x, y in pts_inner]
    if_v = [bm.verts.new(g2b(x, y, z_front_gltf)) for x, y in pts_inner]

    loops = (of_v, ob_v, ib_v, if_v)
    for k in range(4):
        r0 = loops[k]
        r1 = loops[(k + 1) % 4]
        for i in range(n):
            ni = (i + 1) % n
            f = bm.faces.new((r0[i], r1[i], r1[ni], r0[ni]))
            f.material_index = material_index


def build_relic_fraudshield(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()
    ti_placeholder = bpy.data.materials.new("__TI_FRAUDSHIELD__")
    crimson_trim = create_s4_emissive_trim_material("FraudCrimsonTrim", "#E11D48", strength=2.4, base_hex="#A31434")
    gunmetal_bezel = create_s4_metal_material("FraudGunmetalRim", "#171B1E", metallic=0.80, roughness=0.26)
    brushed_silver = create_s4_metal_material("FraudBrushedSilver", "#919CA6", metallic=0.88, roughness=0.28)

    # 1. Plinth_Base (Y: 0.00 -> 0.32, r=0.70) + central stanchion cradle up to shield lower tip
    bm_plinth = bmesh.new()
    _add_prism_ring_to_bm(
        bm_plinth,
        profile_rz=[
            (0.70, 0.00),
            (0.70, 0.06),
            (0.66, 0.09),
            (0.64, 0.20),
            (0.58, 0.20),
            (0.58, 0.24),
            (0.61, 0.25),
            (0.57, 0.32),
        ],
        n_seg=16,
        phase_offset=math.pi / 16.0,
        material_index=0,
    )
    # Central pedestal stanchion cradling the shield spine (Y: 0.31 -> 0.62)
    _add_box_to_bm(bm_plinth, (0.16, 0.14, 0.24), center_blender=tuple(g2b(0.0, 0.42, -0.02)), material_index=0)
    plinth_base = _new_mesh_obj("Plinth_Base", bm_plinth, smooth=True)
    _assign_materials_to_obj(plinth_base, [ti_placeholder])
    _apply_bevel_and_weighted_normal(plinth_base, bevel_width=0.008, bevel_segments=2, use_bevel=True)

    # 2. Plinth_Accent (crimson perimeter strip)
    bm_accent = bmesh.new()
    _add_octa_strip_to_bm(bm_accent, r_in=0.585, r_out=0.618, z_bot=0.205, z_top=0.235, n_seg=16, phase_offset=math.pi / 16.0, material_index=0)
    _add_box_to_bm(bm_accent, (0.166, 0.016, 0.018), center_blender=tuple(g2b(0.0, 0.35, 0.048)), material_index=0)
    plinth_accent = _new_mesh_obj("Plinth_Accent", bm_accent, smooth=True)
    _assign_materials_to_obj(plinth_accent, [crimson_trim])
    _apply_bevel_and_weighted_normal(plinth_accent, use_bevel=False)

    # 3. Shield_Body centered at glTF (0, 0.94, 0), height ~1.08 (0.40..1.48), width ~0.76, thickness ~0.16
    shield_center = (0.0, 0.94, 0.0)
    pts_body = _heraldic_contour_xy(scale_x=0.38, top_y=0.54, bot_y=-0.52, n_side=32)
    bm_body = bmesh.new()
    _extrude_contour_plate(bm_body, pts_body, z_front_gltf=0.068, z_back_gltf=-0.082, taper_back=0.88, material_index=0)
    # Rear spine ridge for sculptural architectural back silhouette
    _add_box_to_bm(bm_body, (0.09, 0.06, 0.72), center_blender=tuple(g2b(0.0, 0.04, -0.075)), material_index=0)
    shield_body = _new_mesh_obj("Shield_Body", bm_body, smooth=True, location_gltf=shield_center)
    _assign_materials_to_obj(shield_body, [ti_placeholder])
    _apply_bevel_and_weighted_normal(shield_body, bevel_width=0.008, bevel_segments=3, use_bevel=True)

    # 4. Shield_Rim (dark gunmetal bezel framing recessed face)
    bm_rim = bmesh.new()
    _add_contour_bezel_to_bm(bm_rim, pts_body, inner_scale=0.86, z_front_gltf=0.092, z_back_gltf=0.055, material_index=0)
    shield_rim = _new_mesh_obj("Shield_Rim", bm_rim, smooth=True, location_gltf=shield_center)
    _assign_materials_to_obj(shield_rim, [gunmetal_bezel])
    _apply_bevel_and_weighted_normal(shield_rim, bevel_width=0.005, bevel_segments=3, use_bevel=True)

    # 5. Shield_Face (recessed planar +Z-facing plate at z_gltf=0.075 + crimson inner groove)
    bm_face = bmesh.new()
    pts_face = [(x * 0.855, y * 0.855) for x, y in pts_body]
    _extrude_contour_plate(bm_face, pts_face, z_front_gltf=0.075, z_back_gltf=0.055, taper_back=1.0, material_index=0)
    # Crimson inner groove inset cleanly around Shield_Face perimeter
    _add_contour_bezel_to_bm(bm_face, pts_face, inner_scale=0.955, z_front_gltf=0.078, z_back_gltf=0.068, material_index=1)
    shield_face = _new_mesh_obj("Shield_Face", bm_face, smooth=True, location_gltf=shield_center)
    _assign_materials_to_obj(shield_face, [ti_placeholder, crimson_trim])
    _apply_bevel_and_weighted_normal(shield_face, bevel_width=0.003, bevel_segments=1, use_bevel=False)

    # 6. Hardware_Stack at glTF (-0.42, 0.32, 0.12) — 3 stacked compute blades with crimson LED slits
    bm_hw = bmesh.new()
    for i in range(3):
        yb_local = i * 0.048 + 0.020
        _add_box_to_bm(bm_hw, (0.20, 0.16, 0.036), center_blender=(0.0, 0.0, yb_local), material_index=0)
        _add_box_to_bm(bm_hw, (0.045, 0.012, 0.010), center_blender=(0.055, -0.079, yb_local), material_index=1)
    hardware_stack = _new_mesh_obj("Hardware_Stack", bm_hw, smooth=True, location_gltf=(-0.42, 0.32, 0.12))
    _assign_materials_to_obj(hardware_stack, [ti_placeholder, crimson_trim])
    _apply_bevel_and_weighted_normal(hardware_stack, bevel_width=0.004, bevel_segments=2, use_bevel=True)

    # 7. Ledger_Stack at glTF (0.42, 0.32, 0.10) — 4 staggered cryptographic ledger plates
    bm_lg = bmesh.new()
    for i in range(4):
        yb_local = i * 0.036 + 0.016
        yaw = math.radians((i - 1.5) * 8.0)
        mat_i = 2 if i % 2 == 1 else 0
        _add_box_to_bm(bm_lg, (0.17, 0.15, 0.026), center_blender=(0.0, 0.0, yb_local), rot_euler=(0.0, 0.0, yaw), material_index=mat_i)
        _add_box_to_bm(bm_lg, (0.14, 0.012, 0.008), center_blender=(0.0, -0.072, yb_local), rot_euler=(0.0, 0.0, yaw), material_index=1)
    ledger_stack = _new_mesh_obj("Ledger_Stack", bm_lg, smooth=True, location_gltf=(0.42, 0.32, 0.10))
    _assign_materials_to_obj(ledger_stack, [ti_placeholder, crimson_trim, brushed_silver])
    _apply_bevel_and_weighted_normal(ledger_stack, bevel_width=0.003, bevel_segments=2, use_bevel=True)

    # Anchors
    anchor_fp = _create_empty("Anchor_Fingerprint", (0.0, 0.94, 0.095))
    anchor_orbit = _create_empty("Anchor_OrbitCenter", (0.0, 0.98, 0.0))
    anchor_objs = [anchor_fp, anchor_orbit]

    titanium_objs = [plinth_base, shield_body, shield_face, hardware_stack, ledger_stack]
    _bake_titanium_preserving_slots(titanium_objs, ti_placeholder, bake_dir=bake_dir, prefix="fraudshield", samples=bake_samples)

    all_meshes = [plinth_base, plinth_accent, shield_body, shield_rim, shield_face, hardware_stack, ledger_stack]
    all_objects = all_meshes + anchor_objs
    metrics = _verify_s4_relic("fraudshield", all_meshes, anchor_objs)
    return {"name": "fraudshield", "objects": all_objects, "meshes": all_meshes, "empties": anchor_objs, "metrics": metrics}


# ---------------------------------------------------------------------------
# Relic 4: Helpdesk Backend (Warm Amber #F59E0B)
# ---------------------------------------------------------------------------

def _add_swept_tube_to_bm(
    bm: bmesh.types.BMesh,
    path_pts_gltf: list[tuple[float, float, float]],
    radii: list[tuple[float, float]],
    n_ring: int = 16,
    material_index: int = 0,
):
    """Sweep an elliptical cross-section along a smooth glTF-space path."""
    pts = [g2b(*p) for p in path_pts_gltf]
    rings = []
    n_pts = len(pts)
    for idx, p in enumerate(pts):
        if idx == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif idx == n_pts - 1:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[idx + 1] - pts[idx - 1]).normalized()

        # Stable frame: prefer Y_blender (depth) as side axis
        ref = Vector((0.0, 1.0, 0.0))
        if abs(tan.dot(ref)) > 0.92:
            ref = Vector((1.0, 0.0, 0.0))
        side_b = tan.cross(ref).normalized()
        norm_a = side_b.cross(tan).normalized()

        ra, rb = radii[idx]
        ring = []
        for k in range(n_ring):
            a = 2.0 * math.pi * k / n_ring
            offset = norm_a * (ra * math.cos(a)) + side_b * (rb * math.sin(a))
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for idx in range(n_pts - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        for k in range(n_ring):
            nk = (k + 1) % n_ring
            f = bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
            f.material_index = material_index

    for end_ring, flip in ((rings[0], True), (rings[-1], False)):
        c_pos = sum((v.co for v in end_ring), Vector()) / n_ring
        vc = bm.verts.new(c_pos)
        for k in range(n_ring):
            nk = (k + 1) % n_ring
            verts = (vc, end_ring[nk], end_ring[k]) if flip else (vc, end_ring[k], end_ring[nk])
            f = bm.faces.new(verts)
            f.material_index = material_index


def build_relic_helpdesk(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()
    ti_placeholder = bpy.data.materials.new("__TI_HELPDESK__")
    amber_trim = create_s4_emissive_trim_material("HelpdeskAmberTrim", "#F59E0B", strength=2.3, base_hex="#C47808")
    amber_gold = create_s4_metal_material("HelpdeskAmberGold", "#D9822B", metallic=0.82, roughness=0.30)
    gunmetal_pad = create_s4_metal_material("HelpdeskGunmetalPad", "#171B1E", metallic=0.25, roughness=0.58)

    # 1. Plinth_Base (Y: 0.00 -> 0.30, r=0.70) + central riser block (Y: 0.30 -> 0.42) cradling Core_Cube
    bm_plinth = bmesh.new()
    _add_prism_ring_to_bm(
        bm_plinth,
        profile_rz=[
            (0.70, 0.00),
            (0.70, 0.055),
            (0.66, 0.085),
            (0.64, 0.19),
            (0.58, 0.19),
            (0.58, 0.225),
            (0.61, 0.235),
            (0.58, 0.30),
        ],
        n_seg=8,
        phase_offset=math.pi / 8.0,
        material_index=0,
    )
    # Riser pedestal directly beneath Core_Cube at (-0.04, 0.30..0.42, 0.0)
    _add_box_to_bm(bm_plinth, (0.34, 0.32, 0.13), center_blender=tuple(g2b(-0.04, 0.36, 0.0)), material_index=0)
    plinth_base = _new_mesh_obj("Plinth_Base", bm_plinth, smooth=True)
    _assign_materials_to_obj(plinth_base, [ti_placeholder])
    _apply_bevel_and_weighted_normal(plinth_base, bevel_width=0.008, bevel_segments=2, use_bevel=True)

    # 2. Plinth_Accent (amber corner light trims + riser collar trim)
    bm_accent = bmesh.new()
    _add_octa_strip_to_bm(bm_accent, r_in=0.585, r_out=0.618, z_bot=0.194, z_top=0.221, n_seg=8, material_index=0)
    _add_box_to_bm(bm_accent, (0.352, 0.332, 0.014), center_blender=tuple(g2b(-0.04, 0.33, 0.0)), material_index=0)
    plinth_accent = _new_mesh_obj("Plinth_Accent", bm_accent, smooth=True)
    _assign_materials_to_obj(plinth_accent, [amber_trim])
    _apply_bevel_and_weighted_normal(plinth_accent, use_bevel=False)

    # 3. Core_Cube at glTF (-0.04, 0.64, 0.0), dimensions 0.46 x 0.46 x 0.42 (X, Y, Z)
    cube_center = (-0.04, 0.64, 0.0)
    bm_cube = bmesh.new()
    # Main brushed amber-gold body (Blender X=0.46, Y=0.42, Z=0.46)
    _add_box_to_bm(bm_cube, (0.46, 0.42, 0.46), center_blender=(0.0, 0.0, 0.0), material_index=0)
    # Recessed dark titanium front face panel at z_gltf = +0.205 (y_blender = -0.205)
    _add_box_to_bm(bm_cube, (0.34, 0.016, 0.34), center_blender=(0.0, -0.205, 0.0), material_index=1)
    # Warm amber emissive front bezel rim framing the front face
    _add_box_to_bm(bm_cube, (0.37, 0.012, 0.014), center_blender=(0.0, -0.209, 0.175), material_index=2)
    _add_box_to_bm(bm_cube, (0.37, 0.012, 0.014), center_blender=(0.0, -0.209, -0.175), material_index=2)
    _add_box_to_bm(bm_cube, (0.014, 0.012, 0.36), center_blender=(-0.175, -0.209, 0.0), material_index=2)
    _add_box_to_bm(bm_cube, (0.014, 0.012, 0.36), center_blender=(0.175, -0.209, 0.0), material_index=2)
    core_cube = _new_mesh_obj("Core_Cube", bm_cube, smooth=True, location_gltf=cube_center)
    _assign_materials_to_obj(core_cube, [amber_gold, ti_placeholder, amber_trim])
    _apply_bevel_and_weighted_normal(core_cube, bevel_width=0.016, bevel_segments=2, use_bevel=True)

    # 4. Headphones_Assembly hugging Core_Cube flanks with outer crest reaching Y~1.48, inner cushion ~1.24
    bm_hp = bmesh.new()
    # Swept headband arch centered around x = -0.04
    arch_pts = []
    arch_rads = []
    n_arch = 32
    for i in range(n_arch + 1):
        t = i / n_arch
        ang = math.radians(176.0 - 172.0 * t)  # left to right over top
        rx = 0.305
        ry = 0.62 if t in (0.0, 1.0) else 0.56
        # Keep inner arch crest around Y=1.24..1.28 and outer sculpted band up to ~1.46
        x = -0.04 + rx * math.cos(ang)
        y = 0.84 + 0.50 * math.sin(ang)  # at sin=1 -> y=1.34 center, + half_thick 0.12 = 1.46 top!
        z = 0.0
        arch_pts.append((x, y, z))
        # Thicker padded crown at top, sleeker toward yokes
        crown_weight = math.sin(math.pi * t) ** 0.7
        ra = 0.045 + 0.065 * crown_weight  # vertical/radial thickness -> outer Y reaches ~1.46, inner Y ~ 1.24
        rb = 0.075 + 0.035 * crown_weight  # depth along Z
        arch_rads.append((ra, rb))
    _add_swept_tube_to_bm(bm_hp, arch_pts, arch_rads, n_ring=24, material_index=0)

    # Vertical yoke struts & over-ear cups hugging Core_Cube flanks (x = -0.04 ± 0.275)
    for sx in (-1.0, 1.0):
        cup_x = -0.04 + sx * 0.275
        # Yoke fork connecting arch end (y~0.84, x~-0.04±0.305) down to earcup center (y=0.64)
        _add_box_to_bm(bm_hp, (0.032, 0.044, 0.22), center_blender=tuple(g2b(-0.04 + sx * 0.305, 0.75, 0.0)), material_index=0)
        # Earcup outer titanium shell
        _add_cylinder_to_bm(
            bm_hp,
            0.145,
            0.125,
            0.065,
            segments=28,
            center_blender=tuple(g2b(cup_x + sx * 0.032, 0.64, 0.0)),
            rot_euler=(0.0, math.radians(90.0), 0.0),
            material_index=0,
        )
        # Soft dark earpad cushion pressing against Core_Cube flank
        _add_chamfered_ring_to_bm(
            bm_hp,
            r_in=0.065,
            r_out=0.148,
            thickness=0.042,
            chamfer=0.014,
            n_seg=28,
            center_blender=tuple(g2b(cup_x - sx * 0.010, 0.64, 0.0)),
            rot_euler=(0.0, math.radians(90.0), 0.0),
            material_index=1,
        )
        # Amber status ring on outer earcup face
        _add_chamfered_ring_to_bm(
            bm_hp,
            r_in=0.088,
            r_out=0.104,
            thickness=0.012,
            chamfer=0.003,
            n_seg=28,
            center_blender=tuple(g2b(cup_x + sx * 0.064, 0.64, 0.0)),
            rot_euler=(0.0, math.radians(90.0), 0.0),
            material_index=2,
        )

    # Curved boom microphone sweeping from left earcup (-0.34, 0.59, 0.04) forward & inward
    boom_pts = [
        (-0.34, 0.58, 0.03),
        (-0.35, 0.53, 0.14),
        (-0.30, 0.49, 0.24),
        (-0.20, 0.48, 0.29),
        (-0.12, 0.49, 0.30),
    ]
    boom_rads = [(0.012, 0.012), (0.010, 0.010), (0.009, 0.009), (0.011, 0.011), (0.016, 0.016)]
    _add_swept_tube_to_bm(bm_hp, boom_pts, boom_rads, n_ring=12, material_index=0)

    headphones = _new_mesh_obj("Headphones_Assembly", bm_hp, smooth=True)
    _assign_materials_to_obj(headphones, [ti_placeholder, gunmetal_pad, amber_trim])
    _apply_bevel_and_weighted_normal(headphones, bevel_width=0.004, bevel_segments=1, use_bevel=False)

    # 5. Service_Bell lathe-turned at glTF (0.38, 0.30, 0.24)
    bm_bell = bmesh.new()
    bell_prof = [
        (0.135, 0.000),
        (0.135, 0.018),
        (0.122, 0.024),
        (0.120, 0.042),
        (0.105, 0.075),
        (0.072, 0.102),
        (0.035, 0.115),
        (0.014, 0.118),
        (0.014, 0.135),
        (0.024, 0.138),
        (0.022, 0.148),
        (0.004, 0.150),
    ]
    _add_prism_ring_to_bm(bm_bell, bell_prof, n_seg=32, phase_offset=0.0, material_index=0)
    # Dark titanium base ring under bell dome
    _add_chamfered_ring_to_bm(bm_bell, 0.122, 0.140, 0.020, 0.004, n_seg=32, center_blender=(0.0, 0.0, 0.010), material_index=1)
    service_bell = _new_mesh_obj("Service_Bell", bm_bell, smooth=True, location_gltf=(0.38, 0.30, 0.24))
    _assign_materials_to_obj(service_bell, [amber_gold, ti_placeholder])
    _apply_bevel_and_weighted_normal(service_bell, use_bevel=False)

    # 6. Ticket_Stack fanned at glTF (-0.36, 0.30, 0.22)
    bm_tickets = bmesh.new()
    # Machined tray cradle base flush on plinth
    _add_box_to_bm(bm_tickets, (0.20, 0.16, 0.026), center_blender=(0.0, 0.0, 0.013), material_index=0)
    for k in range(5):
        t = k - 2
        yaw = math.radians(t * 7.5)
        pitch = math.radians(-18.0 + k * 2.5)
        cx_t = t * 0.012
        cy_t = -t * 0.010
        cz_t = 0.085 + k * 0.008
        _add_box_to_bm(
            bm_tickets,
            (0.15, 0.016, 0.12),
            center_blender=(cx_t, cy_t, cz_t),
            rot_euler=(pitch, 0.0, yaw),
            material_index=0,
        )
        # Subtle amber edge stripe on top of each ticket card
        top_off = Euler((pitch, 0.0, yaw), "XYZ").to_matrix() @ Vector((0.0, -0.002, 0.056))
        _add_box_to_bm(
            bm_tickets,
            (0.135, 0.018, 0.012),
            center_blender=(cx_t + top_off.x, cy_t + top_off.y, cz_t + top_off.z),
            rot_euler=(pitch, 0.0, yaw),
            material_index=1,
        )
    ticket_stack = _new_mesh_obj("Ticket_Stack", bm_tickets, smooth=True, location_gltf=(-0.36, 0.30, 0.22))
    _assign_materials_to_obj(ticket_stack, [ti_placeholder, amber_trim])
    _apply_bevel_and_weighted_normal(ticket_stack, bevel_width=0.003, bevel_segments=2, use_bevel=True)

    # Anchors
    anchor_headset = _create_empty("Anchor_HeadsetIcon", (-0.04, 0.64, 0.225))
    anchor_workflow = _create_empty("Anchor_WorkflowCard", (0.58, 0.86, 0.18))
    anchor_objs = [anchor_headset, anchor_workflow]

    titanium_objs = [plinth_base, core_cube, headphones, service_bell, ticket_stack]
    _bake_titanium_preserving_slots(titanium_objs, ti_placeholder, bake_dir=bake_dir, prefix="helpdesk", samples=bake_samples)

    all_meshes = [plinth_base, plinth_accent, core_cube, headphones, service_bell, ticket_stack]
    all_objects = all_meshes + anchor_objs
    metrics = _verify_s4_relic("helpdesk", all_meshes, anchor_objs)
    return {"name": "helpdesk", "objects": all_objects, "meshes": all_meshes, "empties": anchor_objs, "metrics": metrics}


# ---------------------------------------------------------------------------
# Verification, Export & Dark Studio Turntable Preview
# ---------------------------------------------------------------------------

def _verify_s4_relic(name: str, meshes: list[bpy.types.Object], empties: list[bpy.types.Object]) -> dict:
    """Verify node names, glTF Y-up bounding box (plinth at Y=0, height 1.45-1.65), and tri budget."""
    bpy.context.view_layer.update()

    mesh_names = {o.name for o in meshes}
    empty_names = {o.name for o in empties}
    req_meshes = set(EXPECTED_NODES[name]["meshes"])
    req_empties = set(EXPECTED_NODES[name]["empties"])
    assert mesh_names == req_meshes, f"{name} mesh mismatch: got {mesh_names}, expected {req_meshes}"
    assert empty_names == req_empties, f"{name} empty mismatch: got {empty_names}, expected {req_empties}"

    min_c = Vector((1e9, 1e9, 1e9))
    max_c = Vector((-1e9, -1e9, -1e9))
    total_tris = 0

    for obj in meshes:
        tris = sum(max(len(p.vertices) - 2, 0) for p in obj.data.polygons)
        total_tris += tris
        mat = obj.matrix_world
        for v in obj.data.vertices:
            wc = mat @ v.co
            min_c.x = min(min_c.x, wc.x)
            min_c.y = min(min_c.y, wc.y)
            min_c.z = min(min_c.z, wc.z)
            max_c.x = max(max_c.x, wc.x)
            max_c.y = max(max_c.y, wc.y)
            max_c.z = max(max_c.z, wc.z)

    # Convert Blender bounds to glTF Y-up bounds
    gltf_min = b2g(min_c.x, max_c.y, min_c.z)
    gltf_max = b2g(max_c.x, min_c.y, max_c.z)
    height = gltf_max.y - gltf_min.y
    print(
        f"[s4:{name}] tris={total_tris}, "
        f"gltf_X=[{gltf_min.x:.3f},{gltf_max.x:.3f}], "
        f"gltf_Y=[{gltf_min.y:.4f},{gltf_max.y:.4f}] (h={height:.3f}), "
        f"gltf_Z=[{gltf_min.z:.3f},{gltf_max.z:.3f}]"
    )
    for o in meshes:
        t = sum(max(len(p.vertices) - 2, 0) for p in o.data.polygons)
        print(f"   mesh {o.name}: {t} tris, origin_gltf={tuple(round(c, 4) for c in b2g(*o.location))}")
    for e in empties:
        print(f"   empty {e.name}: pos_gltf={tuple(round(c, 4) for c in b2g(*e.location))}")

    assert 7000 <= total_tris <= 15000, f"{name} tri count {total_tris} outside 7000-15000"
    assert abs(gltf_min.y) <= 0.005, f"{name} bottom gltf_y_min={gltf_min.y:.4f} not resting flush at 0.0"
    assert 1.45 <= height <= 1.65, f"{name} height={height:.3f} outside 1.45-1.65"

    return {"tris": total_tris, "height": height, "gltf_min": gltf_min, "gltf_max": gltf_max}


def export_relic_glb(objects: list[bpy.types.Object], meshes: list[bpy.types.Object], out_path: str):
    """Export articulated relic GLB preserving Mesh nodes, EMPTY Anchor_* nodes, pivots, and materials."""
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_materials="EXPORT",
        export_yup=True,
        export_normals=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[export] Wrote {out_path} ({size_kb:.1f} KB)")


def _setup_dark_studio_rig(samples: int = 48):
    """Dark studio turntable rig tuned for dark anodized titanium hardware & emissive accents."""
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.35

    world = bpy.data.worlds.new("S4StudioWorld")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba("#121518")
        bg.inputs["Strength"].default_value = 0.55

    def add_area(name: str, loc_gltf: tuple[float, float, float], target_gltf: tuple[float, float, float], energy: float, size: float, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = g2b(*loc_gltf)
        direction = g2b(*target_gltf) - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    target = (0.0, 0.78, 0.0)
    add_area("Key45Warm", (2.6, 2.3, 2.8), target, 290.0, 2.4, (1.0, 0.96, 0.90))
    add_area("FillFrontLeft", (-2.2, 2.2, 2.6), target, 170.0, 3.4, (0.90, 0.95, 1.0))
    add_area("RimBackLeft", (-2.4, 2.1, -2.5), target, 340.0, 1.8, (0.96, 0.98, 1.0))
    add_area("RimLowRight", (2.2, 1.0, -2.2), target, 180.0, 2.0, (0.92, 0.96, 1.0))

    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=3.2, fill_type="NGON", location=(0.0, 0.0, -0.001))
    plinth = bpy.context.active_object
    plinth.name = "_PreviewFloor"
    p_mat = bpy.data.materials.new("_PreviewFloorMat")
    if not p_mat.node_tree:
        p_mat.use_nodes = True
    bsdf = p_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba("#111417")
        bsdf.inputs["Roughness"].default_value = 0.85
    plinth.data.materials.append(p_mat)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj, plinth


def render_relic_preview(relic_name: str, render_dir: str, samples: int = 48):
    os.makedirs(render_dir, exist_ok=True)
    scene, cam, floor = _setup_dark_studio_rig(samples=samples)

    # Elevated 3/4 front hero camera in glTF space looking at center (0, 0.78, 0)
    cam.location = g2b(1.55, 1.38, 2.85)
    direction = g2b(0.0, 0.78, 0.0) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = os.path.join(render_dir, f"s4_relic_{relic_name}.png")
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"[preview] Rendered {out_png}")

    bpy.data.objects.remove(floor, do_unlink=True)


BUILDERS = {
    "aegis": build_relic_aegis,
    "aircast": build_relic_aircast,
    "fraudshield": build_relic_fraudshield,
    "helpdesk": build_relic_helpdesk,
}


def main():
    args = parse_args()
    targets = ALL_RELIC_NAMES if args.relic == "all" else (args.relic,)

    for name in targets:
        print(f"\n=== Stage 4 Building relic: {name} ===")
        relic = BUILDERS[name](bake_dir=args.bake_dir, bake_samples=args.bake_samples)

        if args.mode in ("export", "build-all"):
            raw_glb = os.path.join(args.raw_dir, f"relic-{name}-raw.glb")
            export_relic_glb(relic["objects"], relic["meshes"], raw_glb)

        if args.mode in ("preview", "build-all"):
            render_relic_preview(name, render_dir=args.render_dir, samples=args.render_samples)


if __name__ == "__main__":
    main()
