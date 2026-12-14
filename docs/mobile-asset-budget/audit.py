"""Offline GLB v2 budget linter. Reads JSON and image headers, never executes assets."""
import argparse
import json
import re
import struct
import sys
from pathlib import Path

B = json.loads(Path(__file__).with_name('budget.json').read_text())
MIB = 1 << 20


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def dimensions(h):
    if h.startswith(b'\x89PNG\r\n\x1a\n'):
        return struct.unpack_from('>II', h, 16)
    if h.startswith(b'\xabKTX 20\xbb\r\n\x1a\n'):
        return struct.unpack_from('<II', h, 20)
    if h.startswith(b'RIFF') and h[8:16] == b'WEBPVP8X':
        return tuple(int.from_bytes(h[i:i+3], 'little')+1 for i in (24, 27))
    if h.startswith(b'\xff\xd8'):
        i = 2
        while i+4 <= len(h) and h[i] == 255:
            if h[i+1] in (192, 193, 194, 195):
                return struct.unpack_from('>HH', h, i+5)[::-1]
            i += 2 + int.from_bytes(h[i+2:i+4], 'big')
    raise ValueError('unknown image header')


def read_glb(path):
    size = path.stat().st_size
    with path.open('rb') as f:
        magic, version, length, n, kind = struct.unpack('<4sIII4s', f.read(20))
        require((magic, version, length, kind) == (b'glTF', 2, size, b'JSON'), 'invalid GLB header')
        require(0 < n <= min(size-20, 16*MIB) and n % 4 == 0, 'invalid JSON length')
        g = json.loads(f.read(n))
        require(g['asset']['version'] == '2.0', 'unsupported glTF')
        warnings = []
        if any('uri' in b for b in g.get('buffers', [])):
            warnings.append('external buffer: size incomplete')
        supported = {'EXT_meshopt_compression','KHR_mesh_quantization','KHR_materials_unlit',
                     'KHR_texture_transform','KHR_materials_emissive_strength','EXT_texture_webp'}
        for ext in set(g.get('extensionsRequired', [])) - supported:
            warnings.append('BLOCK required extension: '+ext)
        tris = calls = 0
        for mesh in g['meshes']:
            for prim in mesh['primitives']:
                calls += 1
                mode = prim.get('mode', 4)
                idx = prim['indices'] if 'indices' in prim else prim['attributes']['POSITION']
                require(type(idx) is int and idx >= 0, 'accessor index')
                cnt = g['accessors'][idx]['count']
                require(type(cnt) is int and cnt >= 3, 'accessor count')
                if mode == 4:
                    require(cnt % 3 == 0, 'incomplete triangle')
                    tris += cnt // 3
                elif mode in (5, 6):
                    tris += cnt - 2
                else:
                    warnings.append('non-triangle primitive')
        require(calls > 0, 'empty mesh')
        images = g.get('images', [])
        dims = []
        if images and f.tell() < size:
            length, kind = struct.unpack('<I4s', f.read(8))
            base = f.tell()
            require(kind == b'BIN\0' and length <= size-base, 'invalid BIN')
        else:
            length = base = 0
        for im in images:
            try:
                view = g['bufferViews'][im['bufferView']]
                offset, count = view.get('byteOffset', 0), view['byteLength']
                require(view['buffer'] == 0 and offset >= 0 and 0 < count <= length-offset, 'image bounds')
                f.seek(base+offset)
                wh = dimensions(f.read(min(count, 65536)))
                require(min(wh) > 0, 'image dimensions')
                dims.append(wh)
            except (ValueError, IndexError, KeyError, struct.error):
                warnings.append('image dimensions unavailable')
        return tris, calls, dims, warnings


