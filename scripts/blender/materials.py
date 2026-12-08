"""
Shared Cycles baking and glTF PBR material utilities for Blender 5.2 LTS.

Includes:
- M1 compatibility helpers (create_travertine_procedural_material, bake_stone_maps, ...)
- M2 upgraded tactile materials:
  - Honest honed travertine / porous bisque ceramic with visible mineral micro-pitting,
    sedimentary tonal variation, 1024x1024 baked BaseColor + AO + Roughness (0.72-0.86) + Normal
  - Brushed oxidized terracotta / anodized copper (#B44B32, roughness ~0.44, metallic 0.72)
    with 512x512 CNC micro-brushed Roughness + Normal maps
"""

import math
import os
import bpy


def srgb_channel_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r = srgb_channel_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_channel_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_channel_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


STONE_BASE_LINEAR = hex_to_linear_rgba("#DDD6CA")
STONE_WARM_LINEAR = hex_to_linear_rgba("#E6E0D5")
STONE_VEIN_LINEAR = hex_to_linear_rgba("#D1C9BA")
STONE_PORE_LINEAR = hex_to_linear_rgba("#BEB5A5")
CORE_ACCENT_LINEAR = hex_to_linear_rgba("#B6583A")


def ensure_material_nodes(mat: bpy.types.Material):
    """Blender 5.2 safe node_tree guard."""
    if not mat.node_tree:
        mat.use_nodes = True
    return mat.node_tree


def configure_cycles_device(scene: bpy.types.Scene, samples: int = 48) -> str:
    """Configure Cycles with OPTIX -> CUDA -> CPU fallback and OpenImageDenoise."""
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    selected = "CPU"

    for compute_type in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = compute_type
            prefs.refresh_devices()
            matching = [d for d in prefs.devices if d.type == compute_type]
            if matching:
                for dev in prefs.devices:
                    dev.use = dev.type == compute_type
                scene.cycles.device = "GPU"
                selected = compute_type
                break
        except Exception:
            continue

    if selected == "CPU":
        try:
            prefs.compute_device_type = "NONE"
        except Exception:
            pass
        scene.cycles.device = "CPU"

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, "denoiser"):
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    if hasattr(scene.cycles, "denoising_input_passes"):
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"

    print(f"[cycles] Configured device={selected} samples={samples} denoiser=OPENIMAGEDENOISE")
    return selected


