"""
Stage 2 Generator: Obsidian & Pine Museum-Grade Relics for The Basalt Archive.

Generates 4 articulated, Cycles-baked relics:
1. relic-aircast   : AirCast — Atmospheric Sensor Array (with 'WaveShift' Shape Key)
2. relic-fraudshield : FraudShield AI — Optical Triage Core
3. relic-helpdesk  : Helpdesk Backend — Four-Tier Concentric Bus
4. relic-aegis     : AEGIS — Gyroscopic Containment Cradle

Shared Materials:
- RelicStoneMat : Honed dark basalt-serpentine (#363F3B) + 512x512 Cycles BaseColor, AO, Roughness, Normal
- RelicBrassMat : Brushed tungsten brass (#C69B6D, metallic 0.84, roughness 0.34)
- RelicEmberMat : Oxidized kiln ember (#B54636, metallic 0.70, roughness 0.42, restrained slit emission)

Modes:
- --mode preview   : renders 4 dark studio previews (tmp/renders/s2_relic_<name>.png)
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
    bake_relic_stone_maps,
    configure_cycles_device,
    create_relic_brass_material,
    create_relic_ember_material,
    create_relic_stone_material,
    hex_to_linear_rgba,
)

ALL_RELIC_NAMES = ("aircast", "fraudshield", "helpdesk", "aegis")


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate Stage 2 Obsidian & Pine Relics")
    parser.add_argument(
        "--relic",
        choices=[*ALL_RELIC_NAMES, "all"],
        default="all",
    )
    parser.add_argument(
        "--mode",
        choices=["preview", "export", "build-all"],
        default="build-all",
    )
    parser.add_argument("--raw-dir", default="tmp")
    parser.add_argument("--render-dir", default="tmp/renders")
    parser.add_argument("--bake-dir", default="tmp/textures")
    parser.add_argument("--bake-samples", type=int, default=48)
    parser.add_argument("--render-samples", type=int, default=48)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _finalize_mesh(obj: bpy.types.Object, smooth: bool = True):
    """Apply smooth polygon shading and clean outward normals."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    mesh.update()


def _apply_rot_scale(obj: bpy.types.Object):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)


def _new_mesh_obj(name: str, bm: bmesh.types.BMesh, smooth: bool = True) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    _finalize_mesh(obj, smooth=smooth)
    return obj


