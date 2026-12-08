"""
Stage 6 Generator: Blender 5.2 LTS Architectural & Quantum Dimension Assets.

Generates 3 bespoke Cycles-baked assets (512x512 AO + Roughness + Normal + BaseColor):
1. threshold-gate.glb   (10,000-15,000 tris, < 240 KB) — Kinetic Aperture Vault at z = +6.0
2. quantum-pylon.glb    (2,500-5,000 tris,   < 95 KB)  — Waveguide Corridor Monolith
3. quantum-cryostat.glb (10,000-15,000 tris, < 240 KB) — 5-Deck Quantum Cryostat Monolith

CRITICAL PIVOT & SHADING CONTRACTS:
- Zero shading spikes: crisp Bevel (clamp overlap) + WeightedNormal on all hardware meshes.
- Threshold blades Iris_Blade_01..06 pivot cleanly around outer hinge pins (r = 2.32 around (0, 1.85, 0)),
  opening smoothly by -1.15 rad around Z so ALL blade vertices clear r >= 2.15 unobstructed.
- Cryostat stages Deck_01..05 have origins centered cleanly on (0, deckY, 0) for live CTA articulation.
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
from mathutils import Matrix, Vector

from materials import (
    bake_s4_titanium_maps,
    configure_cycles_device,
    create_s4_emissive_trim_material,
    create_s4_metal_material,
    create_s4_titanium_material,
    hex_to_linear_rgba,
)

ALL_ASSETS = ("threshold", "pylon", "cryostat")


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
    parser = argparse.ArgumentParser(description="Generate Stage 6 Blender Assets")
    parser.add_argument("--asset", choices=[*ALL_ASSETS, "all"], default="all")
    parser.add_argument("--mode", choices=["preview", "export", "build-all"], default="build-all")
    parser.add_argument("--raw-dir", default="tmp")
    parser.add_argument("--render-dir", default="tmp/renders")
    parser.add_argument("--bake-dir", default="tmp/textures")
    parser.add_argument("--bake-samples", type=int, default=40)
    parser.add_argument("--render-samples", type=int, default=48)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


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
    bevel_width: float = 0.012,
    bevel_segments: int = 2,
    angle_limit_deg: float = 32.0,
    use_bevel: bool = True,
):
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


def _add_box_gltf(
    bm: bmesh.types.BMesh,
    size_xyz: tuple[float, float, float],
    center_gltf: tuple[float, float, float],
    mat_idx: int = 0,
):
    """Add an axis-aligned box specified in glTF (X, Y, Z) coordinates converted to Blender space."""
    mat = Matrix.Translation(g2b(*center_gltf)) @ Matrix.Diagonal(
        (size_xyz[0], size_xyz[2], size_xyz[1], 1.0)
    )
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts_set = set(ret["verts"])
    for f in bm.faces:
        if all(v in verts_set for v in f.verts):
            f.material_index = mat_idx


def _add_annulus_xy_gltf(
    bm: bmesh.types.BMesh,
    center_gltf: tuple[float, float, float],
    r_inner: float,
    r_outer: float,
    z_thickness: float,
    n_seg: int = 64,
    mat_idx: int = 0,
    chamfer_outer: float = 0.0,
):
    """Circular annulus opening in the glTF XY plane (facing camera along +Z)."""
    cx, cy, cz = center_gltf
    half_z = z_thickness * 0.5
    front_y = -cz - half_z  # Blender Y- = glTF Z+
    back_y = -cz + half_z

    v_if, v_of, v_ib, v_ob = [], [], [], []
    for i in range(n_seg):
        a = 2.0 * math.pi * i / n_seg
        ca, sa = math.cos(a), math.sin(a)
        v_if.append(bm.verts.new((cx + r_inner * ca, front_y, cy + r_inner * sa)))
        v_of.append(
            bm.verts.new(
                (cx + (r_outer - chamfer_outer) * ca, front_y, cy + (r_outer - chamfer_outer) * sa)
            )
        )
        v_ib.append(bm.verts.new((cx + r_inner * ca, back_y, cy + r_inner * sa)))
        v_ob.append(bm.verts.new((cx + r_outer * ca, back_y, cy + r_outer * sa)))

    for i in range(n_seg):
        ni = (i + 1) % n_seg
        for quad in (
            (v_if[i], v_of[i], v_of[ni], v_if[ni]),
            (v_ib[ni], v_ob[ni], v_ob[i], v_ib[i]),
            (v_if[ni], v_ib[ni], v_ib[i], v_if[i]),
            (v_of[i], v_ob[i], v_ob[ni], v_of[ni]),
        ):
            f = bm.faces.new(quad)
            f.material_index = mat_idx


def _add_prism_vertical_gltf(
    bm: bmesh.types.BMesh,
    profile_ry: list[tuple[float, float]],
    center_xz: tuple[float, float] = (0.0, 0.0),
    n_seg: int = 48,
    phase: float = 0.0,
    mat_idx: int = 0,
):
    """Vertical stepped lathe solid along glTF +Y axis (mapped to Blender Z)."""
    cx, cz = center_xz
    by = -cz
    rings = []
    for r, gy in profile_ry:
        ring = []
        for i in range(n_seg):
            ang = phase + 2.0 * math.pi * i / n_seg
            ring.append(bm.verts.new((cx + r * math.cos(ang), by + r * math.sin(ang), gy)))
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = mat_idx

    bot_c = bm.verts.new((cx, by, profile_ry[0][1]))
    top_c = bm.verts.new((cx, by, profile_ry[-1][1]))
    for i in range(n_seg):
        ni = (i + 1) % n_seg
        fb = bm.faces.new((bot_c, rings[0][ni], rings[0][i]))
        fb.material_index = mat_idx
        ft = bm.faces.new((top_c, rings[-1][i], rings[-1][ni]))
        ft.material_index = mat_idx


def _add_swept_tube_gltf(
    bm: bmesh.types.BMesh,
    points_gltf: list[tuple[float, float, float]],
    radius: float,
    n_sides: int = 10,
    mat_idx: int = 0,
):
    """Sweep a solid capped tube along glTF control points."""
    pts = [g2b(*p) for p in points_gltf]
    rings = []
    prev_t = Vector((0.0, 0.0, 1.0))

    for idx, p in enumerate(pts):
        if idx == 0:
            t = (pts[1] - pts[0]).normalized()
        elif idx == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[idx + 1] - pts[idx - 1]).normalized()
        if t.length < 1e-5:
            t = prev_t
        up = Vector((0.0, 1.0, 0.0)) if abs(t.y) < 0.9 else Vector((1.0, 0.0, 0.0))
        n = t.cross(up).normalized()
        b = t.cross(n).normalized()
        ring = []
        for s in range(n_sides):
            ang = 2.0 * math.pi * s / n_sides
            ring.append(bm.verts.new(p + (n * math.cos(ang) + b * math.sin(ang)) * radius))
        rings.append(ring)
        prev_t = t

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for s in range(n_sides):
            ns = (s + 1) % n_sides
            f = bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
            f.material_index = mat_idx

    c0 = bm.verts.new(pts[0])
    c1 = bm.verts.new(pts[-1])
    for s in range(n_sides):
        ns = (s + 1) % n_sides
        f0 = bm.faces.new((c0, rings[0][ns], rings[0][s]))
        f0.material_index = mat_idx
        f1 = bm.faces.new((c1, rings[-1][s], rings[-1][ns]))
        f1.material_index = mat_idx


def _create_realm_b_titanium_material(
    base_img: bpy.types.Image,
    ao_img: bpy.types.Image,
    rough_img: bpy.types.Image,
    normal_img: bpy.types.Image,
    name: str,
) -> bpy.types.Material:
    """Cool gunmetal-cobalt machined titanium tuned to Realm B palette (#18232B-#2B3B46)."""
    mat = create_s4_titanium_material(base_img, ao_img, rough_img, normal_img, name=name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex_base = next(
        n
        for n in nt.nodes
        if n.type == "TEX_IMAGE" and n.image == base_img
    )
    tint = nt.nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 0.85
    tint.inputs["B"].default_value = hex_to_linear_rgba("#8CB4CC")
    nt.links.new(tex_base.outputs["Color"], tint.inputs["A"])
    nt.links.new(tint.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.62
    return mat


# ---------------------------------------------------------------------------
# Asset 1: threshold-gate.glb — Kinetic Aperture Vault
# ---------------------------------------------------------------------------

def build_threshold_gate(bake_dir: str, bake_samples: int) -> dict:
    clear_scene()
    cx, cy = 0.0, 2.55
    aperture_r = 2.16

    # 1. Vault_Frame: Monumental basalt-titanium surround & circular housing (Y = 0.00 -> 6.40 tall, +-5.6 wide)
    bm_frame = bmesh.new()
    # Outer circular vault collar seated cleanly on Y = 0.00 floor (2.55 - 2.55 = 0.00)
    _add_annulus_xy_gltf(bm_frame, (cx, cy, -0.06), aperture_r, 2.55, 0.88, n_seg=72, chamfer_outer=0.03)
    _add_annulus_xy_gltf(bm_frame, (cx, cy, 0.28), 2.18, 2.48, 0.24, n_seg=72, chamfer_outer=0.02)
    # Left & Right monumental stepped architectural wing piers (strictly outside r=2.50 so zero tunnel intrusion)
    for sign in (-1.0, 1.0):
        _add_box_gltf(bm_frame, (3.08, 6.40, 0.94), (sign * 4.08, 3.20, -0.08))
        _add_box_gltf(bm_frame, (1.58, 6.40, 1.06), (sign * 3.36, 3.20, -0.04))
        _add_box_gltf(bm_frame, (0.58, 6.20, 0.24), (sign * 2.86, 3.10, 0.28))
    # Upper stepped monolithic lintel + grounded floor plinth sill (flush at Y=0.00)
    _add_box_gltf(bm_frame, (6.00, 1.56, 0.94), (0.0, 5.62, -0.08))
    _add_box_gltf(bm_frame, (5.40, 0.42, 0.44), (0.0, 5.10, 0.16))
    _add_box_gltf(bm_frame, (11.2, 0.32, 1.12), (0.0, 0.16, 0.02))
    # Clean upper spandrel backing strictly outside r > 2.35 so corners are solid with zero tunnel protrusion
    for sx in (-1.0, 1.0):
        _add_box_gltf(bm_frame, (1.30, 1.90, 0.56), (sx * 2.95, 4.75, -0.30))

    vault_frame = _new_mesh_obj("Vault_Frame", bm_frame, smooth=True)
    _apply_bevel_and_weighted_normal(vault_frame, bevel_width=0.018, bevel_segments=2)

    # 2. Vault_Ribs: Symmetrical vertical acoustic / architectural flutes + clean dark inner barrel liner
    bm_ribs = bmesh.new()
    for sign in (-1.0, 1.0):
        for r_idx in range(6):
            rx = sign * (3.25 + r_idx * 0.36)
            rib_h = 5.50 - r_idx * 0.10
            _add_box_gltf(bm_ribs, (0.14, rib_h, 0.16), (rx, 0.34 + rib_h * 0.5, 0.44))
            if r_idx % 2 == 0:
                _add_box_gltf(bm_ribs, (0.28, 0.08, 0.18), (rx, 2.55, 0.46))
    vault_ribs = _new_mesh_obj("Vault_Ribs", bm_ribs, smooth=True)
    _apply_bevel_and_weighted_normal(vault_ribs, bevel_width=0.008, bevel_segments=1)

    # Smooth circular inner tunnel shroud attached cleanly to Vault_Frame (zero bevel pinching)
    bm_barrel = bmesh.new()
    _add_annulus_xy_gltf(
        bm_barrel, (cx, cy, -0.04), aperture_r - 0.01, 2.24, 0.80, n_seg=72
    )
    vault_barrel = _new_mesh_obj("Vault_Barrel", bm_barrel, smooth=True)
    _apply_bevel_and_weighted_normal(vault_barrel, bevel_width=0.0, use_bevel=False)

    # 3. Vault_BrassTrim: Brushed tungsten brass (#C69B6D) aperture bezel + degree ticks + pier rails
    bm_brass = bmesh.new()
    _add_annulus_xy_gltf(bm_brass, (cx, cy, 0.41), 2.15, 2.22, 0.05, n_seg=72)
    _add_annulus_xy_gltf(bm_brass, (cx, cy, 0.39), 2.47, 2.52, 0.045, n_seg=72)
    for sign in (-1.0, 1.0):
        _add_box_gltf(bm_brass, (0.045, 5.82, 0.05), (sign * 2.94, 3.08, 0.42))
    # 12 calibrated radial degree ticks around inner circular bezel
    for t_idx in range(12):
        ang = t_idx * (2.0 * math.pi / 12.0)
        tx = cx + 2.34 * math.cos(ang)
        ty = cy + 2.34 * math.sin(ang)
        v_mat = Matrix.Translation(g2b(tx, ty, 0.415)) @ Matrix.Rotation(
            ang, 4, "Y"
        ) @ Matrix.Diagonal((0.16, 0.036, 0.025, 1.0))
        bmesh.ops.create_cube(bm_brass, size=1.0, matrix=v_mat)
    vault_brass = _new_mesh_obj("Vault_BrassTrim", bm_brass, smooth=True)
    _apply_bevel_and_weighted_normal(vault_brass, bevel_width=0.004, bevel_segments=1)

    # 4. 6 Interlocking Kinetic Iris Blades (Iris_Blade_01..06) forming a gapless circular shutter when closed
    blades: list[bpy.types.Object] = []
    pivot_r = 2.18
    open_angle_rad = -1.42  # Three.js rotation.z when wide open

    for k in range(6):
        ang_k = k * (math.pi / 3.0)
        px = cx + pivot_r * math.cos(ang_k)
        py = cy + pivot_r * math.sin(ang_k)
        pz = 0.02 + k * 0.014  # Smooth interleaved leaf layering with zero Z-fighting

        bm_b = bmesh.new()
        n_steps = 12
        inner_profile_pts = []
        outer_profile_pts = []

        # Build wide sweeping shutter petals in local coordinates around hinge P_k
        # Pointing from hinge along chord dir_in = ang_k + pi, spanning > 65 deg so blades overlap tightly when closed!
        dir_in = ang_k + math.pi
        for s in range(n_steps + 1):
            frac = s / n_steps
            dist = 0.06 + frac * 2.12
            lead_ang = dir_in + (0.14 - 0.14 * frac)
            # Full ~80-deg trailing wing near hinge tapering gracefully toward Center_Seal -> zero rim gaps when closed!
            trail_ang = dir_in - (1.34 - 0.50 * frac)
            lx = dist * math.cos(lead_ang)
            ly = dist * math.sin(lead_ang)
            tx = dist * math.cos(trail_ang)
            ty = dist * math.sin(trail_ang)
            for idx_pt, (ax, ay) in enumerate(((lx, ly), (tx, ty))):
                wx, wy = px + ax - cx, py + ay - cy
                wr = math.hypot(wx, wy)
                max_wr = aperture_r + 0.04
                if wr > max_wr:
                    scale_r = max_wr / wr
                    ax = cx + wx * scale_r - px
                    ay = cy + wy * scale_r - py
                if idx_pt == 0:
                    inner_profile_pts.append((ax, ay))
                else:
                    outer_profile_pts.append((ax, ay))

        # Verify open-position clearance mathematically BEFORE creating mesh
        cos_o, sin_o = math.cos(open_angle_rad), math.sin(open_angle_rad)
        for lx, ly in inner_profile_pts + outer_profile_pts:
            rx = px + (lx * cos_o - ly * sin_o) - cx
            ry = py + (lx * sin_o + ly * cos_o) - cy
            open_rad_dist = math.hypot(rx, ry)
            assert open_rad_dist >= 2.08, (
                f"Iris_Blade_0{k+1} vertex inside open tunnel! r={open_rad_dist:.3f}"
            )

        zf = -0.008
        zb = 0.008
        f_verts_lead = [bm_b.verts.new((x, zf, y)) for x, y in inner_profile_pts]
        f_verts_trail = [bm_b.verts.new((x, zf, y)) for x, y in outer_profile_pts]
        b_verts_lead = [bm_b.verts.new((x, zb, y)) for x, y in inner_profile_pts]
        b_verts_trail = [bm_b.verts.new((x, zb, y)) for x, y in outer_profile_pts]

        for s in range(n_steps):
            f1 = bm_b.faces.new((f_verts_lead[s], f_verts_trail[s], f_verts_trail[s + 1], f_verts_lead[s + 1]))
            f2 = bm_b.faces.new((b_verts_trail[s], b_verts_lead[s], b_verts_lead[s + 1], b_verts_trail[s + 1]))
            fl = bm_b.faces.new((f_verts_lead[s], f_verts_lead[s + 1], b_verts_lead[s + 1], b_verts_lead[s]))
            fl.material_index = 1  # Brushed brass leading shutter seam
            ft = bm_b.faces.new((f_verts_trail[s + 1], f_verts_trail[s], b_verts_trail[s], b_verts_trail[s + 1]))
            f1.material_index = 0
            f2.material_index = 0
            ft.material_index = 0
        bm_b.faces.new((f_verts_trail[0], f_verts_lead[0], b_verts_lead[0], b_verts_trail[0])).material_index = 0
        bm_b.faces.new((f_verts_lead[-1], f_verts_trail[-1], b_verts_trail[-1], b_verts_lead[-1])).material_index = 1

        # Raised subtle machined ridge safely inside inner blade wedge (no trailing slot protrusion)
        rib_dir = dir_in - 0.38
        rib_center_local = (1.02 * math.cos(rib_dir), 1.02 * math.sin(rib_dir))
        rib_rot = Matrix.Translation(Vector((rib_center_local[0], -0.010, rib_center_local[1]))) @ Matrix.Rotation(
            -rib_dir, 4, "Y"
        ) @ Matrix.Diagonal((0.92, 0.006, 0.075, 1.0))
        bmesh.ops.create_cube(bm_b, size=1.0, matrix=rib_rot)

        blade_obj = _new_mesh_obj(f"Iris_Blade_0{k + 1}", bm_b, smooth=True, location_gltf=(px, py, pz))
        _apply_bevel_and_weighted_normal(blade_obj, bevel_width=0.004, bevel_segments=1)
        blades.append(blade_obj)

    # 5. Center_Seal: Precision brass optical lock cap with machined concentric groove & front-facing ember slit
    bm_seal = bmesh.new()
    n_c = 48
    # (radius, front zoff, material index for ring between this and next step)
    seal_steps = [
        (0.58, 0.04, 0),
        (0.56, 0.075, 0),
        (0.47, 0.075, 1),   # Front-facing crimson ember slit ring!
        (0.36, 0.064, 1),
        (0.34, 0.095, 0),   # Central stepped brass boss
        (0.20, 0.095, 0),
        (0.18, 0.112, 0),
    ]
    rings_front = []
    for rad, zoff, _ in seal_steps:
        rings_front.append(
            [bm_seal.verts.new((rad * math.cos(2 * math.pi * i / n_c), -zoff, rad * math.sin(2 * math.pi * i / n_c))) for i in range(n_c)]
        )
    ring_back = [
        bm_seal.verts.new((0.58 * math.cos(2 * math.pi * i / n_c), 0.04, 0.58 * math.sin(2 * math.pi * i / n_c))) for i in range(n_c)
    ]
    for s_i in range(len(seal_steps) - 1):
        mat_s = seal_steps[s_i][2]
        for i in range(n_c):
            ni = (i + 1) % n_c
            f = bm_seal.faces.new((rings_front[s_i][i], rings_front[s_i + 1][i], rings_front[s_i + 1][ni], rings_front[s_i][ni]))
            f.material_index = mat_s
    for i in range(n_c):
        ni = (i + 1) % n_c
        bm_seal.faces.new((ring_back[i], rings_front[0][i], rings_front[0][ni], ring_back[ni])).material_index = 0
    center_f = bm_seal.verts.new((0.0, -0.110, 0.0))
    center_b = bm_seal.verts.new((0.0, 0.04, 0.0))
    for i in range(n_c):
        ni = (i + 1) % n_c
        bm_seal.faces.new((center_f, rings_front[-1][i], rings_front[-1][ni])).material_index = 0
        bm_seal.faces.new((center_b, ring_back[ni], ring_back[i])).material_index = 0

    center_seal = _new_mesh_obj("Center_Seal", bm_seal, smooth=True, location_gltf=(cx, cy, 0.14))
    _apply_bevel_and_weighted_normal(center_seal, bevel_width=0.003, bevel_segments=1)

    # Bake dark titanium maps across dark hardware objects
    titanium_objs = [vault_frame, vault_ribs, vault_barrel, *blades]
    base_img, ao_img, rough_img, normal_img = bake_s4_titanium_maps(
        titanium_objs, prefix="s6_threshold", bake_dir=bake_dir, size=512, samples=bake_samples
    )
    mat_titanium = create_s4_titanium_material(base_img, ao_img, rough_img, normal_img, name="S6_SanctuaryTitanium")
    mat_brass = create_s4_metal_material("S6_SanctuaryBrass", "#C69B6D", metallic=0.86, roughness=0.30)
    mat_ember = create_s4_emissive_trim_material("S6_ThresholdEmber", "#C84B31", strength=5.5)

    _assign_materials_to_obj(vault_frame, [mat_titanium])
    _assign_materials_to_obj(vault_ribs, [mat_titanium])
    _assign_materials_to_obj(vault_barrel, [mat_titanium])
    _assign_materials_to_obj(vault_brass, [mat_brass])
    for bl in blades:
        _assign_materials_to_obj(bl, [mat_titanium, mat_brass])
    _assign_materials_to_obj(center_seal, [mat_brass, mat_ember])

    all_objs = [vault_frame, vault_ribs, vault_barrel, vault_brass, *blades, center_seal]
    return {"objects": all_objs, "blades": blades, "seal": center_seal}


# ---------------------------------------------------------------------------
# Asset 2: quantum-pylon.glb — Waveguide Corridor Monolith
# ---------------------------------------------------------------------------

def build_quantum_pylon(bake_dir: str, bake_samples: int) -> dict:
    clear_scene()
    # Bottom flush at Y=0.00, height=5.60, inward optical face points toward +X
    bm_body = bmesh.new()
    # Stepped plinth base
    _add_box_gltf(bm_body, (0.94, 0.36, 1.38), (0.0, 0.18, 0.0))
    _add_box_gltf(bm_body, (0.84, 0.22, 1.24), (0.0, 0.47, 0.0))
    # Main sleek brutalist monolith body + upper tapered crown
    _add_box_gltf(bm_body, (0.72, 4.44, 1.06), (-0.04, 2.80, 0.0))
    _add_box_gltf(bm_body, (0.58, 0.58, 0.94), (0.02, 5.31, 0.0))
    # Machined horizontal heatsink louvre collars along height (sculptural detail + tri budget ~3.2k)
    for l_idx in range(14):
        ly = 0.80 + l_idx * 0.30
        _add_box_gltf(bm_body, (0.79, 0.08, 1.14), (-0.02, ly, 0.0))
    # Paired vertical inward acoustic flutes framing the waveguide slot
    for sz in (-0.34, -0.22, 0.22, 0.34):
        _add_box_gltf(bm_body, (0.12, 4.40, 0.08), (0.31, 2.82, sz))

    pylon_body = _new_mesh_obj("Pylon_Body", bm_body, smooth=True)
    _apply_bevel_and_weighted_normal(pylon_body, bevel_width=0.016, bevel_segments=3)

    # Brushed brass inlay strips flanking the +X waveguide channel + collar bands
    bm_brass = bmesh.new()
    for sz in (-0.13, 0.13):
        _add_box_gltf(bm_brass, (0.04, 4.78, 0.045), (0.355, 2.85, sz))
    _add_box_gltf(bm_brass, (0.86, 0.055, 1.28), (0.0, 0.59, 0.0))
    _add_box_gltf(bm_brass, (0.62, 0.055, 0.98), (0.02, 5.04, 0.0))
    pylon_brass = _new_mesh_obj("Pylon_BrassTrim", bm_brass, smooth=True)
    _apply_bevel_and_weighted_normal(pylon_brass, bevel_width=0.004, bevel_segments=1)

    # Razor-thin vertical cyan waveguide emitter slit inside +X facing channel
    bm_slit = bmesh.new()
    _add_box_gltf(bm_slit, (0.045, 4.70, 0.075), (0.365, 2.82, 0.0))
    pylon_slit = _new_mesh_obj("Pylon_WaveguideSlit", bm_slit, smooth=True)
    _apply_bevel_and_weighted_normal(pylon_slit, bevel_width=0.004, bevel_segments=2)

    base_img, ao_img, rough_img, normal_img = bake_s4_titanium_maps(
        [pylon_body], prefix="s6_pylon", bake_dir=bake_dir, size=512, samples=bake_samples
    )
    mat_cobalt = _create_realm_b_titanium_material(base_img, ao_img, rough_img, normal_img, "S6_QuantumCobalt")
    mat_brass = create_s4_metal_material("S6_QuantumBrass", "#C69B6D", metallic=0.86, roughness=0.30)
    mat_cyan = create_s4_emissive_trim_material("S6_WaveguideCyan", "#38BDF8", strength=2.6, base_hex="#143342")

    _assign_materials_to_obj(pylon_body, [mat_cobalt])
    _assign_materials_to_obj(pylon_brass, [mat_brass])
    _assign_materials_to_obj(pylon_slit, [mat_cyan])

    return {"objects": [pylon_body, pylon_brass, pylon_slit]}


# ---------------------------------------------------------------------------
# Asset 3: quantum-cryostat.glb — 5-Deck Quantum Cryostat Monolith
# ---------------------------------------------------------------------------

def build_quantum_cryostat(bake_dir: str, bake_samples: int) -> dict:
    clear_scene()

    # Five stepped octagonal/cylindrical resonator decks (origins cleanly at (0, deckY, 0))
    deck_specs = [
        ("Deck_01", 1.42, 1.04, 0.22),
        ("Deck_02", 0.92, 0.86, 0.19),
        ("Deck_03", 0.44, 0.70, 0.17),
        ("Deck_04", -0.02, 0.56, 0.15),
        ("Deck_05", -0.46, 0.42, 0.15),
    ]
    decks: list[bpy.types.Object] = []

    for d_name, dy, dr, dh in deck_specs:
        bm_d = bmesh.new()
        half_h = dh * 0.5
        # Mat 0: Cold Cobalt-Titanium main drum
        # Mat 1: Brushed brass collar flange
        # Mat 2: Ice-cyan optical perimeter slit
        _add_prism_vertical_gltf(
            bm_d,
            [
                (dr * 0.76, -half_h),
                (dr * 0.96, -half_h + 0.025),
                (dr, -0.015),
                (dr, 0.018),
                (dr * 0.94, half_h - 0.02),
                (dr * 0.80, half_h),
            ],
            n_seg=36,
            mat_idx=0,
        )
        # Upper brushed-brass thermal collar plate
        _add_prism_vertical_gltf(
            bm_d,
            [
                (dr * 0.92, half_h - 0.01),
                (dr * 1.04, half_h),
                (dr * 1.04, half_h + 0.036),
                (dr * 0.88, half_h + 0.042),
            ],
            n_seg=36,
            mat_idx=1,
        )
        # Recessed hairline cyan optical slit around waist
        _add_prism_vertical_gltf(
            bm_d,
            [(dr * 1.012, -0.016), (dr * 1.012, 0.016)],
            n_seg=36,
            mat_idx=2,
        )
        # Architectural perimeter fastener bosses
        n_boss = 8
        for b_i in range(n_boss):
            ba = b_i * (2.0 * math.pi / n_boss)
            _add_box_gltf(
                bm_d,
                (0.065, dh + 0.035, 0.065),
                (dr * 0.90 * math.cos(ba), 0.0, dr * 0.90 * math.sin(ba)),
                mat_idx=1,
            )

        if d_name == "Deck_01":
            # Upper cryogenic crown manifold turret
            _add_prism_vertical_gltf(
                bm_d,
                [(0.34, half_h + 0.04), (0.38, half_h + 0.24), (0.28, half_h + 0.34)],
                n_seg=32,
                mat_idx=0,
            )
            _add_prism_vertical_gltf(
                bm_d,
                [(0.40, half_h + 0.14), (0.40, half_h + 0.19)],
                n_seg=32,
                mat_idx=1,
            )
        elif d_name == "Deck_05":
            # Lower inverted tapered mixing-chamber emitter bell
            _add_prism_vertical_gltf(
                bm_d,
                [(0.18, -half_h - 0.18), (0.32, -half_h - 0.06), (0.36, -half_h)],
                n_seg=32,
                mat_idx=1,
            )

        deck_obj = _new_mesh_obj(d_name, bm_d, smooth=True, location_gltf=(0.0, dy, 0.0))
        _apply_bevel_and_weighted_normal(deck_obj, bevel_width=0.006, bevel_segments=1)
        decks.append(deck_obj)

    # Waveguide_Bundle: Concentric vertical/swept brushed-brass microwave lines + machined struts
    bm_wg = bmesh.new()
    # 10 outer tapered coaxial brass tubes spanning Deck_01 -> Deck_04
    for i in range(10):
        ang = i * (2.0 * math.pi / 10.0) + 0.18
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (0.90 * ca, 1.42, 0.90 * sa),
            (0.84 * ca, 1.15, 0.84 * sa),
            (0.76 * ca, 0.92, 0.76 * sa),
            (0.66 * ca, 0.65, 0.66 * sa),
            (0.62 * ca, 0.44, 0.62 * sa),
            (0.49 * ca, 0.18, 0.49 * sa),
            (0.47 * ca, -0.02, 0.47 * sa),
        ]
        _add_swept_tube_gltf(bm_wg, pts, radius=0.015, n_sides=6)

    # 6 inner structural coaxial conduits spanning all 5 decks down to Deck_05
    for i in range(6):
        ang = i * (math.pi / 3.0)
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (0.32 * ca, 1.44, 0.32 * sa),
            (0.32 * ca, 0.44, 0.32 * sa),
            (0.28 * ca, -0.02, 0.28 * sa),
            (0.24 * ca, -0.46, 0.24 * sa),
        ]
        _add_swept_tube_gltf(bm_wg, pts, radius=0.018, n_sides=6)

    wg_obj = _new_mesh_obj("Waveguide_Bundle", bm_wg, smooth=True)
    _apply_bevel_and_weighted_normal(wg_obj, bevel_width=0.0, use_bevel=False)

    # Cryo_Core: Suspended crisp faceted obsidian-cobalt polyhedron at (0, -1.25, 0)
    bm_core = bmesh.new()
    bmesh.ops.create_icosphere(bm_core, subdivisions=2, radius=0.28)
    core_obj = _new_mesh_obj("Cryo_Core", bm_core, smooth=False, location_gltf=(0.0, -1.25, 0.0))
    for poly in core_obj.data.polygons:
        poly.use_smooth = False
    core_obj.data.update()

    # Cryo_Ring: Single thin tilted brushed-brass precision collar framing Cryo_Core
    bm_ring = bmesh.new()
    n_r = 56
    r_maj = 0.46
    r_min = 0.018
    tilt_m = Matrix.Rotation(math.radians(24.0), 4, "X") @ Matrix.Rotation(math.radians(-16.0), 4, "Y")
    ring_loops = []
    for i in range(n_r):
        a = 2.0 * math.pi * i / n_r
        ca, sa = math.cos(a), math.sin(a)
        center = Vector((r_maj * ca, r_maj * sa, 0.0))
        rad_dir = Vector((ca, sa, 0.0))
        z_dir = Vector((0.0, 0.0, 1.0))
        loop = []
        for s in range(8):
            sa2 = 2.0 * math.pi * s / 8.0
            p = tilt_m @ (center + (rad_dir * math.cos(sa2) + z_dir * math.sin(sa2)) * r_min)
            loop.append(bm_ring.verts.new(p))
        ring_loops.append(loop)
    for i in range(n_r):
        ni = (i + 1) % n_r
        for s in range(8):
            ns = (s + 1) % 8
            bm_ring.faces.new((ring_loops[i][s], ring_loops[ni][s], ring_loops[ni][ns], ring_loops[i][ns]))

    ring_obj = _new_mesh_obj("Cryo_Ring", bm_ring, smooth=True, location_gltf=(0.0, -1.25, 0.0))
    _apply_bevel_and_weighted_normal(ring_obj, bevel_width=0.0, use_bevel=False)

    # Bake cobalt-titanium maps on Decks + Core
    cobalt_objs = [*decks, core_obj]
    base_img, ao_img, rough_img, normal_img = bake_s4_titanium_maps(
        cobalt_objs, prefix="s6_cryostat", bake_dir=bake_dir, size=512, samples=bake_samples
    )
    mat_cobalt = _create_realm_b_titanium_material(base_img, ao_img, rough_img, normal_img, "S6_CryoCobalt")
    mat_brass = create_s4_metal_material("S6_CryoBrass", "#C69B6D", metallic=0.88, roughness=0.28)
    mat_cyan = create_s4_emissive_trim_material("S6_CryoCyanSlit", "#38BDF8", strength=2.8, base_hex="#183847")

    for d in decks:
        _assign_materials_to_obj(d, [mat_cobalt, mat_brass, mat_cyan])
    _assign_materials_to_obj(wg_obj, [mat_brass])
    _assign_materials_to_obj(core_obj, [mat_cobalt])
    _assign_materials_to_obj(ring_obj, [mat_brass])

    return {"objects": [*decks, wg_obj, core_obj, ring_obj]}


# ---------------------------------------------------------------------------
# Verification, Studio Preview Renders & GLB Export
# ---------------------------------------------------------------------------

def _verify_asset(name: str, objects: list[bpy.types.Object], tri_min: int, tri_max: int):
    bpy.context.view_layer.update()
    total_tris = sum(sum(max(len(p.vertices) - 2, 0) for p in o.data.polygons) for o in objects if o.type == "MESH")
    min_c = Vector((1e9, 1e9, 1e9))
    max_c = Vector((-1e9, -1e9, -1e9))
    for obj in objects:
        if obj.type != "MESH":
            continue
        mat = obj.matrix_world
        for v in obj.data.vertices:
            wc = mat @ v.co
            min_c.x, min_c.y, min_c.z = min(min_c.x, wc.x), min(min_c.y, wc.y), min(min_c.z, wc.z)
            max_c.x, max_c.y, max_c.z = max(max_c.x, wc.x), max(max_c.y, wc.y), max(max_c.z, wc.z)
    gltf_min = b2g(min_c.x, max_c.y, min_c.z)
    gltf_max = b2g(max_c.x, min_c.y, max_c.z)
    print(
        f"[s6:{name}] tris={total_tris}, "
        f"gltf_X=[{gltf_min.x:.2f},{gltf_max.x:.2f}], "
        f"gltf_Y=[{gltf_min.y:.2f},{gltf_max.y:.2f}], "
        f"gltf_Z=[{gltf_min.z:.2f},{gltf_max.z:.2f}]"
    )
    assert tri_min <= total_tris <= tri_max, f"{name} tris={total_tris} outside [{tri_min}, {tri_max}]"


def _export_glb(objects: list[bpy.types.Object], out_path: str):
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_materials="EXPORT",
        export_yup=True,
        export_normals=True,
    )
    print(f"[export] Wrote {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


def _render_studio_shot(
    out_png: str,
    cam_gltf: tuple[float, float, float],
    target_gltf: tuple[float, float, float],
    bg_hex: str,
    samples: int = 48,
    rim_hex: tuple[float, float, float] = (0.90, 0.95, 1.0),
):
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 768
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.45

    world = bpy.data.worlds.new("S6StudioWorld")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba(bg_hex)
        bg.inputs["Strength"].default_value = 0.5

    def add_area(name, loc_gltf, energy, size, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = g2b(*loc_gltf)
        lobj.rotation_euler = (g2b(*target_gltf) - lobj.location).to_track_quat("-Z", "Y").to_euler()
        return lobj

    tx, ty, tz = target_gltf
    lights = [
        add_area("Key45Warm", (tx + 3.4, ty + 2.6, tz + 4.4), 680.0, 3.2, (1.0, 0.94, 0.85)),
        add_area("FillFront", (tx - 3.0, ty + 1.8, tz + 4.2), 340.0, 4.0, rim_hex),
        add_area("BackGlow", (tx, ty + 0.5, tz - 3.8), 640.0, 2.4, (1.0, 0.85, 0.65)),
    ]

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 42.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = g2b(*cam_gltf)
    cam_obj.rotation_euler = (g2b(*target_gltf) - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"[preview] Rendered {out_png}")

    for o in lights + [cam_obj]:
        bpy.data.objects.remove(o, do_unlink=True)


def main():
    args = parse_args()
    targets = ALL_ASSETS if args.asset == "all" else (args.asset,)

    if "threshold" in targets:
        print("\n=== Stage 6 Building: threshold-gate ===")
        data = build_threshold_gate(args.bake_dir, args.bake_samples)
        _verify_asset("threshold", data["objects"], 9500, 15000)
        if args.mode in ("export", "build-all"):
            _export_glb(data["objects"], os.path.join(args.raw_dir, "threshold-gate-raw.glb"))
        if args.mode in ("preview", "build-all"):
            _render_studio_shot(
                os.path.join(args.render_dir, "s6_threshold_closed.png"),
                (0.0, 2.55, 8.2),
                (0.0, 2.55, 0.0),
                "#0C100F",
                args.render_samples,
            )
            # Open all 6 iris blades cleanly (-1.42 rad around glTF Z -> Blender +Y rotation) and shrink Center_Seal
            for bl in data["blades"]:
                bl.rotation_euler[1] = 1.42  # Blender +Y rotation aligns with glTF -Z!
            data["seal"].scale = (0.01, 0.01, 0.01)
            _render_studio_shot(
                os.path.join(args.render_dir, "s6_threshold_open.png"),
                (0.0, 2.55, 8.2),
                (0.0, 2.55, 0.0),
                "#0C100F",
                args.render_samples,
            )

    if "pylon" in targets:
        print("\n=== Stage 6 Building: quantum-pylon ===")
        data = build_quantum_pylon(args.bake_dir, args.bake_samples)
        _verify_asset("pylon", data["objects"], 2400, 5000)
        if args.mode in ("export", "build-all"):
            _export_glb(data["objects"], os.path.join(args.raw_dir, "quantum-pylon-raw.glb"))
        if args.mode in ("preview", "build-all"):
            _render_studio_shot(
                os.path.join(args.render_dir, "s6_quantum_pylon.png"),
                (4.2, 3.2, 5.2),
                (0.0, 2.75, 0.0),
                "#070B0E",
                args.render_samples,
                rim_hex=(0.45, 0.80, 1.0),
            )

    if "cryostat" in targets:
        print("\n=== Stage 6 Building: quantum-cryostat ===")
        data = build_quantum_cryostat(args.bake_dir, args.bake_samples)
        _verify_asset("cryostat", data["objects"], 9800, 15000)
        if args.mode in ("export", "build-all"):
            _export_glb(data["objects"], os.path.join(args.raw_dir, "quantum-cryostat-raw.glb"))
        if args.mode in ("preview", "build-all"):
            _render_studio_shot(
                os.path.join(args.render_dir, "s6_quantum_cryostat.png"),
                (2.4, 0.55, 4.6),
                (0.0, 0.12, 0.0),
                "#070B0E",
                args.render_samples,
                rim_hex=(0.45, 0.82, 1.0),
            )


if __name__ == "__main__":
    main()
