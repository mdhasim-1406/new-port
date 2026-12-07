"""
Specimen 01 Builder: Concept A — Carved Interlocking Totem (Isamu Noguchi inspired).

Outputs:
- Totem_Base, Totem_Mid, Totem_Crown (StoneMat, clean local pivots, Shape Keys: BreathExpand, SeamTension)
- Totem_Core (CoreAccentMat, pillowed sculptural nucleus nestled in the carved Mid/Crown recess)
"""

import math
import bmesh
import bpy
from mathutils import Vector

from materials import (
    bake_stone_maps,
    create_core_accent_material,
    create_gltf_stone_material,
)


def _center_mesh_to_pivot(obj: bpy.types.Object, target_world_center: Vector):
    """Center mesh vertices around local (0,0,0) and place object.location at target_world_center."""
    coords = [v.co.copy() for v in obj.data.vertices]
    local_center = sum(coords, Vector()) / len(coords)
    for v in obj.data.vertices:
        v.co -= local_center
    obj.location = target_world_center
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)


def _create_sculpted_noguchi_block(
    name: str,
    dims: tuple[float, float, float],
    taper_x: float,
    taper_y: float,
    shear_x: float,
    top_tilt_x: float,
    bot_tilt_x: float,
    crest_saddle: float,
    voxel_size: float,
    recess_top_world: tuple[Vector, float] | None = None,
    recess_bot_world: tuple[Vector, float] | None = None,
    world_center: Vector = Vector((0.0, 0.0, 0.0)),
) -> bpy.types.Object:
    """
    Build an organic, asymmetrical Noguchi-inspired travertine block with optional
    Boolean-carved concave spherical/cylindrical recesses and spike-free Voxel Remesh.
    """
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    w, d, h = dims
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=4, use_grid_fill=True)

    for v in bm.verts:
        nx, ny, nz = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0  # [-1, 1]
        tz = (nz + 1.0) * 0.5  # [0, 1]

        # Asymmetric taper & subtle cantilever shear
        sx = 1.0 + taper_x * (tz - 0.5) - 0.06 * math.sin(tz * math.pi)
        sy = 1.0 + taper_y * (tz - 0.5) - 0.05 * math.sin(tz * math.pi)

        # Gentle organic stone fullness on faces
        belly = 1.0 + 0.07 * (1.0 - nx * nx * 0.5) * (1.0 - ny * ny * 0.5) * math.sin(tz * math.pi)
        x = nx * 0.5 * w * sx * belly + shear_x * (tz - 0.5)
        y = ny * 0.5 * d * sy * belly

        # Angled meeting faces & optional crest saddle
        z_bot = -0.5 * h + bot_tilt_x * x
        z_top = 0.5 * h + top_tilt_x * x
        if crest_saddle != 0.0:
            z_top += crest_saddle * (nx * nx * 0.45 - 0.15) - 0.06 * nx

        z = z_bot * (1.0 - tz) + z_top * tz
        v.co = Vector((x, y, z)) + world_center

    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Soften block edges before carving recesses
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.085
    bev.segments = 3
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(28.0)
    bpy.ops.object.modifier_apply(modifier=bev.name)

    # Carve concave spherical/cylindrical recesses on meeting faces if requested
    for label, recess in (("RecessTop", recess_top_world), ("RecessBot", recess_bot_world)):
        if recess is None:
            continue
        r_center, r_radius = recess
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=48,
            ring_count=24,
            radius=r_radius,
            location=r_center,
        )
        cutter = bpy.context.active_object
        # Subtle vertical elongation on cutter for a sculptural ovoid-cylindrical socket
        cutter.scale = (1.0, 0.96, 1.08)
        bpy.ops.object.transform_apply(scale=True)

        bpy.context.view_layer.objects.active = obj
        bool_mod = obj.modifiers.new(label, "BOOLEAN")
        bool_mod.operation = "DIFFERENCE"
        bool_mod.solver = "EXACT"
        bool_mod.object = cutter
        bpy.ops.object.modifier_apply(modifier=bool_mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)

    # Uniform all-quad Voxel Remesh eliminates Boolean shading spikes
    rem = obj.modifiers.new("Remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = voxel_size
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)

    # Light Laplacian smooth to give a hand-honed stone lip around the carved socket
    sm = obj.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.48
    sm.iterations = 6
    bpy.ops.object.modifier_apply(modifier=sm.name)

    for poly in obj.data.polygons:
        poly.use_smooth = True

    _center_mesh_to_pivot(obj, world_center)
    return obj


def _create_totem_core(world_center: Vector) -> bpy.types.Object:
    """Create smooth pillowed sculptural nucleus (CoreAccentMat) inside the Mid/Crown chamber."""
    name = "Totem_Core"
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    for v in bm.verts:
        p = v.co
        norm = max(p.length, 1e-5)
        sphere_p = (p / norm) * 0.56
        blended = p.lerp(sphere_p, 0.72)
        # Slightly pillowed oblate ovoid nucleus nested cleanly inside the chamber
        v.co = Vector((blended.x * 0.35, blended.y * 0.32, blended.z * 0.37))
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 3
    sub.render_levels = 3
    bpy.ops.object.modifier_apply(modifier=sub.name)

    for poly in obj.data.polygons:
        poly.use_smooth = True

    _center_mesh_to_pivot(obj, world_center)
    return obj