def _create_lathe_part(
    name: str,
    profile_rz: list[tuple[float, float]],
    n_seg: int = 32,
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    """Create a closed smooth-shaded turned lathe mesh around local Z axis."""
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    # Cap bottom and top with central fan pole
    bot_center = bm.verts.new((0.0, 0.0, profile_rz[0][1]))
    top_center = bm.verts.new((0.0, 0.0, profile_rz[-1][1]))
    for i in range(n_seg):
        ni = (i + 1) % n_seg
        bm.faces.new((bot_center, rings[0][ni], rings[0][i]))
        bm.faces.new((top_center, rings[-1][i], rings[-1][ni]))

    obj = _new_mesh_obj(name, bm, smooth=True)
    obj.location = location
    return obj


def _create_chamfered_ring(
    name: str,
    r_in: float,
    r_out: float,
    height: float,
    chamfer: float,
    n_seg: int = 56,
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    """Create a pure-quad precision chamfered ring centered at local origin."""
    hh = height * 0.5
    c = min(chamfer, hh * 0.45, (r_out - r_in) * 0.35)
    # 8-point chamfered rectangle loop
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
    bm = bmesh.new()
    rings = []
    for r, z in loop:
        ring = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    m = len(rings)
    for k in range(m):
        r0 = rings[k]
        r1 = rings[(k + 1) % m]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    obj = _new_mesh_obj(name, bm, smooth=True)
    obj.location = location
    obj.rotation_euler = rotation
    _apply_rot_scale(obj)
    return obj


def _verify_relic_metrics(name: str, objects: list[bpy.types.Object]) -> dict:
    """Verify triangle count (6k-12k), horizontal centering, y_min ~ 0, height 1.10-1.35."""
    bpy.context.view_layer.update()
    min_c = Vector((1e9, 1e9, 1e9))
    max_c = Vector((-1e9, -1e9, -1e9))
    total_tris = 0

    for obj in objects:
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

    cx = 0.5 * (min_c.x + max_c.x)
    cy = 0.5 * (min_c.y + max_c.y)
    height = max_c.z - min_c.z
    print(
        f"[{name}] tris={total_tris}, "
        f"bbox_x=[{min_c.x:.3f},{max_c.x:.3f}] (cx={cx:.3f}), "
        f"bbox_y=[{min_c.y:.3f},{max_c.y:.3f}] (cy={cy:.3f}), "
        f"bbox_z(glTF_Y)=[{min_c.z:.4f},{max_c.z:.4f}] (h={height:.3f})"
    )

    assert 6000 <= total_tris <= 12000, f"{name} tri count {total_tris} outside 6000-12000"
    assert abs(min_c.z) <= 0.005, f"{name} bottom z_min={min_c.z:.4f} not resting near 0.0"
    assert 1.10 <= height <= 1.35, f"{name} height={height:.3f} outside 1.10-1.35"
    assert abs(cx) <= 0.04 and abs(cy) <= 0.04, f"{name} horizontal center ({cx:.3f},{cy:.3f}) off-axis"

    return {
        "tris": total_tris,
        "min": min_c,
        "max": max_c,
        "height": height,
    }


def _recenter_and_ground(objects: list[bpy.types.Object]):
    """Center combined assembly horizontally at (0,0) and ground bottom strictly at z=0.0."""
    bpy.context.view_layer.update()
    min_c = Vector((1e9, 1e9, 1e9))
    max_c = Vector((-1e9, -1e9, -1e9))
    for obj in objects:
        mat = obj.matrix_world
        for v in obj.data.vertices:
            wc = mat @ v.co
            min_c.x = min(min_c.x, wc.x)
            min_c.y = min(min_c.y, wc.y)
            min_c.z = min(min_c.z, wc.z)
            max_c.x = max(max_c.x, wc.x)
            max_c.y = max(max_c.y, wc.y)
            max_c.z = max(max_c.z, wc.z)

    offset = Vector((-0.5 * (min_c.x + max_c.x), -0.5 * (min_c.y + max_c.y), -min_c.z))
    for obj in objects:
        obj.location += offset
    bpy.context.view_layer.update()


# ---------------------------------------------------------------------------
# Relic 1: AirCast — Atmospheric Sensor Array
# ---------------------------------------------------------------------------

def _aircast_wave_z(u_norm: float, phase: float, amp: float) -> float:
    x_norm = 2.0 * u_norm - 1.0
    return amp * math.sin(phase + 1.18 * math.pi * x_norm)


def _aircast_sweep_y(u_norm: float, sweep_amp: float) -> float:
    x_norm = 2.0 * u_norm - 1.0
    return sweep_amp * (1.0 - x_norm * x_norm)


def _create_aircast_vane(
    name: str,
    span_w: float,
    chord_d: float,
    thick: float,
    z_center: float,
    phase: float,
    wave_amp: float,
    sweep_amp: float,
    pitch_deg: float,
    n_u: int = 34,
    n_v: int = 16,
) -> bpy.types.Object:
    """Create a softly pillowed aerodynamic ceramic-basalt vane centered at local origin."""
    bm = bmesh.new()
    rings = []
    pitch = math.radians(pitch_deg)
    cp, sp = math.cos(pitch), math.sin(pitch)

    # Smooth elliptical tip taper across u in [0, 1]
    u_samples = [0.002] + [i / n_u for i in range(1, n_u)] + [0.998]

    for u_idx, u_norm in enumerate(u_samples):
        x_norm = 2.0 * u_norm - 1.0
        x = x_norm * (span_w * 0.5)

        # Smooth rounded wingtip taper
        tip_env = max(0.06, math.sin(math.pi * u_norm) ** 0.34)
        c_local = chord_d * 0.5 * tip_env
        t_local = thick * 0.5 * (0.30 + 0.70 * tip_env)

        dz_wave = _aircast_wave_z(u_norm, phase, wave_amp)
        dy_sweep = _aircast_sweep_y(u_norm, sweep_amp)

        ring = []
        for j in range(n_v):
            ang = 2.0 * math.pi * j / n_v
            # Softly pillowed airfoil profile (fuller leading edge at -Y, tapered trailing edge at +Y)
            ca = math.cos(ang)
            sa = math.sin(ang)
            ly = c_local * ca
            te_taper = 0.72 + 0.28 * (1.0 - ca) * 0.5
            lz = t_local * math.copysign(abs(sa) ** 0.85, sa) * te_taper

            # Apply pitch around X
            ry = ly * cp - lz * sp
            rz = ly * sp + lz * cp
            ring.append(bm.verts.new((x, ry + dy_sweep, rz + dz_wave)))
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        for j in range(n_v):
            nj = (j + 1) % n_v
            bm.faces.new((r0[j], r1[j], r1[nj], r0[nj]))

    # Smooth rounded tip poles
    left_tip = bm.verts.new((-span_w * 0.5 - 0.004, _aircast_sweep_y(0.0, sweep_amp), _aircast_wave_z(0.0, phase, wave_amp)))
    right_tip = bm.verts.new((span_w * 0.5 + 0.004, _aircast_sweep_y(1.0, sweep_amp), _aircast_wave_z(1.0, phase, wave_amp)))
    for j in range(n_v):
        nj = (j + 1) % n_v
        bm.faces.new((left_tip, rings[0][nj], rings[0][j]))
        bm.faces.new((right_tip, rings[-1][j], rings[-1][nj]))

    obj = _new_mesh_obj(name, bm, smooth=True)
    obj.location = (0.0, 0.0, z_center)
    return obj


def _create_aircast_inlay_and_slit(
    span_w: float,
    chord_d: float,
    thick: float,
    z_center: float,
    phase: float,
    wave_amp: float,
    sweep_amp: float,
    pitch_deg: float,
) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Create hairline brass edge inlay on Ribbon_03 and a razor-thin recessed ember optical slit."""
    pitch = math.radians(pitch_deg)
    cp, sp = math.cos(pitch), math.sin(pitch)

    def build_strip(name: str, u_start: float, u_end: float, n_seg: int, half_h: float, protrude: float):
        bm = bmesh.new()
        rings = []
        # 6-sided chamfered C-strip hugging the leading edge (-Y)
        prof = [
            (-0.012, -half_h),
            (protrude, -half_h * 0.72),
            (protrude + 0.002, 0.0),
            (protrude, half_h * 0.72),
            (-0.012, half_h),
            (-0.018, 0.0),
        ]
        for i in range(n_seg + 1):
            u_norm = u_start + (u_end - u_start) * (i / n_seg)
            x_norm = 2.0 * u_norm - 1.0
            x = x_norm * (span_w * 0.5)
            tip_env = max(0.06, math.sin(math.pi * u_norm) ** 0.34)
            c_local = chord_d * 0.5 * tip_env
            dz_wave = _aircast_wave_z(u_norm, phase, wave_amp)
            dy_sweep = _aircast_sweep_y(u_norm, sweep_amp)

            ring = []
            for dy_off, dz_off in prof:
                ly = -c_local - dy_off
                lz = dz_off
                ry = ly * cp - lz * sp
                rz = ly * sp + lz * cp
                ring.append(bm.verts.new((x, ry + dy_sweep, rz + dz_wave)))
            rings.append(ring)

        m = len(prof)
        for i in range(n_seg):
            r0 = rings[i]
            r1 = rings[i + 1]
            for k in range(m):
                nk = (k + 1) % m
                bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        obj = _new_mesh_obj(name, bm, smooth=True)
        obj.location = (0.0, 0.0, z_center)
        return obj

    inlay = build_strip("Ribbon_03_Inlay", 0.08, 0.92, 32, half_h=0.0065, protrude=0.0035)
    slit = build_strip("Ribbon_03_Slit", 0.34, 0.66, 16, half_h=0.0022, protrude=0.0048)
    return inlay, slit


def _add_wave_shift_shape_key(
    obj: bpy.types.Object,
    span_w: float,
    phase: float,
    pitch_deg: float,
    index_offset: float,
):
    """Add 'Basis' and 'WaveShift' Shape Keys on aerodynamic wave ribbons."""
    if not obj.data.shape_keys:
        obj.shape_key_add(name="Basis", from_mix=False)
    kb = obj.shape_key_add(name="WaveShift", from_mix=False)

    half_w = span_w * 0.5
    for idx, v in enumerate(obj.data.vertices):
        x_norm = max(-1.0, min(1.0, v.co.x / max(half_w, 1e-4)))
        # Pin anchor dampening near x = +/-0.22 so pins remain aligned while wings breathe
        pin_damping = 0.28 + 0.72 * min(1.0, abs(abs(v.co.x) - 0.22) / 0.14)
        shift_z = (
            0.048 * math.sin(phase + 1.55 * math.pi * x_norm + index_offset)
            + 0.016 * math.cos(math.pi * x_norm)
        ) * pin_damping
        shift_y = 0.022 * math.sin(0.85 * math.pi * x_norm + phase) * pin_damping
        twist = 0.06 * x_norm * math.sin(index_offset + 0.6)
        kb.data[idx].co = Vector((
            v.co.x,
            v.co.y + shift_y - v.co.z * twist,
            v.co.z + shift_z + v.co.y * twist,
        ))


def build_relic_aircast(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()

    vane_specs = [
        ("Ribbon_01", 0.86, 0.34, 0.058, 0.17, -0.50, 0.036, 0.052, -7.0),
        ("Ribbon_02", 0.90, 0.36, 0.060, 0.40, -0.15, 0.042, 0.062, -3.5),
        ("Ribbon_03", 0.96, 0.38, 0.062, 0.63, 0.25, 0.046, 0.068, 0.0),
        ("Ribbon_04", 0.90, 0.36, 0.058, 0.86, 0.65, 0.042, 0.060, 4.0),
        ("Ribbon_05", 0.82, 0.33, 0.054, 1.09, 1.05, 0.038, 0.050, 8.0),
    ]

    ribbons = []
    for spec in vane_specs:
        ribbons.append(_create_aircast_vane(*spec))

    inlay, slit = _create_aircast_inlay_and_slit(0.96, 0.38, 0.062, 0.63, 0.25, 0.046, 0.068, 0.0)

    # Two machined brass vertical alignment pins grounding cleanly at z = 0.000
    # Compute exact z intersection on each vane at x = -0.22 and x = +0.22
    def build_pin_profile(x_pin: float) -> list[tuple[float, float]]:
        prof = [
            (0.052, 0.000),
            (0.052, 0.018),
            (0.044, 0.028),
            (0.026, 0.036),
            (0.019, 0.044),
        ]
        for _, span_w, _, thick, z_c, phase, wave_amp, _, _ in vane_specs:
            u_pin = 0.5 + x_pin / span_w
            z_hit = z_c + _aircast_wave_z(u_pin, phase, wave_amp)
            collar_h = thick * 0.62
            prof.extend([
                (0.019, z_hit - collar_h - 0.008),
                (0.031, z_hit - collar_h),
                (0.031, z_hit + collar_h),
                (0.019, z_hit + collar_h + 0.008),
            ])
        prof.extend([
            (0.019, 1.190),
            (0.029, 1.198),
            (0.029, 1.220),
            (0.017, 1.232),
            (0.004, 1.234),
        ])
        return prof

    pin_l = _create_lathe_part("Pin_Left", build_pin_profile(-0.22), n_seg=24, location=(-0.22, 0.038, 0.0))
    pin_r = _create_lathe_part("Pin_Right", build_pin_profile(0.22), n_seg=24, location=(0.22, 0.038, 0.0))

    stone_objects = ribbons
    brass_objects = [inlay, pin_l, pin_r]
    ember_objects = [slit]
    all_objects = stone_objects + brass_objects + ember_objects

    _recenter_and_ground(all_objects)

    base_img, ao_img, rough_img, normal_img = bake_relic_stone_maps(
        stone_objects, bake_dir=bake_dir, prefix="aircast", size=512, samples=bake_samples
    )
    stone_mat = create_relic_stone_material(base_img, ao_img, rough_img, normal_img, name="RelicStoneMat")
    brass_mat = create_relic_brass_material("RelicBrassMat")
    ember_mat = create_relic_ember_material("RelicEmberMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    for obj in brass_objects:
        obj.data.materials.clear()
        obj.data.materials.append(brass_mat)
    for obj in ember_objects:
        obj.data.materials.clear()
        obj.data.materials.append(ember_mat)

    # Add WaveShift Shape Key after UV & baking
    for idx, (rib, spec) in enumerate(zip(ribbons, vane_specs)):
        _add_wave_shift_shape_key(rib, span_w=spec[1], phase=spec[5], pitch_deg=spec[8], index_offset=idx * 0.45)
    _add_wave_shift_shape_key(inlay, span_w=0.96, phase=0.25, pitch_deg=0.0, index_offset=2 * 0.45)
    _add_wave_shift_shape_key(slit, span_w=0.96, phase=0.25, pitch_deg=0.0, index_offset=2 * 0.45)

    metrics = _verify_relic_metrics("aircast", all_objects)
    return {
        "name": "aircast",
        "objects": all_objects,
        "parts": {o.name: o for o in all_objects},
        "metrics": metrics,
    }


# ---------------------------------------------------------------------------
# Relic 2: FraudShield AI — Optical Triage Core
# ---------------------------------------------------------------------------

def _superellipse_xy(ang: float, rx: float, ry: float, p_exp: float = 0.68) -> tuple[float, float]:
    ca, sa = math.cos(ang), math.sin(ang)
    return (
        rx * math.copysign(abs(ca) ** p_exp, ca),
        ry * math.copysign(abs(sa) ** p_exp, sa),
    )


def _monolith_profile_scale(z_norm: float) -> tuple[float, float]:
    """Tapered river-smoothed monolith dimensions at normalized height z_norm in [0, 1]."""
    # Gentle river-pebble belly tapering smoothly toward crown
    belly = 1.0 + 0.045 * math.sin(z_norm * math.pi)
    rx = (0.34 - 0.115 * (z_norm ** 1.15)) * belly
    ry = (0.23 - 0.075 * (z_norm ** 1.15)) * belly
    return rx, ry


def _create_monolith_half(
    name: str,
    is_upper: bool,
    total_h: float = 1.24,
    cut_z0: float = 0.58,
    cut_deg: float = 22.0,
    gap_half: float = 0.044,
    n_seg: int = 56,
) -> bpy.types.Object:
    """
    Create river-smoothed tapered basalt monolith half sliced cleanly at ~22 deg
    with milled interior heat-sink bevels and cooling flutes.
    """
    bm = bmesh.new()
    tan_cut = math.tan(math.radians(cut_deg))

    def z_cut(x: float) -> float:
        return cut_z0 + x * tan_cut

    rings = []

    if not is_upper:
        # Base flat cap at z=0 with crisp 3-segment river-smoothed foot chamfer
        rx0, ry0 = _monolith_profile_scale(0.0)
        base_center = bm.verts.new((0.0, 0.0, 0.0))
        base_inner = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            x, y = _superellipse_xy(ang, rx0 * 0.90, ry0 * 0.90)
            base_inner.append(bm.verts.new((x, y, 0.0)))
        rings.append(base_inner)

        for chamfer_s, z_c in ((0.965, 0.004), (0.992, 0.015)):
            r_c = []
            for i in range(n_seg):
                ang = 2.0 * math.pi * i / n_seg
                x, y = _superellipse_xy(ang, rx0 * chamfer_s, ry0 * chamfer_s)
                r_c.append(bm.verts.new((x, y, z_c)))
            rings.append(r_c)

        # Vertical body rings from z=0.03 to cut plane - gap_half
        n_h = 16
        for h_idx in range(n_h + 1):
            t = h_idx / n_h
            # Slight bevel pull-in at the very top outer edge
            edge_pull = 0.988 if h_idx == n_h else 1.0
            r_body = []
            for i in range(n_seg):
                ang = 2.0 * math.pi * i / n_seg
                # Iterative approximate x for cut plane height
                rx_est, _ = _monolith_profile_scale(0.45 * t)
                x_est, _ = _superellipse_xy(ang, rx_est, 0.1)
                z_top_local = z_cut(x_est) - gap_half
                z = 0.030 + (z_top_local - 0.030) * (t ** 0.96)
                if h_idx == n_h:
                    z -= 0.010  # outer bevel drop
                rx, ry = _monolith_profile_scale(max(0.0, min(1.0, z / total_h)))
                x, y = _superellipse_xy(ang, rx * edge_pull, ry * edge_pull)
                r_body.append(bm.verts.new((x, y, z)))
            rings.append(r_body)

        # Milled 22-deg interior face: crisp outer bevel -> shoulder -> milled recess + heat-sink flutes
        milled_steps = [
            (0.955, 0.0, 0.0),
            (0.915, 0.0, 0.0),
            (0.760, 0.0, 0.0),
            (0.710, -0.022, 0.008),
            (0.480, -0.024, 0.010),
            (0.240, -0.022, 0.006),
        ]
        for s_rad, z_drop, flute_amp in milled_steps:
            r_mill = []
            for i in range(n_seg):
                ang = 2.0 * math.pi * i / n_seg
                rx_m, ry_m = _monolith_profile_scale(0.47)
                x, y = _superellipse_xy(ang, rx_m * s_rad, ry_m * s_rad)
                flute = flute_amp * math.cos(y * 55.0) if flute_amp > 0.0 else 0.0
                z = z_cut(x) - gap_half + z_drop + flute
                r_mill.append(bm.verts.new((x, y, z)))
            rings.append(r_mill)

        top_center = bm.verts.new((0.0, 0.0, z_cut(0.0) - gap_half - 0.022))

        for idx in range(len(rings) - 1):
            r0, r1 = rings[idx], rings[idx + 1]
            for i in range(n_seg):
                ni = (i + 1) % n_seg
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            bm.faces.new((base_center, rings[0][ni], rings[0][i]))
            bm.faces.new((top_center, rings[-1][i], rings[-1][ni]))

    else:
        # Upper half: milled 22-deg underside -> outer bevel -> tapered river-smoothed dome crown
        milled_steps = [
            (0.240, 0.022, 0.006),
            (0.480, 0.024, 0.010),
            (0.710, 0.022, 0.008),
            (0.760, 0.0, 0.0),
            (0.915, 0.0, 0.0),
            (0.955, 0.0, 0.0),
        ]
        bot_center = bm.verts.new((0.0, 0.0, z_cut(0.0) + gap_half + 0.022))

        for s_rad, z_lift, flute_amp in milled_steps:
            r_mill = []
            for i in range(n_seg):
                ang = 2.0 * math.pi * i / n_seg
                rx_m, ry_m = _monolith_profile_scale(0.53)
                x, y = _superellipse_xy(ang, rx_m * s_rad, ry_m * s_rad)
                flute = flute_amp * math.cos(y * 55.0) if flute_amp > 0.0 else 0.0
                z = z_cut(x) + gap_half + z_lift - flute
                r_mill.append(bm.verts.new((x, y, z)))
            rings.append(r_mill)

        # Body from cut plane + gap_half up to dome shoulder (z ~ 1.12)
        n_h = 14
        z_shoulder = 1.11
        for h_idx in range(n_h + 1):
            t = h_idx / n_h
            edge_pull = 0.988 if h_idx == 0 else 1.0
            r_body = []
            for i in range(n_seg):
                ang = 2.0 * math.pi * i / n_seg
                rx_est, _ = _monolith_profile_scale(0.55)
                x_est, _ = _superellipse_xy(ang, rx_est, 0.1)
                z_bot_local = z_cut(x_est) + gap_half + (0.010 if h_idx == 0 else 0.0)
                z = z_bot_local + (z_shoulder - z_bot_local) * t
                rx, ry = _monolith_profile_scale(max(0.0, min(1.0, z / total_h)))
                x, y = _superellipse_xy(ang, rx * edge_pull, ry * edge_pull)
                r_body.append(bm.verts.new((x, y, z)))
            rings.append(r_body)

        # River-smoothed rounded dome crown closing to z = total_h (1.24)
        rx_sh, ry_sh = _monolith_profile_scale(z_shoulder / total_h)
        crown_steps = 7
        for c_idx in range(1, crown_steps):
            tc = c_idx / crown_steps
            ang_d = tc * (math.pi * 0.5)
            rad_s = math.cos(ang_d) ** 0.92
            z = z_shoulder + (total_h - z_shoulder) * math.sin(ang_d)
            r_crown = []
            for i in range(n_seg):
                ang = 2.0 * math.pi * i / n_seg
                x, y = _superellipse_xy(ang, rx_sh * rad_s, ry_sh * rad_s)
                # Subtle asymmetric river pebble crest tilt
                z_asym = z + 0.018 * (x / max(rx_sh, 1e-4)) * (1.0 - tc)
                r_crown.append(bm.verts.new((x, y, z_asym)))
            rings.append(r_crown)

        top_center = bm.verts.new((0.0, 0.0, total_h))

        for idx in range(len(rings) - 1):
            r0, r1 = rings[idx], rings[idx + 1]
            for i in range(n_seg):
                ni = (i + 1) % n_seg
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            bm.faces.new((bot_center, rings[0][ni], rings[0][i]))
            bm.faces.new((top_center, rings[-1][i], rings[-1][ni]))

    return _new_mesh_obj(name, bm, smooth=True)


def build_relic_fraudshield(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()

    cut_z0 = 0.58
    cut_deg = 22.0
    rot_cut = (0.0, math.radians(-cut_deg), 0.0)

    mono_lower = _create_monolith_half("Monolith_Lower", is_upper=False, total_h=1.24, cut_z0=cut_z0, cut_deg=cut_deg, gap_half=0.052)
    mono_upper = _create_monolith_half("Monolith_Upper", is_upper=True, total_h=1.24, cut_z0=cut_z0, cut_deg=cut_deg, gap_half=0.052)

    # Taut optical anomaly lens (Signal_Blade) inside the 22-deg cut gap
    lens_profile = [
        (0.010, -0.024),
        (0.068, -0.020),
        (0.128, -0.013),
        (0.172, -0.004),
        (0.176, 0.000),
        (0.172, 0.004),
        (0.128, 0.013),
        (0.068, 0.020),
        (0.010, 0.024),
    ]
    signal_blade = _create_lathe_part("Signal_Blade", lens_profile, n_seg=44)
    signal_blade.location = (0.0, 0.0, cut_z0)
    signal_blade.rotation_euler = rot_cut
    _apply_rot_scale(signal_blade)

    # Razor-thin recessed optical ember slit along lens equator
    signal_slit = _create_chamfered_ring(
        "Signal_Slit",
        r_in=0.170,
        r_out=0.182,
        height=0.007,
        chamfer=0.0015,
        n_seg=44,
        location=(0.0, 0.0, cut_z0),
        rotation=rot_cut,
    )

    # Razor-thin machined brass containment collar encircling Signal_Blade cleanly within cut face
    containment_collar = _create_chamfered_ring(
        "Containment_Collar",
        r_in=0.188,
        r_out=0.212,
        height=0.022,
        chamfer=0.004,
        n_seg=52,
        location=(0.0, 0.0, cut_z0),
        rotation=rot_cut,
    )

    # 2 precision axial brass bridge pins linking the collar across the 22-deg gap
    bridge_prof = [
        (0.013, -0.064),
        (0.013, 0.064),
    ]
    pin_f = _create_lathe_part("Collar_Pin_A", bridge_prof, n_seg=18)
    pin_f.location = (0.0, 0.115, cut_z0)
    pin_f.rotation_euler = rot_cut
    _apply_rot_scale(pin_f)

    pin_b = _create_lathe_part("Collar_Pin_B", bridge_prof, n_seg=18)
    pin_b.location = (0.0, -0.115, cut_z0)
    pin_b.rotation_euler = rot_cut
    _apply_rot_scale(pin_b)

    stone_objects = [mono_lower, mono_upper]
    brass_objects = [signal_blade, containment_collar, pin_f, pin_b]
    ember_objects = [signal_slit]
    all_objects = stone_objects + brass_objects + ember_objects

    _recenter_and_ground(all_objects)

    base_img, ao_img, rough_img, normal_img = bake_relic_stone_maps(
        stone_objects, bake_dir=bake_dir, prefix="fraudshield", size=512, samples=bake_samples
    )
    stone_mat = create_relic_stone_material(base_img, ao_img, rough_img, normal_img, name="RelicStoneMat")
    brass_mat = create_relic_brass_material("RelicBrassMat")
    ember_mat = create_relic_ember_material("RelicEmberMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    for obj in brass_objects:
        obj.data.materials.clear()
        obj.data.materials.append(brass_mat)
    for obj in ember_objects:
        obj.data.materials.clear()
        obj.data.materials.append(ember_mat)

    metrics = _verify_relic_metrics("fraudshield", all_objects)
    return {
        "name": "fraudshield",
        "objects": all_objects,
        "parts": {o.name: o for o in all_objects},
        "metrics": metrics,
    }


# ---------------------------------------------------------------------------
# Relic 3: Helpdesk Backend — Four-Tier Concentric Bus
# ---------------------------------------------------------------------------

def _create_stadium_deck(
    name: str,
    rx_out: float,
    ry_out: float,
    r_in: float,
    thickness: float,
    z_bot: float,
    n_seg: int = 56,
) -> bpy.types.Object:
    """Create a softly chamfered rounded-stadium basalt deck with bored central aperture."""
    bm = bmesh.new()
    hh = thickness * 0.5
    z_center = z_bot + hh

    # 12-segment rounded chamfer profile in normalized (t_radial, z_off)
    # t_radial: 0 = bore inner wall, 1 = outer stadium rim
    c_rad = 0.045
    c_z = min(0.024, hh * 0.36)
    profile = [
        (0.0, -hh + c_z),
        (0.018, -hh + c_z * 0.35),
        (c_rad, -hh),
        (1.0 - c_rad, -hh),
        (0.985, -hh + c_z * 0.35),
        (1.0, -hh + c_z),
        (1.0, hh - c_z),
        (0.985, hh - c_z * 0.35),
        (1.0 - c_rad, hh),
        (c_rad, hh),
        (0.018, hh - c_z * 0.35),
        (0.0, hh - c_z),
    ]

    rings = []
    for t_rad, z_off in profile:
        ring = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ca, sa = math.cos(ang), math.sin(ang)
            xi, yi = r_in * ca, r_in * sa
            xo, yo = _superellipse_xy(ang, rx_out, ry_out, p_exp=0.72)
            x = xi * (1.0 - t_rad) + xo * t_rad
            y = yi * (1.0 - t_rad) + yo * t_rad
            ring.append(bm.verts.new((x, y, z_off)))
        rings.append(ring)

    m = len(rings)
    for k in range(m):
        r0 = rings[k]
        r1 = rings[(k + 1) % m]
        for i in range(n_seg):
            ni = (i + 1) % n_seg
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    obj = _new_mesh_obj(name, bm, smooth=True)
    obj.location = (0.0, 0.0, z_center)
    return obj


def build_relic_helpdesk(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()

    tier_specs = [
        ("Tier_01", 0.46, 0.35, 0.115, 0.16, 0.00),
        ("Tier_02", 0.435, 0.33, 0.115, 0.15, 0.30),
        ("Tier_03", 0.41, 0.31, 0.115, 0.15, 0.60),
        ("Tier_04", 0.385, 0.295, 0.115, 0.15, 0.90),
    ]

    tiers = [_create_stadium_deck(*spec, n_seg=44) for spec in tier_specs]

    # Three slender machined brass vertical bus-spindles in exact 120-deg watchmaker symmetry
    spindle_profile = [
        (0.038, 0.000),
        (0.038, 0.016),
        (0.028, 0.024),
        (0.018, 0.032),
    ]
    for _, _, _, _, thick, zb in tier_specs:
        spindle_profile.extend([
            (0.018, max(0.035, zb - 0.016)),
            (0.028, max(0.038, zb - 0.010)),
            (0.028, zb + thick + 0.010),
            (0.018, zb + thick + 0.016),
        ])
    spindle_profile.extend([
        (0.018, 1.150),
        (0.026, 1.158),
        (0.026, 1.180),
        (0.014, 1.192),
        (0.003, 1.194),
    ])

    r_spindle = 0.205
    spindles = []
    for k in range(3):
        ang = math.radians(90.0 + 120.0 * k)
        sx = r_spindle * math.cos(ang)
        sy = r_spindle * math.sin(ang)
        spindles.append(_create_lathe_part(f"Spindle_0{k + 1}", spindle_profile, n_seg=18, location=(sx, sy, 0.0)))

    # Concentric central bus recessed status collars + razor-thin ember optical slits
    collars = []
    slits = []
    for idx, (_, _, _, _, thick, zb) in enumerate(tier_specs):
        zc = zb + thick * 0.5
        collar = _create_chamfered_ring(
            f"Status_Collar_0{idx + 1}",
            r_in=0.088,
            r_out=0.114,
            height=thick * 0.58,
            chamfer=0.006,
            n_seg=30,
            location=(0.0, 0.0, zc),
        )
        slit = _create_chamfered_ring(
            f"Status_Slit_0{idx + 1}",
            r_in=0.084,
            r_out=0.092,
            height=0.007,
            chamfer=0.0015,
            n_seg=30,
            location=(0.0, 0.0, zc),
        )
        collars.append(collar)
        slits.append(slit)

    stone_objects = tiers
    brass_objects = spindles + collars
    ember_objects = slits
    all_objects = stone_objects + brass_objects + ember_objects

    _recenter_and_ground(all_objects)

    base_img, ao_img, rough_img, normal_img = bake_relic_stone_maps(
        stone_objects, bake_dir=bake_dir, prefix="helpdesk", size=512, samples=bake_samples
    )
    stone_mat = create_relic_stone_material(base_img, ao_img, rough_img, normal_img, name="RelicStoneMat")
    brass_mat = create_relic_brass_material("RelicBrassMat")
    ember_mat = create_relic_ember_material("RelicEmberMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    for obj in brass_objects:
        obj.data.materials.clear()
        obj.data.materials.append(brass_mat)
    for obj in ember_objects:
        obj.data.materials.clear()
        obj.data.materials.append(ember_mat)

    metrics = _verify_relic_metrics("helpdesk", all_objects)
    return {
        "name": "helpdesk",
        "objects": all_objects,
        "parts": {o.name: o for o in all_objects},
        "metrics": metrics,
    }


# ---------------------------------------------------------------------------
# Relic 4: AEGIS — Gyroscopic Containment Cradle
# ---------------------------------------------------------------------------

def _create_aegis_mantle(name: str, side_sign: float, n_u: int = 52, n_v: int = 24) -> bpy.types.Object:
    """
    Create a sweeping, liquid-smooth Hepworth ceramic-basalt shield shell.
    Wide crescent shield wing cradling the central gyroscopic void without pinching.
    side_sign = -1.0 (Mantle_Left) or +1.0 (Mantle_Right).
    """
    bm = bmesh.new()
    rings = []

    def spine_point(u: float) -> tuple[Vector, float, float]:
        # Graceful crescent arc from base heel (-74 deg) to open upper crest (+72 deg)
        # Never wraps past +/-75 deg so left & right mantles frame an open Hepworth void
        th = math.radians(-74.0 + 146.0 * u)
        rad_x = 0.36 + 0.06 * math.sin(u * math.pi)
        x = side_sign * (0.095 + rad_x * math.cos(th))
        # Smooth monotonic Z from z=0.04 at u=0 up to z=1.22 at u=1 (never clamped!)
        z = 0.63 + 0.59 * math.sin(th)
        # Subtle sculptural Hepworth S-twist in Y, centered at y=0 at mid-height for trunnion seating
        y = side_sign * 0.065 * math.sin(2.0 * math.pi * (u - 0.5))

        # Wide enveloping shield shell cross-section, tapering gracefully at tips
        tip_env = max(0.32, math.sin(math.pi * u) ** 0.42)
        chord = 0.34 * tip_env
        thick = 0.095 * (0.55 + 0.45 * tip_env)
        return Vector((x, y, z)), chord, thick

    u_vals = [i / n_u for i in range(n_u + 1)]
    pts = [spine_point(u) for u in u_vals]

    def build_ring(pos: Vector, rad_dir: Vector, depth_dir: Vector, chord: float, thick: float, scale: float = 1.0, clamp_base: bool = False):
        ring = []
        for j in range(n_v):
            ang = 2.0 * math.pi * j / n_v
            ca, sa = math.cos(ang), math.sin(ang)
            # Sculpted concave-inner / convex-outer shield shell cross-section
            u_rad = scale * ((thick * 0.5) * ca + 0.028 * (sa * sa - 0.5) * side_sign)
            v_dep = scale * ((chord * 0.5) * sa)
            w_pos = pos + rad_dir * u_rad + depth_dir * v_dep
            if clamp_base and w_pos.z < 0.0:
                w_pos.z = 0.0
            ring.append(bm.verts.new(w_pos))
        return ring

    frames = []
    for idx, (pos, chord, thick) in enumerate(pts):
        if idx == 0:
            tan = (pts[1][0] - pts[0][0]).normalized()
        elif idx == len(pts) - 1:
            tan = (pts[-1][0] - pts[-2][0]).normalized()
        else:
            tan = (pts[idx + 1][0] - pts[idx - 1][0]).normalized()

        y_dir = Vector((0.0, 1.0, 0.0))
        rad_dir = tan.cross(y_dir).normalized()
        if rad_dir.dot(Vector((side_sign, 0.0, 0.0))) < 0.0:
            rad_dir = -rad_dir
        depth_dir = rad_dir.cross(tan).normalized()
        frames.append((pos, tan, rad_dir, depth_dir, chord, thick))

    # Bottom flat-honed grounding heel cap (smooth beveled rings)
    p_bot, tan_bot, rad_bot, dep_bot, ch_bot, th_bot = frames[0]
    for s_cap, dz_cap in ((0.35, -0.028), (0.72, -0.016)):
        c_pos = p_bot + Vector((0.0, 0.0, dz_cap))
        rings.append(build_ring(c_pos, rad_bot, dep_bot, ch_bot, th_bot, scale=s_cap, clamp_base=True))

    for idx, (pos, _, rad_dir, depth_dir, chord, thick) in enumerate(frames):
        rings.append(build_ring(pos, rad_dir, depth_dir, chord, thick, scale=1.0, clamp_base=(idx <= 4)))

    # Top smooth rounded crest cap (multi-ring dome, zero pinching)
    p_top, tan_top, rad_top, dep_top, ch_top, th_top = frames[-1]
    for s_cap, push in ((0.76, 0.016), (0.44, 0.028)):
        c_pos = p_top + tan_top * push
        rings.append(build_ring(c_pos, rad_top, dep_top, ch_top, th_top, scale=s_cap, clamp_base=False))

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for j in range(n_v):
            nj = (j + 1) % n_v
            bm.faces.new((r0[j], r1[j], r1[nj], r0[nj]))

    # Close rounded heel & crest centers cleanly
    bot_center_pos = Vector((p_bot.x, p_bot.y, max(0.0, p_bot.z - 0.032)))
    top_center_pos = p_top + tan_top * 0.034
    p0 = bm.verts.new(bot_center_pos)
    p1 = bm.verts.new(top_center_pos)
    for j in range(n_v):
        nj = (j + 1) % n_v
        bm.faces.new((p0, rings[0][nj], rings[0][j]))
        bm.faces.new((p1, rings[-1][j], rings[-1][nj]))

    return _new_mesh_obj(name, bm, smooth=True)


def _create_nucleus_sphere(name: str, radius: float, center_z: float) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Create a precision-turned brushed brass sphere with a razor-thin recessed ember optical slit."""
    # Lathe sphere with subtle equatorial recess for the optical slit
    n_lat = 20
    n_seg = 36
    prof = []
    for k in range(n_lat + 1):
        phi = -0.5 * math.pi + math.pi * (k / n_lat)
        if abs(phi) < 0.045:
            r_eff = radius * 0.94
        else:
            r_eff = radius
        prof.append((max(0.001, r_eff * math.cos(phi)), r_eff * math.sin(phi)))

    sphere = _create_lathe_part(name, prof, n_seg=n_seg, location=(0.0, 0.0, center_z))
    slit = _create_chamfered_ring(
        "Nucleus_Slit",
        r_in=radius * 0.93,
        r_out=radius * 1.006,
        height=0.007,
        chamfer=0.0015,
        n_seg=n_seg,
        location=(0.0, 0.0, center_z),
    )
    return sphere, slit


def build_relic_aegis(bake_dir: str, bake_samples: int = 48) -> dict:
    clear_scene()

    mantle_l = _create_aegis_mantle("Mantle_Left", -1.0, n_u=52, n_v=22)
    mantle_r = _create_aegis_mantle("Mantle_Right", 1.0, n_u=52, n_v=22)

    core_z = 0.64
    gimbal_rot = (math.radians(22.0), math.radians(-15.0), math.radians(8.0))

    nucleus_ring = _create_chamfered_ring(
        "Nucleus_Ring",
        r_in=0.218,
        r_out=0.258,
        height=0.036,
        chamfer=0.006,
        n_seg=48,
        location=(0.0, 0.0, core_z),
        rotation=gimbal_rot,
    )
    gimbal_slit = _create_chamfered_ring(
        "Gimbal_Slit",
        r_in=0.252,
        r_out=0.261,
        height=0.006,
        chamfer=0.0012,
        n_seg=48,
        location=(0.0, 0.0, core_z),
        rotation=gimbal_rot,
    )

    # Articulated horizontal trunnion axle pins seating cleanly into inner mantle walls (~x=+/-0.48)
    pin_prof = [
        (0.026, -0.495),
        (0.026, -0.455),
        (0.015, -0.448),
        (0.015, -0.256),
        (0.023, -0.250),
        (0.023, -0.220),
        (0.012, -0.216),
        (0.012, -0.130),
    ]
    trunnion_l = _create_lathe_part("Gimbal_Trunnion_L", pin_prof, n_seg=20)
    trunnion_l.rotation_euler = (0.0, math.radians(90.0), 0.0)
    trunnion_l.location = (0.0, 0.0, core_z)
    _apply_rot_scale(trunnion_l)

    trunnion_r = _create_lathe_part("Gimbal_Trunnion_R", pin_prof, n_seg=20)
    trunnion_r.rotation_euler = (0.0, math.radians(-90.0), 0.0)
    trunnion_r.location = (0.0, 0.0, core_z)
    _apply_rot_scale(trunnion_r)

    nucleus_sphere, nucleus_slit = _create_nucleus_sphere("Nucleus_Sphere", radius=0.132, center_z=core_z)

    stone_objects = [mantle_l, mantle_r]
    brass_objects = [nucleus_ring, nucleus_sphere, trunnion_l, trunnion_r]
    ember_objects = [gimbal_slit, nucleus_slit]
    all_objects = stone_objects + brass_objects + ember_objects

    _recenter_and_ground(all_objects)

    base_img, ao_img, rough_img, normal_img = bake_relic_stone_maps(
        stone_objects, bake_dir=bake_dir, prefix="aegis", size=512, samples=bake_samples
    )
    stone_mat = create_relic_stone_material(base_img, ao_img, rough_img, normal_img, name="RelicStoneMat")
    brass_mat = create_relic_brass_material("RelicBrassMat")
    ember_mat = create_relic_ember_material("RelicEmberMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    for obj in brass_objects:
        obj.data.materials.clear()
        obj.data.materials.append(brass_mat)
    for obj in ember_objects:
        obj.data.materials.clear()
        obj.data.materials.append(ember_mat)

    metrics = _verify_relic_metrics("aegis", all_objects)
    return {
        "name": "aegis",
        "objects": all_objects,
        "parts": {o.name: o for o in all_objects},
        "metrics": metrics,
    }


# ---------------------------------------------------------------------------
# Export & Dark Studio Turntable Preview Rendering
# ---------------------------------------------------------------------------

def export_relic_glb(objects: list[bpy.types.Object], out_path: str):
    """Export articulated relic GLB preserving pivots, materials, and Shape Keys."""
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


def _setup_dark_studio_rig(samples: int = 48):
    """Dark #101312 Obsidian & Pine studio turntable rig with sculpted warm/cool rim lighting."""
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
    scene.view_settings.exposure = 0.25

    world = bpy.data.worlds.new("RelicDarkStudioWorld")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba("#101312")
        bg.inputs["Strength"].default_value = 0.42

    def add_area(name: str, loc: tuple[float, float, float], target: tuple[float, float, float], energy: float, size: float, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    target = (0.0, 0.0, 0.62)
    add_area("Key45Warm", (2.6, -2.8, 2.2), target, 240.0, 2.2, (1.0, 0.93, 0.84))
    add_area("FillOverhead", (-1.5, -2.2, 3.6), target, 120.0, 3.5, (0.88, 0.94, 1.0))
    add_area("Rim135Crisp", (-2.6, 2.4, 1.9), target, 280.0, 1.6, (1.0, 0.96, 0.90))
    add_area("RimLowRight", (2.1, 2.0, 0.8), target, 110.0, 1.8, (0.86, 0.92, 0.96))

    # Subtle matte obsidian turntable plinth plane at z = -0.001 for grounding contact shadow
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=3.0, fill_type="NGON", location=(0.0, 0.0, -0.001))
    plinth = bpy.context.active_object
    plinth.name = "_PreviewPlinth"
    p_mat = bpy.data.materials.new("_PreviewPlinthMat")
    if not p_mat.node_tree:
        p_mat.use_nodes = True
    bsdf = p_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba("#111413")
        bsdf.inputs["Roughness"].default_value = 0.92
    plinth.data.materials.append(p_mat)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 55.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj, plinth


def render_relic_preview(relic_name: str, render_dir: str, samples: int = 48):
    os.makedirs(render_dir, exist_ok=True)
    scene, cam, plinth = _setup_dark_studio_rig(samples=samples)

    # Frame cleanly on elevated 3/4 turntable angle
    cam.location = (1.72, -2.50, 1.18)
    direction = Vector((0.0, 0.0, 0.60)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = os.path.join(render_dir, f"s2_relic_{relic_name}.png")
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"[preview] Rendered {out_png}")

    bpy.data.objects.remove(plinth, do_unlink=True)


BUILDERS = {
    "aircast": build_relic_aircast,
    "fraudshield": build_relic_fraudshield,
    "helpdesk": build_relic_helpdesk,
    "aegis": build_relic_aegis,
}


def main():
    args = parse_args()
    targets = ALL_RELIC_NAMES if args.relic == "all" else (args.relic,)

    for name in targets:
        print(f"\n=== Building relic: {name} ===")
        relic = BUILDERS[name](bake_dir=args.bake_dir, bake_samples=args.bake_samples)

        if args.mode in ("export", "build-all"):
            raw_glb = os.path.join(args.raw_dir, f"relic-{name}-raw.glb")
            export_relic_glb(relic["objects"], raw_glb)

        if args.mode in ("preview", "build-all"):
            render_relic_preview(name, render_dir=args.render_dir, samples=args.render_samples)


if __name__ == "__main__":
    main()
