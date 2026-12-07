# Blender 5.2 LTS API Quick Reference (Project Bridge)

Mirrored from Hermes `blender-cli-pipeline` reference for Blender 5.2.4 LTS:

- **Material nodes:** `if not mat.node_tree: mat.use_nodes = True`
- **Blend/Shadow method:** `mat.shadow_method` removed; guard `mat.blend_method` with `try/except AttributeError`.
- **Principled BSDF:** `Subsurface` socket names changed in 5.x (`Subsurface Weight` / `Subsurface Scale`); guard with `if name in bsdf.inputs`.
- **Eevee:** `use_bloom`, `bloom_*`, `use_ssr*`, `shadow_cube_size` removed; use `scene.eevee.taa_samples` and world/light energy directly.
- **Action FCurves:** `action.fcurves` moved to layered animation (`action.layers[0].strips[0].channelbags[0].fcurves`) in 5.2.
- **glTF Shape Keys:** Export with `export_morph=True`, `export_morph_normal=True`, and `export_apply=False` (apply static modifiers beforehand via `object.convert(target='MESH')` or `modifier_apply` before adding shape keys).