def smart_uv_unwrap_group(objects: list[bpy.types.Object], island_margin: float = 0.02):
    """Run non-overlapping multi-object Smart UV Project across a list of mesh objects."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=island_margin)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")


def _get_or_create_gltf_output_group() -> bpy.types.NodeTree:
    group_name = "glTF Material Output"
    if group_name in bpy.data.node_groups:
        return bpy.data.node_groups[group_name]

    ng = bpy.data.node_groups.new(group_name, "ShaderNodeTree")
    ng.interface.new_socket("Occlusion", socket_type="NodeSocketFloat")
    ng.nodes.new("NodeGroupOutput")
    inp = ng.nodes.new("NodeGroupInput")
    inp.location = (-200, 0)
    return ng


# ---------------------------------------------------------------------------
# Milestone 2 Tactile Travertine & Brushed Copper Shaders + Bakes
# ---------------------------------------------------------------------------

def create_m2_travertine_procedural(name: str = "StoneMat_M2_Proc") -> bpy.types.Material:
    """
    Upgraded honest honed travertine / porous bisque ceramic shader:
    - Clustered organic travertine micro-pitting (Voronoi F1 gated by Noise mask)
    - Fine mineral grain (high-detail Noise + fine Voronoi)
    - Soft sedimentary mineral tonal banding (#D8D0C3 / #CFC6B8 / #BEB3A2 / #9D9180 pits)
    - Roughness constrained strictly to [0.72, 0.86] with zero plastic specular gloss
    """
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    bsdf.inputs["Metallic"].default_value = 0.0

    tex_coord = nodes.new("ShaderNodeTexCoord")

    # 1. Soft sedimentary mineral stratification (stretched horizontally/obliquely)
    map_sed = nodes.new("ShaderNodeMapping")
    map_sed.inputs["Scale"].default_value = (1.4, 1.4, 7.5)
    map_sed.inputs["Rotation"].default_value = (0.06, -0.05, 0.15)
    links.new(tex_coord.outputs["Object"], map_sed.inputs["Vector"])

    noise_sed = nodes.new("ShaderNodeTexNoise")
    noise_sed.inputs["Scale"].default_value = 2.6
    noise_sed.inputs["Detail"].default_value = 6.0
    noise_sed.inputs["Roughness"].default_value = 0.62
    links.new(map_sed.outputs["Vector"], noise_sed.inputs["Vector"])

    # Color ramp for sedimentary stone tones
    sed_ramp = nodes.new("ShaderNodeValToRGB")
    sed_ramp.color_ramp.elements[0].position = 0.28
    sed_ramp.color_ramp.elements[0].color = STONE_VEIN_LINEAR
    el_mid = sed_ramp.color_ramp.elements.new(0.52)
    el_mid.color = STONE_BASE_LINEAR
    sed_ramp.color_ramp.elements[-1].position = 0.78
    sed_ramp.color_ramp.elements[-1].color = STONE_WARM_LINEAR
    links.new(noise_sed.outputs["Fac"], sed_ramp.inputs["Fac"])

    # 2. Natural travertine pit cluster mask (pores appear in organic mineral pockets)
    noise_cluster = nodes.new("ShaderNodeTexNoise")
    noise_cluster.inputs["Scale"].default_value = 5.5
    noise_cluster.inputs["Detail"].default_value = 4.0
    links.new(tex_coord.outputs["Object"], noise_cluster.inputs["Vector"])

    # Medium travertine micro-pits (visible at 2-4m gallery view)
    vor_med = nodes.new("ShaderNodeTexVoronoi")
    vor_med.feature = "F1"
    vor_med.inputs["Scale"].default_value = 24.0
    vor_med.inputs["Randomness"].default_value = 0.94
    links.new(tex_coord.outputs["Object"], vor_med.inputs["Vector"])

    ramp_med = nodes.new("ShaderNodeValToRGB")
    ramp_med.color_ramp.elements[0].position = 0.0
    ramp_med.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_med.color_ramp.elements[1].position = 0.24
    ramp_med.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    links.new(vor_med.outputs["Distance"], ramp_med.inputs["Fac"])

    # Fine mineral micro-pores
    vor_fine = nodes.new("ShaderNodeTexVoronoi")
    vor_fine.feature = "F1"
    vor_fine.inputs["Scale"].default_value = 68.0
    vor_fine.inputs["Randomness"].default_value = 0.96
    links.new(tex_coord.outputs["Object"], vor_fine.inputs["Vector"])

    ramp_fine = nodes.new("ShaderNodeValToRGB")
    ramp_fine.color_ramp.elements[0].position = 0.0
    ramp_fine.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_fine.color_ramp.elements[1].position = 0.28
    ramp_fine.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    links.new(vor_fine.outputs["Distance"], ramp_fine.inputs["Fac"])

    # Fine mineral speckle grain
    noise_grain = nodes.new("ShaderNodeTexNoise")
    noise_grain.inputs["Scale"].default_value = 44.0
    noise_grain.inputs["Detail"].default_value = 8.0
    noise_grain.inputs["Roughness"].default_value = 0.68
    links.new(tex_coord.outputs["Object"], noise_grain.inputs["Vector"])

    # Combine medium pits (modulated by cluster) + fine pores
    pore_mask = nodes.new("ShaderNodeMath")
    pore_mask.operation = "MULTIPLY"
    links.new(ramp_med.outputs["Color"], pore_mask.inputs[0])
    links.new(ramp_fine.outputs["Color"], pore_mask.inputs[1])

    # Darken pit interiors gently in Base Color for fine honed limestone legibility (no coarse cork speckles)
    pit_darken = nodes.new("ShaderNodeMapRange")
    pit_darken.clamp = True
    pit_darken.inputs["From Min"].default_value = 0.0
    pit_darken.inputs["From Max"].default_value = 0.85
    pit_darken.inputs["To Min"].default_value = 0.48
    pit_darken.inputs["To Max"].default_value = 0.0
    links.new(pore_mask.outputs["Value"], pit_darken.inputs["Value"])

    # Modulate pit factor by cluster mask so pits feel natural & non-uniform
    cluster_map = nodes.new("ShaderNodeMapRange")
    cluster_map.clamp = True
    cluster_map.inputs["From Min"].default_value = 0.35
    cluster_map.inputs["From Max"].default_value = 0.72
    cluster_map.inputs["To Min"].default_value = 0.30
    cluster_map.inputs["To Max"].default_value = 0.85
    links.new(noise_cluster.outputs["Fac"], cluster_map.inputs["Value"])

    pit_strength = nodes.new("ShaderNodeMath")
    pit_strength.operation = "MULTIPLY"
    links.new(pit_darken.outputs["Result"], pit_strength.inputs[0])
    links.new(cluster_map.outputs["Result"], pit_strength.inputs[1])

    # Base color blend: pale honed limestone + gentle mineral speckles + subtle pore shadows
    grain_tint = nodes.new("ShaderNodeMix")
    grain_tint.data_type = "RGBA"
    grain_tint.inputs["Factor"].default_value = 0.08
    links.new(sed_ramp.outputs["Color"], grain_tint.inputs["A"])
    grain_tint.inputs["B"].default_value = STONE_PORE_LINEAR

    grain_fac = nodes.new("ShaderNodeMapRange")
    grain_fac.clamp = True
    grain_fac.inputs["From Min"].default_value = 0.45
    grain_fac.inputs["From Max"].default_value = 0.78
    grain_fac.inputs["To Min"].default_value = 0.0
    grain_fac.inputs["To Max"].default_value = 0.12
    links.new(noise_grain.outputs["Fac"], grain_fac.inputs["Value"])
    links.new(grain_fac.outputs["Result"], grain_tint.inputs["Factor"])

    albedo_mix = nodes.new("ShaderNodeMix")
    albedo_mix.data_type = "RGBA"
    links.new(pit_strength.outputs["Value"], albedo_mix.inputs["Factor"])
    links.new(grain_tint.outputs["Result"], albedo_mix.inputs["A"])
    albedo_mix.inputs["B"].default_value = STONE_PORE_LINEAR
    links.new(albedo_mix.outputs["Result"], bsdf.inputs["Base Color"])

    # Roughness strictly [0.74, 0.86]: honed flats ~0.74-0.78, pores/grain ~0.82-0.86
    rough_driver = nodes.new("ShaderNodeMix")
    rough_driver.data_type = "FLOAT"
    rough_driver.inputs["Factor"].default_value = 0.45
    links.new(pit_strength.outputs["Value"], rough_driver.inputs["A"])
    links.new(noise_grain.outputs["Fac"], rough_driver.inputs["B"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.clamp = True
    rough_map.inputs["From Min"].default_value = 0.0
    rough_map.inputs["From Max"].default_value = 0.90
    rough_map.inputs["To Min"].default_value = 0.74
    rough_map.inputs["To Max"].default_value = 0.86
    links.new(rough_driver.outputs["Result"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    # Fine honed mineral Bump height
    bump_height = nodes.new("ShaderNodeMix")
    bump_height.data_type = "FLOAT"
    bump_height.inputs["Factor"].default_value = 0.25
    links.new(pore_mask.outputs["Value"], bump_height.inputs["A"])
    links.new(noise_grain.outputs["Fac"], bump_height.inputs["B"])

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.52
    bump.inputs["Distance"].default_value = 0.0044
    links.new(bump_height.outputs["Result"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_m2_copper_procedural(name: str = "CoreAccentMat_M2_Proc") -> bpy.types.Material:
    """
    Satin brushed oxidized terracotta / anodized copper (#B44B32, roughness ~0.44, metallic 0.72)
    with directional machined micro-brushed roughness & normal detail.
    """
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = CORE_ACCENT_LINEAR
    bsdf.inputs["Metallic"].default_value = 0.72

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (4.0, 4.0, 85.0)  # horizontal lathe/brushed rings
    links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])

    noise_brush = nodes.new("ShaderNodeTexNoise")
    noise_brush.inputs["Scale"].default_value = 6.0
    noise_brush.inputs["Detail"].default_value = 6.0
    noise_brush.inputs["Roughness"].default_value = 0.65
    links.new(mapping.outputs["Vector"], noise_brush.inputs["Vector"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.clamp = True
    rough_map.inputs["From Min"].default_value = 0.2
    rough_map.inputs["From Max"].default_value = 0.8
    rough_map.inputs["To Min"].default_value = 0.48
    rough_map.inputs["To Max"].default_value = 0.54
    links.new(noise_brush.outputs["Fac"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.0012
    links.new(noise_brush.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def bake_m2_stone_maps(
    stone_objects: list[bpy.types.Object],
    bake_dir: str,
    prefix: str = "apparatus",
    size: int = 1024,
    samples: int = 48,
) -> tuple[bpy.types.Image, bpy.types.Image, bpy.types.Image, bpy.types.Image]:
    """
    Bake 1024x1024 Cycles BaseColor (DIFFUSE Color), AO, Roughness, and Normal PNG maps.
    """
    os.makedirs(bake_dir, exist_ok=True)
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)

    if not scene.world:
        scene.world = bpy.data.worlds.new("BakeWorld")
    if hasattr(scene.world, "light_settings"):
        scene.world.light_settings.distance = 0.45

    proc_mat = create_m2_travertine_procedural(f"{prefix}_ProcMat")
    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(proc_mat)

    smart_uv_unwrap_group(stone_objects, island_margin=0.02)

    nt = ensure_material_nodes(proc_mat)
    nodes = nt.nodes

    def new_bake_image(suffix: str, colorspace: str) -> bpy.types.Image:
        img = bpy.data.images.new(f"{prefix}_{suffix}", width=size, height=size, alpha=False)
        img.colorspace_settings.name = colorspace
        return img

    base_img = new_bake_image("basecolor", "sRGB")
    ao_img = new_bake_image("ao", "Non-Color")
    rough_img = new_bake_image("roughness", "Non-Color")
    normal_img = new_bake_image("normal", "Non-Color")

    bake_tex_node = nodes.new("ShaderNodeTexImage")
    bake_tex_node.location = (-500, -350)
    nodes.active = bake_tex_node

    bpy.ops.object.select_all(action="DESELECT")
    for obj in stone_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = stone_objects[0]

    scene.render.bake.use_selected_to_active = False
    scene.render.bake.margin = 6

    passes = [
        ("DIFFUSE", base_img, os.path.join(bake_dir, f"{prefix}_basecolor.png")),
        ("AO", ao_img, os.path.join(bake_dir, f"{prefix}_ao.png")),
        ("ROUGHNESS", rough_img, os.path.join(bake_dir, f"{prefix}_roughness.png")),
        ("NORMAL", normal_img, os.path.join(bake_dir, f"{prefix}_normal.png")),
    ]

    for bake_type, img, out_path in passes:
        bake_tex_node.image = img
        if bake_type == "DIFFUSE":
            scene.render.bake.use_pass_direct = False
            scene.render.bake.use_pass_indirect = False
            scene.render.bake.use_pass_color = True
        elif bake_type == "NORMAL":
            scene.render.bake.normal_space = "TANGENT"
        bpy.ops.object.bake(type=bake_type, use_clear=True, margin=6)
        img.filepath_raw = out_path
        img.file_format = "PNG"
        img.save()
        print(f"[bake] Saved {size}x{size} {bake_type} map -> {out_path}")

    bpy.ops.object.select_all(action="DESELECT")
    return base_img, ao_img, rough_img, normal_img


def bake_m2_copper_maps(
    copper_objects: list[bpy.types.Object],
    bake_dir: str,
    prefix: str = "copper",
    size: int = 512,
    samples: int = 32,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Bake 512x512 brushed roughness and tangent normal maps for CoreAccentMat."""
    os.makedirs(bake_dir, exist_ok=True)
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)

    proc_mat = create_m2_copper_procedural(f"{prefix}_ProcMat")
    for obj in copper_objects:
        obj.data.materials.clear()
        obj.data.materials.append(proc_mat)

    smart_uv_unwrap_group(copper_objects, island_margin=0.02)

    nt = ensure_material_nodes(proc_mat)
    nodes = nt.nodes

    rough_img = bpy.data.images.new(f"{prefix}_roughness", width=size, height=size, alpha=False)
    rough_img.colorspace_settings.name = "Non-Color"
    normal_img = bpy.data.images.new(f"{prefix}_normal", width=size, height=size, alpha=False)
    normal_img.colorspace_settings.name = "Non-Color"

    bake_tex_node = nodes.new("ShaderNodeTexImage")
    bake_tex_node.location = (-500, -350)
    nodes.active = bake_tex_node

    bpy.ops.object.select_all(action="DESELECT")
    for obj in copper_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = copper_objects[0]

    scene.render.bake.use_selected_to_active = False
    scene.render.bake.margin = 4

    for bake_type, img, out_path in (
        ("ROUGHNESS", rough_img, os.path.join(bake_dir, f"{prefix}_roughness.png")),
        ("NORMAL", normal_img, os.path.join(bake_dir, f"{prefix}_normal.png")),
    ):
        bake_tex_node.image = img
        if bake_type == "NORMAL":
            scene.render.bake.normal_space = "TANGENT"
        bpy.ops.object.bake(type=bake_type, use_clear=True, margin=4)
        img.filepath_raw = out_path
        img.file_format = "PNG"
        img.save()
        print(f"[bake] Saved {size}x{size} {bake_type} map -> {out_path}")

    bpy.ops.object.select_all(action="DESELECT")
    return rough_img, normal_img


def create_m2_stone_material(
    base_img: bpy.types.Image,
    ao_img: bpy.types.Image,
    rough_img: bpy.types.Image,
    normal_img: bpy.types.Image,
    name: str = "StoneMat",
) -> bpy.types.Material:
    """glTF PBR StoneMat with baked BaseColor, AO, Roughness (0.72-0.86), and Normal."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22

    tex_base = nodes.new("ShaderNodeTexImage")
    tex_base.image = base_img
    tex_base.location = (-450, 420)

    tex_ao = nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    tex_ao.location = (-450, 180)

    tex_rough = nodes.new("ShaderNodeTexImage")
    tex_rough.image = rough_img
    tex_rough.location = (-450, -60)

    tex_norm = nodes.new("ShaderNodeTexImage")
    tex_norm.image = normal_img
    tex_norm.location = (-650, -300)

    norm_map = nodes.new("ShaderNodeNormalMap")
    norm_map.space = "TANGENT"
    norm_map.inputs["Strength"].default_value = 1.0
    norm_map.location = (-320, -300)

    gltf_out = nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = _get_or_create_gltf_output_group()
    gltf_out.location = (220, 220)

    links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex_ao.outputs["Color"], gltf_out.inputs["Occlusion"])
    links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_m2_copper_material(
    rough_img: bpy.types.Image,
    normal_img: bpy.types.Image,
    name: str = "CoreAccentMat",
) -> bpy.types.Material:
    """glTF PBR CoreAccentMat: satin brushed oxidized copper (#B44B32, metallic 0.72, roughness ~0.44)."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = CORE_ACCENT_LINEAR
    bsdf.inputs["Metallic"].default_value = 0.72

    tex_rough = nodes.new("ShaderNodeTexImage")
    tex_rough.image = rough_img
    tex_rough.location = (-450, 0)

    tex_norm = nodes.new("ShaderNodeTexImage")
    tex_norm.image = normal_img
    tex_norm.location = (-650, -240)

    norm_map = nodes.new("ShaderNodeNormalMap")
    norm_map.space = "TANGENT"
    norm_map.inputs["Strength"].default_value = 0.65
    norm_map.location = (-320, -240)

    links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Milestone 1 Legacy Helpers (preserved for totem_builder / monolith_builder)
# ---------------------------------------------------------------------------

def create_travertine_procedural_material(name: str = "StoneMat_Procedural") -> bpy.types.Material:
    return create_m2_travertine_procedural(name=name)


def bake_stone_maps(
    stone_objects: list[bpy.types.Object],
    bake_dir: str,
    prefix: str,
    size: int = 1024,
    samples: int = 48,
) -> tuple[bpy.types.Image, bpy.types.Image, bpy.types.Image]:
    _base, ao_img, rough_img, normal_img = bake_m2_stone_maps(
        stone_objects, bake_dir=bake_dir, prefix=prefix, size=size, samples=samples
    )
    return ao_img, rough_img, normal_img


def create_gltf_stone_material(
    ao_img: bpy.types.Image,
    rough_img: bpy.types.Image,
    normal_img: bpy.types.Image,
    name: str = "StoneMat",
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = STONE_BASE_LINEAR
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28

    tex_ao = nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    tex_ao.location = (-450, 260)

    tex_rough = nodes.new("ShaderNodeTexImage")
    tex_rough.image = rough_img
    tex_rough.location = (-450, 0)

    tex_norm = nodes.new("ShaderNodeTexImage")
    tex_norm.image = normal_img
    tex_norm.location = (-650, -260)

    norm_map = nodes.new("ShaderNodeNormalMap")
    norm_map.space = "TANGENT"
    norm_map.inputs["Strength"].default_value = 1.0
    norm_map.location = (-320, -260)

    gltf_out = nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = _get_or_create_gltf_output_group()
    gltf_out.location = (220, 240)

    links.new(tex_ao.outputs["Color"], gltf_out.inputs["Occlusion"])
    links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_core_accent_material(name: str = "CoreAccentMat") -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = CORE_ACCENT_LINEAR
    bsdf.inputs["Metallic"].default_value = 0.72
    bsdf.inputs["Roughness"].default_value = 0.51
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Stage 2 Obsidian & Pine Relic Materials + 512x512 Cycles Bakes
# ---------------------------------------------------------------------------

RELIC_STONE_BASE_LINEAR = hex_to_linear_rgba("#363F3B")
RELIC_STONE_LIGHT_LINEAR = hex_to_linear_rgba("#404A46")
RELIC_STONE_DARK_LINEAR = hex_to_linear_rgba("#2B332F")
RELIC_BRASS_LINEAR = hex_to_linear_rgba("#C69B6D")
RELIC_EMBER_LINEAR = hex_to_linear_rgba("#B54636")
RELIC_EMBER_GLOW_LINEAR = hex_to_linear_rgba("#C84D3B")


def create_relic_stone_procedural(name: str = "RelicStoneMat_Proc") -> bpy.types.Material:
    """
    Honed dark basalt-serpentine procedural shader:
    - Lifted #363F3B base albedo with subtle serpentine mineral grain (#2B332F..#404A46)
    - Roughness constrained strictly to [0.64, 0.78]
    - Crisp micro-mineral normal bump for 512x512 Cycles baking
    """
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.30

    tex_coord = nodes.new("ShaderNodeTexCoord")

    # Subtle oblique mineral stratification
    map_strat = nodes.new("ShaderNodeMapping")
    map_strat.inputs["Scale"].default_value = (1.6, 1.6, 5.2)
    map_strat.inputs["Rotation"].default_value = (0.08, -0.06, 0.22)
    links.new(tex_coord.outputs["Object"], map_strat.inputs["Vector"])

    noise_strat = nodes.new("ShaderNodeTexNoise")
    noise_strat.inputs["Scale"].default_value = 3.4
    noise_strat.inputs["Detail"].default_value = 6.0
    noise_strat.inputs["Roughness"].default_value = 0.60
    links.new(map_strat.outputs["Vector"], noise_strat.inputs["Vector"])

    # Fine micro-mineral grain
    noise_grain = nodes.new("ShaderNodeTexNoise")
    noise_grain.inputs["Scale"].default_value = 46.0
    noise_grain.inputs["Detail"].default_value = 8.0
    noise_grain.inputs["Roughness"].default_value = 0.68
    links.new(tex_coord.outputs["Object"], noise_grain.inputs["Vector"])

    # Subtle Voronoi crystalline flecks
    vor_fleck = nodes.new("ShaderNodeTexVoronoi")
    vor_fleck.feature = "F1"
    vor_fleck.inputs["Scale"].default_value = 54.0
    vor_fleck.inputs["Randomness"].default_value = 0.92
    links.new(tex_coord.outputs["Object"], vor_fleck.inputs["Vector"])

    fleck_map = nodes.new("ShaderNodeMapRange")
    fleck_map.clamp = True
    fleck_map.inputs["From Min"].default_value = 0.0
    fleck_map.inputs["From Max"].default_value = 0.35
    fleck_map.inputs["To Min"].default_value = 0.0
    fleck_map.inputs["To Max"].default_value = 1.0
    links.new(vor_fleck.outputs["Distance"], fleck_map.inputs["Value"])

    # Combine stratification & micro-grain
    strat_ramp = nodes.new("ShaderNodeValToRGB")
    strat_ramp.color_ramp.elements[0].position = 0.26
    strat_ramp.color_ramp.elements[0].color = RELIC_STONE_DARK_LINEAR
    el_mid = strat_ramp.color_ramp.elements.new(0.52)
    el_mid.color = RELIC_STONE_BASE_LINEAR
    strat_ramp.color_ramp.elements[-1].position = 0.80
    strat_ramp.color_ramp.elements[-1].color = RELIC_STONE_LIGHT_LINEAR
    links.new(noise_strat.outputs["Fac"], strat_ramp.inputs["Fac"])

    grain_fac = nodes.new("ShaderNodeMapRange")
    grain_fac.clamp = True
    grain_fac.inputs["From Min"].default_value = 0.35
    grain_fac.inputs["From Max"].default_value = 0.78
    grain_fac.inputs["To Min"].default_value = 0.0
    grain_fac.inputs["To Max"].default_value = 0.22
    links.new(noise_grain.outputs["Fac"], grain_fac.inputs["Value"])

    albedo_mix = nodes.new("ShaderNodeMix")
    albedo_mix.data_type = "RGBA"
    links.new(grain_fac.outputs["Result"], albedo_mix.inputs["Factor"])
    links.new(strat_ramp.outputs["Color"], albedo_mix.inputs["A"])
    albedo_mix.inputs["B"].default_value = RELIC_STONE_LIGHT_LINEAR
    links.new(albedo_mix.outputs["Result"], bsdf.inputs["Base Color"])

    # Roughness strictly in [0.64, 0.78]
    rough_driver = nodes.new("ShaderNodeMix")
    rough_driver.data_type = "FLOAT"
    rough_driver.inputs["Factor"].default_value = 0.40
    links.new(noise_grain.outputs["Fac"], rough_driver.inputs["A"])
    links.new(fleck_map.outputs["Result"], rough_driver.inputs["B"])

    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.clamp = True
    rough_map.inputs["From Min"].default_value = 0.25
    rough_map.inputs["From Max"].default_value = 0.85
    rough_map.inputs["To Min"].default_value = 0.64
    rough_map.inputs["To Max"].default_value = 0.78
    links.new(rough_driver.outputs["Result"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    # Micro-mineral bump height
    bump_mix = nodes.new("ShaderNodeMix")
    bump_mix.data_type = "FLOAT"
    bump_mix.inputs["Factor"].default_value = 0.35
    links.new(noise_grain.outputs["Fac"], bump_mix.inputs["A"])
    links.new(fleck_map.outputs["Result"], bump_mix.inputs["B"])

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.36
    bump.inputs["Distance"].default_value = 0.0028
    links.new(bump_mix.outputs["Result"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def bake_relic_stone_maps(
    stone_objects: list[bpy.types.Object],
    bake_dir: str,
    prefix: str,
    size: int = 512,
    samples: int = 48,
) -> tuple[bpy.types.Image, bpy.types.Image, bpy.types.Image, bpy.types.Image]:
    """Bake 512x512 Cycles BaseColor, AO, Roughness, and Normal maps for a relic."""
    os.makedirs(bake_dir, exist_ok=True)
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)

    if not scene.world:
        scene.world = bpy.data.worlds.new("RelicBakeWorld")
    if hasattr(scene.world, "light_settings"):
        scene.world.light_settings.distance = 0.45

    proc_mat = create_relic_stone_procedural(f"{prefix}_RelicStoneProc")
    for obj in stone_objects:
        obj.data.materials.clear()
        obj.data.materials.append(proc_mat)

    smart_uv_unwrap_group(stone_objects, island_margin=0.02)

    nt = ensure_material_nodes(proc_mat)
    nodes = nt.nodes

    def new_bake_image(suffix: str, colorspace: str) -> bpy.types.Image:
        img = bpy.data.images.new(f"{prefix}_{suffix}", width=size, height=size, alpha=False)
        img.colorspace_settings.name = colorspace
        return img

    base_img = new_bake_image("basecolor", "sRGB")
    ao_img = new_bake_image("ao", "Non-Color")
    rough_img = new_bake_image("roughness", "Non-Color")
    normal_img = new_bake_image("normal", "Non-Color")

    bake_tex_node = nodes.new("ShaderNodeTexImage")
    bake_tex_node.location = (-500, -350)
    nodes.active = bake_tex_node

    bpy.ops.object.select_all(action="DESELECT")
    for obj in stone_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = stone_objects[0]

    scene.render.bake.use_selected_to_active = False
    scene.render.bake.margin = 4

    passes = [
        ("DIFFUSE", base_img, os.path.join(bake_dir, f"{prefix}_basecolor.png")),
        ("AO", ao_img, os.path.join(bake_dir, f"{prefix}_ao.png")),
        ("ROUGHNESS", rough_img, os.path.join(bake_dir, f"{prefix}_roughness.png")),
        ("NORMAL", normal_img, os.path.join(bake_dir, f"{prefix}_normal.png")),
    ]

    for bake_type, img, out_path in passes:
        bake_tex_node.image = img
        if bake_type == "DIFFUSE":
            scene.render.bake.use_pass_direct = False
            scene.render.bake.use_pass_indirect = False
            scene.render.bake.use_pass_color = True
        elif bake_type == "NORMAL":
            scene.render.bake.normal_space = "TANGENT"
        bpy.ops.object.bake(type=bake_type, use_clear=True, margin=4)
        img.filepath_raw = out_path
        img.file_format = "PNG"
        img.save()
        print(f"[bake] Saved {size}x{size} {bake_type} map -> {out_path}")

    bpy.ops.object.select_all(action="DESELECT")
    return base_img, ao_img, rough_img, normal_img


def create_relic_stone_material(
    base_img: bpy.types.Image,
    ao_img: bpy.types.Image,
    rough_img: bpy.types.Image,
    normal_img: bpy.types.Image,
    name: str = "RelicStoneMat",
) -> bpy.types.Material:
    """glTF PBR RelicStoneMat: #363F3B honed dark basalt-serpentine with baked AO, Roughness, Normal."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.30

    tex_base = nodes.new("ShaderNodeTexImage")
    tex_base.image = base_img
    tex_base.location = (-450, 420)

    tex_ao = nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    tex_ao.location = (-450, 180)

    tex_rough = nodes.new("ShaderNodeTexImage")
    tex_rough.image = rough_img
    tex_rough.location = (-450, -60)

    tex_norm = nodes.new("ShaderNodeTexImage")
    tex_norm.image = normal_img
    tex_norm.location = (-650, -300)

    norm_map = nodes.new("ShaderNodeNormalMap")
    norm_map.space = "TANGENT"
    norm_map.inputs["Strength"].default_value = 1.0
    norm_map.location = (-320, -300)

    gltf_out = nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = _get_or_create_gltf_output_group()
    gltf_out.location = (220, 220)

    links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex_ao.outputs["Color"], gltf_out.inputs["Occlusion"])
    links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_relic_brass_material(name: str = "RelicBrassMat") -> bpy.types.Material:
    """Brushed tungsten brass (#C69B6D, metallic 0.84, roughness 0.34)."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = RELIC_BRASS_LINEAR
    bsdf.inputs["Metallic"].default_value = 0.84
    bsdf.inputs["Roughness"].default_value = 0.34
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_relic_ember_material(name: str = "RelicEmberMat") -> bpy.types.Material:
    """Oxidized kiln ember (#B54636, metallic 0.70, roughness 0.42, restrained slit emission)."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = RELIC_EMBER_LINEAR
    bsdf.inputs["Metallic"].default_value = 0.70
    bsdf.inputs["Roughness"].default_value = 0.42
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = RELIC_EMBER_GLOW_LINEAR
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.55
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Stage 4 Anodized Titanium Hardware Materials + 512x512 Cycles Bakes
# ---------------------------------------------------------------------------

S4_TITANIUM_DARK_LINEAR = hex_to_linear_rgba("#1E2326")
S4_TITANIUM_MID_LINEAR = hex_to_linear_rgba("#252B2F")
S4_TITANIUM_LIGHT_LINEAR = hex_to_linear_rgba("#2D3439")


def create_s4_titanium_procedural(name: str = "S4_Titanium_Proc") -> bpy.types.Material:
    """
    Faceted dark anodized titanium procedural shader (#1E2326-#2D3439, metallic 0.62,
    roughness 0.34-0.46) with fine CNC bead-blasted & brushed micro-grain.
    """
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.62

    tex_coord = nodes.new("ShaderNodeTexCoord")

    # Fine directional CNC brushed grain
    map_brush = nodes.new("ShaderNodeMapping")
    map_brush.inputs["Scale"].default_value = (6.0, 6.0, 72.0)
    links.new(tex_coord.outputs["Object"], map_brush.inputs["Vector"])

    noise_brush = nodes.new("ShaderNodeTexNoise")
    noise_brush.inputs["Scale"].default_value = 8.0
    noise_brush.inputs["Detail"].default_value = 6.0
    noise_brush.inputs["Roughness"].default_value = 0.58
    links.new(map_brush.outputs["Vector"], noise_brush.inputs["Vector"])

    # Fine isotropic anodized micro-bead grain
    noise_bead = nodes.new("ShaderNodeTexNoise")
    noise_bead.inputs["Scale"].default_value = 72.0
    noise_bead.inputs["Detail"].default_value = 6.0
    noise_bead.inputs["Roughness"].default_value = 0.62
    links.new(tex_coord.outputs["Object"], noise_bead.inputs["Vector"])

    # Combine brush + bead for subtle tonal variation (#1E2326 .. #2D3439)
    tone_mix = nodes.new("ShaderNodeMix")
    tone_mix.data_type = "FLOAT"
    tone_mix.inputs["Factor"].default_value = 0.45
    links.new(noise_brush.outputs["Fac"], tone_mix.inputs["A"])
    links.new(noise_bead.outputs["Fac"], tone_mix.inputs["B"])

    color_ramp = nodes.new("ShaderNodeValToRGB")
    color_ramp.color_ramp.elements[0].position = 0.25
    color_ramp.color_ramp.elements[0].color = S4_TITANIUM_DARK_LINEAR
    el_mid = color_ramp.color_ramp.elements.new(0.52)
    el_mid.color = S4_TITANIUM_MID_LINEAR
    color_ramp.color_ramp.elements[-1].position = 0.80
    color_ramp.color_ramp.elements[-1].color = S4_TITANIUM_LIGHT_LINEAR
    links.new(tone_mix.outputs["Result"], color_ramp.inputs["Fac"])
    links.new(color_ramp.outputs["Color"], bsdf.inputs["Base Color"])

    # Roughness strictly in [0.34, 0.46]
    rough_map = nodes.new("ShaderNodeMapRange")
    rough_map.clamp = True
    rough_map.inputs["From Min"].default_value = 0.25
    rough_map.inputs["From Max"].default_value = 0.78
    rough_map.inputs["To Min"].default_value = 0.34
    rough_map.inputs["To Max"].default_value = 0.46
    links.new(tone_mix.outputs["Result"], rough_map.inputs["Value"])
    links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    # Subtle micro-machined normal bump
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.0008
    links.new(tone_mix.outputs["Result"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def bake_s4_titanium_maps(
    titanium_objects: list[bpy.types.Object],
    bake_dir: str,
    prefix: str,
    size: int = 512,
    samples: int = 48,
) -> tuple[bpy.types.Image, bpy.types.Image, bpy.types.Image, bpy.types.Image]:
    """Bake 512x512 Cycles BaseColor, AO, Roughness, and Normal maps for dark anodized titanium."""
    os.makedirs(bake_dir, exist_ok=True)
    scene = bpy.context.scene
    configure_cycles_device(scene, samples=samples)

    if not scene.world:
        scene.world = bpy.data.worlds.new("S4BakeWorld")
    if hasattr(scene.world, "light_settings"):
        scene.world.light_settings.distance = 0.42

    proc_mat = create_s4_titanium_procedural(f"{prefix}_S4TitaniumProc")
    for obj in titanium_objects:
        obj.data.materials.clear()
        obj.data.materials.append(proc_mat)

    smart_uv_unwrap_group(titanium_objects, island_margin=0.025)

    nt = ensure_material_nodes(proc_mat)
    nodes = nt.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")

    def new_bake_image(suffix: str, colorspace: str) -> bpy.types.Image:
        img = bpy.data.images.new(f"{prefix}_s4_{suffix}", width=size, height=size, alpha=False)
        img.colorspace_settings.name = colorspace
        return img

    base_img = new_bake_image("basecolor", "sRGB")
    ao_img = new_bake_image("ao", "Non-Color")
    rough_img = new_bake_image("roughness", "Non-Color")
    normal_img = new_bake_image("normal", "Non-Color")

    bake_tex_node = nodes.new("ShaderNodeTexImage")
    bake_tex_node.location = (-500, -350)
    nodes.active = bake_tex_node

    bpy.ops.object.select_all(action="DESELECT")
    for obj in titanium_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = titanium_objects[0]

    scene.render.bake.use_selected_to_active = False
    scene.render.bake.margin = 4

    passes = [
        ("DIFFUSE", base_img, os.path.join(bake_dir, f"{prefix}_s4_basecolor.png")),
        ("AO", ao_img, os.path.join(bake_dir, f"{prefix}_s4_ao.png")),
        ("ROUGHNESS", rough_img, os.path.join(bake_dir, f"{prefix}_s4_roughness.png")),
        ("NORMAL", normal_img, os.path.join(bake_dir, f"{prefix}_s4_normal.png")),
    ]

    for bake_type, img, out_path in passes:
        bake_tex_node.image = img
        if bake_type == "DIFFUSE":
            # Temporarily zero Metallic so Cycles bakes the anodized titanium albedo color cleanly
            bsdf.inputs["Metallic"].default_value = 0.0
            scene.render.bake.use_pass_direct = False
            scene.render.bake.use_pass_indirect = False
            scene.render.bake.use_pass_color = True
        else:
            bsdf.inputs["Metallic"].default_value = 0.62
            if bake_type == "NORMAL":
                scene.render.bake.normal_space = "TANGENT"
        bpy.ops.object.bake(type=bake_type, use_clear=True, margin=4)
        img.filepath_raw = out_path
        img.file_format = "PNG"
        img.save()
        print(f"[bake] Saved {size}x{size} {bake_type} map -> {out_path}")

    bsdf.inputs["Metallic"].default_value = 0.62
    bpy.ops.object.select_all(action="DESELECT")
    return base_img, ao_img, rough_img, normal_img


def create_s4_titanium_material(
    base_img: bpy.types.Image,
    ao_img: bpy.types.Image,
    rough_img: bpy.types.Image,
    normal_img: bpy.types.Image,
    name: str = "S4_TitaniumMat",
) -> bpy.types.Material:
    """glTF PBR dark anodized titanium (#1E2326-#2D3439, metallic 0.62, roughness 0.34-0.46)."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.62

    tex_base = nodes.new("ShaderNodeTexImage")
    tex_base.image = base_img
    tex_base.location = (-450, 420)

    tex_ao = nodes.new("ShaderNodeTexImage")
    tex_ao.image = ao_img
    tex_ao.location = (-450, 180)

    tex_rough = nodes.new("ShaderNodeTexImage")
    tex_rough.image = rough_img
    tex_rough.location = (-450, -60)

    tex_norm = nodes.new("ShaderNodeTexImage")
    tex_norm.image = normal_img
    tex_norm.location = (-650, -300)

    norm_map = nodes.new("ShaderNodeNormalMap")
    norm_map.space = "TANGENT"
    norm_map.inputs["Strength"].default_value = 0.85
    norm_map.location = (-320, -300)

    gltf_out = nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = _get_or_create_gltf_output_group()
    gltf_out.location = (220, 220)

    links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex_ao.outputs["Color"], gltf_out.inputs["Occlusion"])
    links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_s4_metal_material(
    name: str,
    hex_color: str,
    metallic: float = 0.84,
    roughness: float = 0.30,
) -> bpy.types.Material:
    """Crisp brushed metallic or matte ceramic material for Stage 4 hardware trims."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_s4_emissive_trim_material(
    name: str,
    hex_color: str,
    strength: float = 2.2,
    base_hex: str | None = None,
) -> bpy.types.Material:
    """Subtle emissive inner trim strip material for Stage 4 hardware accents."""
    mat = bpy.data.materials.new(name=name)
    nt = ensure_material_nodes(mat)
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(base_hex or hex_color)
    bsdf.inputs["Metallic"].default_value = 0.45
    bsdf.inputs["Roughness"].default_value = 0.28
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba(hex_color)
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = strength
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat
