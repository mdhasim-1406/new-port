"""
Specimen 02 Builder: Concept C — Split Architectural Monolith (Dieter Rams inspired).

Outputs:
- Slab_01, Slab_02, Slab_03, Slab_04 (StoneMat, clean local pivots, Shape Keys: TensionCurve, HorizonRelax)
- Monolith_Spine (CoreAccentMat, slim inner recessed hairline bar)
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


def _center_mesh_to_pivot(obj: bpy.types.Object) -> Vector:
    """Center mesh vertices on local (0,0,0) and set obj.location to the geometric center."""
    coords = [v.co.copy() for v in obj.data.vertices]
    center = sum(coords, Vector()) / len(coords)
    for v in obj.data.vertices:
        v.co -= center
    obj.location = center

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)
    return center


def _create_diagonal_slab(
    name: str,
    z_bot: float,
    ax_bot: float,
    ay_bot: float,
    z_top: float,
    ax_top: float,
    ay_top: float,
    width: float = 0.86,
    depth: float = 0.32,
) -> bpy.types.Object:
    """
    Create a Dieter Rams-inspired soft-chamfered pillowed stone slab sliced cleanly
    between two tilted diagonal bevel planes.
    """
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)

    for v in bm.verts:
        nx, ny, nz = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0  # [-1, 1]
        t = (nz + 1.0) * 0.5  # [0, 1]

        # Restrained architectural pillowing across broad tablet faces
        pillow_y = 1.0 + 0.085 * (1.0 - nx * nx * 0.85) * (1.0 - nz * nz * 0.25)
        pillow_x = 1.0 + 0.025 * (1.0 - ny * ny * 0.85)

        x = (nx * 0.5 * width) * pillow_x
        y = (ny * 0.5 * depth) * pillow_y

        zb = z_bot + ax_bot * x + ay_bot * y
        zt = z_top + ax_top * x + ay_top * y
        z = zb * (1.0 - t) + zt * t
        v.co = Vector((x, y, z))

    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Soft Dieter Rams architectural chamfer
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.020
    bev.segments = 3
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(34.0)
    bpy.ops.object.modifier_apply(modifier=bev.name)

    # Clean quad subdivision for silky catchlights (total ~3,900 tris/slab)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    for poly in obj.data.polygons:
        poly.use_smooth = True

    _center_mesh_to_pivot(obj)
    return obj


def _create_monolith_spine() -> bpy.types.Object:
    """Create slim inner recessed hairline bar (CoreAccentMat)."""
    name = "Monolith_Spine"
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)

    # Slim inner bar recessed well inside the 0.32m stone depth so it glints within shadow gaps
    width, depth, height = 0.028, 0.215, 1.94
    for v in bm.verts:
        v.co = Vector((v.co.x * width, v.co.y * depth, v.co.z * height))

    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.005
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(35.0)
    bpy.ops.object.modifier_apply(modifier=bev.name)

    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    for poly in obj.data.polygons:
        poly.use_smooth = True

    _center_mesh_to_pivot(obj)
    return obj


def _add_monolith_shape_keys(obj: bpy.types.Object, slab_index: int):
    """Add Basis, TensionCurve, and HorizonRelax shape keys to each Monolith slab."""
    basis = obj.shape_key_add(name="Basis", from_mix=False)
    basis.interpolation = "KEY_LINEAR"

    # Subtle phase per slab for coherent architectural curvature
    phase = (slab_index - 1.5) * 0.45

    # Shape Key 1: TensionCurve — gentle architectural camber/bow along vertical tablet
    tension = obj.shape_key_add(name="TensionCurve", from_mix=False)
    for i, v in enumerate(tension.data):
        b = basis.data[i].co
        nx = b.x / 0.43
        bow_y = 0.026 * math.cos(nx * math.pi * 0.5) * math.cos(phase * 0.5)
        taper_x = 1.0 - 0.032 * (b.z + 0.25) * math.sin(phase + 0.5)
        v.co = Vector((b.x * taper_x, b.y + bow_y, b.z * 1.015))

    # Shape Key 2: HorizonRelax — subtle horizontal expansion & serene settling
    relax = obj.shape_key_add(name="HorizonRelax", from_mix=False)
    for i, v in enumerate(relax.data):
        b = basis.data[i].co
        v.co = Vector((b.x * 1.055, b.y * 0.96, b.z * 0.975))


def build_monolith(bake_dir: str = "tmp/textures", bake_samples: int = 48) -> dict:
    """Build Specimen 02 (Hero Monolith) with baked 1024x1024 Cycles maps and clean pivots."""
    gap = 0.018  # crisp architectural shadow gap revealing Monolith_Spine glint

    # 3 asymmetric diagonal plane definitions: (z_center, ax, ay)
    p1 = (-0.52, 0.145, -0.04)
    p2 = (0.02, -0.135, 0.05)
    p3 = (0.55, 0.155, 0.03)

    slab_specs = [
        ("Slab_01", -1.06, 0.0, 0.0, p1[0] - gap * 0.5, p1[1], p1[2]),
        ("Slab_02", p1[0] + gap * 0.5, p1[1], p1[2], p2[0] - gap * 0.5, p2[1], p2[2]),
        ("Slab_03", p2[0] + gap * 0.5, p2[1], p2[2], p3[0] - gap * 0.5, p3[1], p3[2]),
        ("Slab_04", p3[0] + gap * 0.5, p3[1], p3[2], 1.06, -0.04, 0.0),
    ]

    slabs = []
    for idx, (name, zb, axb, ayb, zt, axt, ayt) in enumerate(slab_specs):
        slab = _create_diagonal_slab(name, zb, axb, ayb, zt, axt, ayt)
        slabs.append((idx, slab))

    stone_objects = [s for _, s in slabs]
    spine = _create_monolith_spine()
    all_objects = stone_objects + [spine]

    # Bake 1024x1024 Cycles AO, Roughness, Normal maps across all 4 slabs
    ao_img, rough_img, normal_img = bake_stone_maps(
        stone_objects=stone_objects,
        bake_dir=bake_dir,
        prefix="monolith",
        size=1024,
        samples=bake_samples,
    )

    stone_mat = create_gltf_stone_material(ao_img, rough_img, normal_img, name="StoneMat")
    core_mat = create_core_accent_material(name="CoreAccentMat")

    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(stone_mat)
    spine.data.materials.clear()
    spine.data.materials.append(core_mat)

    for idx, slab in slabs:
        _add_monolith_shape_keys(slab, idx)

    total_tris = 0
    for obj in all_objects:
        tris = sum(max(len(p.vertices) - 2, 0) for p in obj.data.polygons)
        total_tris += tris
        print(f"[monolith] {obj.name}: tris={tris}, pivot={tuple(round(c, 3) for c in obj.location)}")
    print(f"[monolith] Total triangles: {total_tris}")

    return {
        "objects": all_objects,
        "stone_objects": stone_objects,
        "core": spine,
        "parts": {
            "Slab_01": stone_objects[0],
            "Slab_02": stone_objects[1],
            "Slab_03": stone_objects[2],
            "Slab_04": stone_objects[3],
            "Monolith_Spine": spine,
        },
        "total_tris": total_tris,
    }
