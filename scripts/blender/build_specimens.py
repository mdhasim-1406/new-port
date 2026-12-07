"""
Headless Blender 5.2 LTS orchestrator for Milestone 1 Hero Sculptural Specimens.

Builds, bakes (1024x1024 Cycles AO/Roughness/Normal), renders studio previews,
and exports raw GLBs for:
- Specimen 01: Carved Interlocking Totem -> tmp/totem-raw.glb
- Specimen 02: Split Architectural Monolith -> tmp/monolith-raw.glb
"""

import argparse
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy

from monolith_builder import build_monolith
from studio_render import (
    export_specimen_glb,
    render_monolith_previews,
    render_totem_previews,
)
from totem_builder import build_totem


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Build Milestone 1 Blender Specimens")
    parser.add_argument("--specimen", choices=["totem", "monolith", "all"], default="all")
    parser.add_argument("--mode", choices=["preview", "export", "build-all"], default="build-all")
    parser.add_argument("--render-dir", default="tmp/renders")
    parser.add_argument("--out-dir", default="tmp")
    parser.add_argument("--bake-dir", default="tmp/textures")
    parser.add_argument("--bake-samples", type=int, default=48)
    parser.add_argument("--render-samples", type=int, default=48)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def run_totem(args):
    clear_scene()
    specimen = build_totem(bake_dir=args.bake_dir, bake_samples=args.bake_samples)
    if args.mode in ("preview", "build-all"):
        render_totem_previews(specimen, args.render_dir, samples=args.render_samples)
    if args.mode in ("export", "build-all"):
        export_specimen_glb(specimen["objects"], os.path.join(args.out_dir, "totem-raw.glb"))


def run_monolith(args):
    clear_scene()
    specimen = build_monolith(bake_dir=args.bake_dir, bake_samples=args.bake_samples)
    if args.mode in ("preview", "build-all"):
        render_monolith_previews(specimen, args.render_dir, samples=args.render_samples)
    if args.mode in ("export", "build-all"):
        export_specimen_glb(specimen["objects"], os.path.join(args.out_dir, "monolith-raw.glb"))


def main():
    args = parse_args()
    if args.specimen in ("totem", "all"):
        run_totem(args)
    if args.specimen in ("monolith", "all"):
        run_monolith(args)


if __name__ == "__main__":
    main()