def inspect(path, slot):
    scene = ('town' if slot.startswith('town_') else 'pet' if slot.startswith('pet_cat')
             else 'intro' if slot in ('intro', 'intro_cat') else 'main')
    cap = B['scenes'][scene] | B['overrides'].get(slot, {})
    size = path.stat().st_size
    flags = []
    row = dict(file=path.name, slot=slot, scene=scene, bytes=size, warnings=flags)
    if size > B['hardBytes']:
        flags.append('BLOCK bytes > 10485760')
    elif size > cap['modelMiB']*MIB:
        flags.append(f"size > {cap['modelMiB']} MiB")
    try:
        tris, calls, dims, extra = read_glb(path)
        row.update(triangles=tris, primitives=calls, images=dims)
        flags.extend(extra)
        if tris > B['hardTriangles']:
            flags.append(f'BLOCK triangles {tris} > 300000')
        elif tris > cap['triangles']:
            flags.append(f"triangles {tris} > {cap['triangles']}")
        if calls > cap['calls']:
            flags.append(f"primitives {calls} > {cap['calls']}")
        if any(max(wh) > cap['edge'] for wh in dims):
            flags.append(f"texture edge > {cap['edge']}")
    except (KeyError, ValueError, TypeError, IndexError, struct.error, OSError, AttributeError, RecursionError) as e:
        flags.append('BLOCK unreadable GLB: '+str(e)[:100])
    return row


def scan(root, files, slot):
    www = root/'www'
    models = www/'assets/models'
    def manifest(name):
        file = models/name
        return json.loads(file.read_text()) if file.exists() else {}
    props = manifest('props.json').get('props', {})
    town = manifest('town.json')
    mapped = {p['file']: k for k, p in props.items() if 'file' in p}
    source = www/'js/data/town_content.js'
    ids = re.findall(r'^  (\w+):\s*\{\s*zone:', source.read_text(), re.M) if source.exists() else []
    ready = town.get('ready', [])
    slots = B['main'] + B['pet'] + ['intro'] + ['town_'+k for k in ids]
    messages = []
    if not files:
        require(www.is_dir(), 'missing www')
        if not (models/'props.json').is_file():
            messages.append('missing props.json')
        if source.exists() and (not ids or not (models/'town.json').is_file()):
            messages.append('check town slot definitions')
        for k in ready:
            mapped['town_'+k+'.glb'] = 'town_'+k
            if (k not in ids or k in town.get('rejected', {}) or
                    (k in town.get('recheck', {}) and not str(town['recheck'][k].get('passed', '') or '').strip())):
                messages.append('blocked town ready: '+k)
        for name in mapped:
            if not (models/name).is_file():
                messages.append('missing '+name)
    if files and slot and slot.startswith('town_'):
        key = slot[5:]
        if key in town.get('rejected', {}) or (key in town.get('recheck', {}) and
                not str(town['recheck'][key].get('passed', '') or '').strip()):
            messages.append('blocked town intake: '+key)
    paths = files or sorted(p for p in www.rglob('*') if p.is_file() and p.suffix.lower()=='.glb')
    rows = []
    for path in paths:
        key = slot or mapped.get(path.name, 'intro' if path.stem=='intro_cat' else path.stem)
        row = inspect(path, key)
        if slot and slot not in slots:
            row['warnings'].append('unknown slot in this checkout')
        if key.startswith('town_') and path.name != key+'.glb':
            row['warnings'].append('expected '+key+'.glb')
        if not files and (key not in slots or path.parent != models or path.name not in mapped):
            row['warnings'].append('unregistered or unrecognized slot')
        rows.append(row)
    result = dict(models=rows, warnings=messages)
    if not files:
        total = sum(x.stat().st_size for x in www.rglob('*') if x.is_file())
        if total > B['bundleBytes']:
            messages.append('www raw > 80 MiB')
        result.update(wwwBytes=total, glbBytes=sum(r['bytes'] for r in rows),
                      registered=mapped, slots=slots, townReady=ready, intake=town.get('_intake', {}))
    return result


def escape(x):
    return x.replace('%','%25').replace('\r','%0D').replace('\n','%0A')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, default=Path.cwd())
    parser.add_argument('--slot')
    parser.add_argument('--strict', action='store_true')
    parser.add_argument('files', type=Path, nargs='*')
    args = parser.parse_args()
    if args.slot and len(args.files)!=1:
        parser.error('--slot requires one file')
    report = scan(args.root, args.files, args.slot)
    alerts = report['warnings'] + [r['file']+': '+w for r in report['models'] for w in r['warnings']]
    for msg in alerts:
        print('::warning title=Mobile asset budget::'+escape(msg), file=sys.stderr)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    sys.exit(int(args.strict and bool(alerts)))
