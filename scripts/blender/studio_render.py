"""
Studio photography renderer and glTF GLB exporter for Blender 5.2 LTS.
"""

import math
import os
import bpy
from mathutils import Vector

from materials import configure_cycles_device, hex_to_linear_rgba


def _setup_gallery_rig(use_cycles: bool = True, samples: int = 48):
    scene = bpy.context.scene
    if use_cycles:
        configure_cycles_device(scene, samples=samples)
    else:
        scene.render.engine = "BLENDER_EEVEE"
        if hasattr(scene.eevee, "taa_samples"):
            scene.eevee.taa_samples = 48

    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.20

    world = bpy.data.worlds.new("GalleryStudioWorld")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear_rgba("#ECE7DE")
        bg.inputs["Strength"].default_value = 0.72

    def add_area(name: str, loc: tuple[float, float, float], energy: float, size: float, color: tuple[float, float, float]):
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

    add_area("Key45Warm", (3.2, -3.4, 2.5), 235.0, 2.6, (1.0, 0.94, 0.86))
    add_area("FillOverhead", (-1.5, -2.4, 4.2), 115.0, 4.0, (0.92, 0.96, 1.0))
    add_area("Rim135Crisp", (-3.1, 3.0, 2.0), 210.0, 2.0, (1.0, 0.98, 0.95))

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def _look_at(cam_obj: bpy.types.Object, target=(0.0, 0.0, 0.0)):
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _snapshot_state(objects: list[bpy.types.Object]):
    state = {}
    for obj in objects:
        sk_vals = {}
        if obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks:
                sk_vals[kb.name] = kb.value
        state[obj.name] = (obj.location.copy(), obj.rotation_euler.copy(), sk_vals)
    return state


def _restore_state(objects: list[bpy.types.Object], state: dict):
    for obj in objects:
        loc, rot, sk_vals = state[obj.name]
        obj.location = loc.copy()
        obj.rotation_euler = rot.copy()
        if obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks:
                kb.value = sk_vals.get(kb.name, 0.0)


def render_totem_previews(specimen: dict, render_dir: str, samples: int = 48):
    os.makedirs(render_dir, exist_ok=True)
    scene, cam = _setup_gallery_rig(use_cycles=True, samples=samples)
    parts = specimen["parts"]
    all_objs = specimen["objects"]
    saved = _snapshot_state(all_objs)

    # 1. Assembled hero pose (3/4 studio angle, full figure framed cleanly)
    cam.location = (2.85, -4.95, 0.62)
    _look_at(cam, (0.0, 0.0, 0.0))
    scene.render.filepath = os.path.join(render_dir, "m1_totem_hero.png")
    bpy.ops.render.render(write_still=True)

    # 2. Exploded / articulated pose revealing carved socket & Totem_Core
    parts["Totem_Base"].location += Vector((-0.05, 0.0, -0.20))
    parts["Totem_Base"].rotation_euler = (0.0, 0.0, math.radians(-8.0))

    parts["Totem_Mid"].location += Vector((0.04, 0.02, -0.05))
    parts["Totem_Mid"].rotation_euler = (math.radians(6.0), math.radians(-5.0), math.radians(10.0))

    parts["Totem_Crown"].location += Vector((0.06, -0.03, 0.34))
    parts["Totem_Crown"].rotation_euler = (math.radians(-10.0), math.radians(7.0), math.radians(-12.0))

    for name in ("Totem_Base", "Totem_Mid", "Totem_Crown"):
        sk = parts[name].data.shape_keys.key_blocks
        sk["BreathExpand"].value = 0.65
        sk["SeamTension"].value = 0.85

    cam.location = (3.25, -5.65, 1.05)
    _look_at(cam, (0.0, 0.0, 0.12))
    scene.render.filepath = os.path.join(render_dir, "m1_totem_exploded.png")
    bpy.ops.render.render(write_still=True)

    _restore_state(all_objs, saved)


def render_monolith_previews(specimen: dict, render_dir: str, samples: int = 48):
    os.makedirs(render_dir, exist_ok=True)
    scene, cam = _setup_gallery_rig(use_cycles=True, samples=samples)
    parts = specimen["parts"]
    all_objs = specimen["objects"]
    saved = _snapshot_state(all_objs)

    # 1. Assembled hero pose (3/4 architectural angle, full silhouette framed cleanly)
    cam.location = (2.80, -4.90, 0.55)
    _look_at(cam, (0.0, 0.0, 0.0))
    scene.render.filepath = os.path.join(render_dir, "m1_monolith_hero.png")
    bpy.ops.render.render(write_still=True)

    # 2. Fanned pose revealing Monolith_Spine hairline bar without slab-spine intersection
    fan_offsets = {
        "Slab_01": (Vector((-0.14, 0.24, -0.14)), (0.0, math.radians(-5.0), math.radians(-10.0))),
        "Slab_02": (Vector((0.20, -0.22, -0.04)), (math.radians(3.0), math.radians(6.0), math.radians(9.0))),
        "Slab_03": (Vector((-0.22, -0.24, 0.06)), (math.radians(-3.0), math.radians(-7.0), math.radians(-11.0))),
        "Slab_04": (Vector((0.18, 0.24, 0.16)), (math.radians(4.0), math.radians(8.0), math.radians(12.0))),
    }
    for name, (dloc, rot) in fan_offsets.items():
        obj = parts[name]
        obj.location += dloc
        obj.rotation_euler = rot
        sk = obj.data.shape_keys.key_blocks
        sk["TensionCurve"].value = 0.75
        sk["HorizonRelax"].value = 0.45

    cam.location = (3.15, -5.55, 0.68)
    _look_at(cam, (0.0, 0.0, 0.02))
    scene.render.filepath = os.path.join(render_dir, "m1_monolith_fanned.png")
    bpy.ops.render.render(write_still=True)

    _restore_state(all_objs, saved)


def export_specimen_glb(objects: list[bpy.types.Object], out_path: str):
    """Export articulated multi-part GLB preserving clean local pivots, materials, and Shape Keys."""
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)

    # Ensure all shape key values are reset to 0 before export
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