def _add_totem_shape_keys(obj: bpy.types.Object, seam_bias_z: float):
    """Add Basis, BreathExpand, and SeamTension shape keys to a Totem stone block."""
    basis = obj.shape_key_add(name="Basis", from_mix=False)
    basis.interpolation = "KEY_LINEAR"

    # Shape Key 1: BreathExpand — calm radial stone breathing & gentle fullness
    breath = obj.shape_key_add(name="BreathExpand", from_mix=False)
    for i, v in enumerate(breath.data):
        b = basis.data[i].co
        z_atten = 1.0 - 0.35 * min(abs(b.z) / 0.38, 1.0)
        v.co = Vector((
            b.x * (1.0 + 0.048 * z_atten),
            b.y * (1.0 + 0.056 * z_atten),
            b.z * 1.028,
        ))

    # Shape Key 2: SeamTension — subtle torsional poise & edge flare toward meeting seam
    seam = obj.shape_key_add(name="SeamTension", from_mix=False)
    for i, v in enumerate(seam.data):
        b = basis.data[i].co
        # Accentuate near meeting face side (seam_bias_z > 0 -> top, < 0 -> bottom)
        weight = max(0.0, min(1.0, 0.5 + b.z * seam_bias_z * 1.4))
        angle = 0.085 * seam_bias_z * weight
        c, s = math.cos(angle), math.sin(angle)
        rx = b.x * c - b.y * s
        ry = b.x * s + b.y * c
        flare = 1.0 + 0.045 * weight
        v.co = Vector((rx * flare, ry * flare, b.z + 0.018 * seam_bias_z * weight))


def build_totem(bake_dir: str = "tmp/textures", bake_samples: int = 48) -> dict:
    """Build Specimen 01 (Hero Totem) with baked 1024x1024 Cycles maps and clean pivots."""
    # Chamber shared between Totem_Mid top and Totem_Crown bottom at z = +0.335
    chamber_center = Vector((0.012, -0.005, 0.335))
    recess_radius = 0.245

    totem_base = _create_sculpted_noguchi_block(
        name="Totem_Base",
        dims=(0.90, 0.64, 0.64),
        taper_x=-0.18,
        taper_y=-0.12,
        shear_x=0.05,
        top_tilt_x=0.08,
        bot_tilt_x=0.0,
        crest_saddle=0.0,
        voxel_size=0.035,
        world_center=Vector((-0.03, 0.01, -0.71)),
    )

    totem_mid = _create_sculpted_noguchi_block(
        name="Totem_Mid",
        dims=(0.76, 0.56, 0.71),
        taper_x=0.14,
        taper_y=-0.08,
        shear_x=-0.06,
        top_tilt_x=-0.05,
        bot_tilt_x=0.08,
        crest_saddle=0.0,
        voxel_size=0.028,
        recess_top_world=(chamber_center + Vector((0.0, 0.0, 0.015)), recess_radius),
        world_center=Vector((0.045, -0.015, -0.02)),
    )

    totem_crown = _create_sculpted_noguchi_block(
        name="Totem_Crown",
        dims=(0.68, 0.50, 0.68),
        taper_x=-0.22,
        taper_y=-0.15,
        shear_x=-0.05,
        top_tilt_x=0.12,
        bot_tilt_x=-0.05,
        crest_saddle=0.11,
        voxel_size=0.028,
        recess_bot_world=(chamber_center - Vector((0.0, 0.0, 0.015)), recess_radius),
        world_center=Vector((-0.03, 0.005, 0.68)),
    )

    totem_core = _create_totem_core(chamber_center)

    stone_objects = [totem_base, totem_mid, totem_crown]
    all_objects = stone_objects + [totem_core]

    # Bake 1024x1024 Cycles AO, Roughness, Normal maps across stone parts
    ao_img, rough_img, normal_img = bake_stone_maps(
        stone_objects=stone_objects,
        bake_dir=bake_dir,
        prefix="totem",
        size=1024,
        samples=bake_samples,
    )

    stone_mat = create_gltf_stone_material(ao_img, rough_img, normal_img, name="StoneMat")
    core_mat = create_core_accent_material(name="CoreAccentMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    totem_core.data.materials.clear()
    totem_core.data.materials.append(core_mat)

    # Add Shape Keys after all modifiers & UVs are finalized
    _add_totem_shape_keys(totem_base, seam_bias_z=1.0)
    _add_totem_shape_keys(totem_mid, seam_bias_z=1.0)
    _add_totem_shape_keys(totem_crown, seam_bias_z=-1.0)

    total_tris = 0
    for obj in all_objects:
        tris = sum(max(len(p.vertices) - 2, 0) for p in obj.data.polygons)
        total_tris += tris
        print(f"[totem] {obj.name}: tris={tris}, pivot={tuple(round(c, 3) for c in obj.location)}")
    print(f"[totem] Total triangles: {total_tris}")

    return {
        "objects": all_objects,
        "stone_objects": stone_objects,
        "core": totem_core,
        "parts": {
            "Totem_Base": totem_base,
            "Totem_Mid": totem_mid,
            "Totem_Crown": totem_crown,
            "Totem_Core": totem_core,
        },
        "total_tris": total_tris,
    }
