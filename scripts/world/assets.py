"""Downloads CC0 textures and skies from Poly Haven and prepares web versions.
Run with a Python that has Pillow: python assets.py"""
import json, pathlib, urllib.request
from PIL import Image, ImageStat

Image.MAX_IMAGE_PIXELS = None
HERE = pathlib.Path(__file__).parent
CACHE = HERE / '.cache'; CACHE.mkdir(exist_ok=True)
PUB = HERE.parent.parent / 'public'
UA = {'User-Agent': 'hasim-portfolio/1.0'}

TEXTURES = {'wall': 'sandstone_blocks_05', 'block': 'sandstone_blocks_08', 'roof': 'clay_roof_tiles_02',
            'plaster': 'plastered_wall_04', 'cliff': 'rock_face_03', 'paving': 'cobblestone_floor_08',
            'wood': 'weathered_brown_planks', 'moss': 'mossy_rock', 'metal': 'metal_plate_02'}
SKIES = {'day': 'evening_road_01_puresky', 'dusk': 'belfast_sunset_puresky', 'night': 'qwantani_dusk_2_puresky'}

def fetch(url, name):
    path = CACHE / name
    if not path.exists():
        path.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read())
    return path

def files(asset):
    return json.loads(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{asset}', headers=UA), timeout=60).read())

def linear(v):
    v /= 255
    return ((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92

means = {}
for key, asset in TEXTURES.items():
    listing = None
    def get(kind, short):
        global listing
        path = CACHE / f'{key}_{short}.jpg'
        if not path.exists():
            listing = listing or files(asset)
            if kind not in listing: return None
            fetch(listing[kind]['1k']['jpg']['url'], path.name)
        return Image.open(path)
    diffuse = get('Diffuse', 'd').convert('RGB')
    normal = get('nor_gl', 'n').convert('RGB')
    rough = get('Rough', 'r'); ao = get('AO', 'a')
    metal = get('Metal', 'm') if key == 'metal' else None
    size = diffuse.size
    # one packed map: R ambient occlusion, G roughness, B metalness
    arm = Image.merge('RGB', (ao.convert('L') if ao else Image.new('L', size, 255),
                              rough.convert('L') if rough else Image.new('L', size, 210),
                              metal.convert('L') if metal else Image.new('L', size, 255)))
    means[key] = [linear(v) for v in ImageStat.Stat(diffuse).mean]
    for folder, px in (('tex', 1024), ('tex/s', 512)):
        out = PUB / folder; out.mkdir(parents=True, exist_ok=True)
        diffuse.resize((px, px), Image.LANCZOS).save(out / f'{key}_d.webp', quality=80)
        normal.resize((px, px), Image.LANCZOS).save(out / f'{key}_n.webp', quality=82)
        arm.resize((px//2, px//2), Image.LANCZOS).save(out / f'{key}_a.webp', quality=80)
    print('texture', key, asset, flush=True)
(HERE / 'means.json').write_text(json.dumps(means, indent=1))

(PUB / 'sky').mkdir(exist_ok=True)
for key, asset in SKIES.items():
    listing = None
    if not (CACHE / f'{key}.hdr').exists() or not (CACHE / f'{key}_full.jpg').exists():
        listing = files(asset)
        fetch(listing['hdri']['2k']['hdr']['url'], f'{key}.hdr')
        fetch(listing['tonemapped']['url'], f'{key}_full.jpg')
    full = Image.open(CACHE / f'{key}_full.jpg').convert('RGB')
    big = full.resize((4096, 2048), Image.LANCZOS)
    big.save(PUB / 'sky' / f'{key}.webp', quality=78)
    big.resize((2048, 1024), Image.LANCZOS).save(PUB / 'sky' / f'{key}_s.webp', quality=78)
    horizon = ImageStat.Stat(big.crop((0, 960, 4096, 1040))).mean
    print('sky', key, asset, 'horizon #%02x%02x%02x' % tuple(int(v) for v in horizon), flush=True)

(PUB / 'CREDITS.txt').write_text('Textures and skies from Poly Haven (https://polyhaven.com), CC0:\n' +
    '\n'.join(f'  {a}' for a in (*TEXTURES.values(), *SKIES.values())) +
    '\nModels, clouds and foliage: made for this site with Blender and Sculta.\n')
