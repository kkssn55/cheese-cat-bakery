"""Validate per-breed single-sheet registrations without guessing coordinates."""
import argparse
import json
from pathlib import Path
try:
    from jsonschema import Draft202012Validator
except ImportError:
    Draft202012Validator = None

ROOT = Path(__file__).resolve().parent / 'sheets'
BREEDS = {'13':'maine_coon', '14':'gray_tabby', '15':'cheese_tabby', '16':'siamese'}
SLOTS = ('tail', 'body', 'earL', 'earR', 'eyeL', 'eyeR', 'pawL', 'pawR')
SCHEMA = json.loads((ROOT / 'skin.schema.json').read_text())
if Draft202012Validator is not None:
    Draft202012Validator.check_schema(SCHEMA)
    validator = Draft202012Validator(SCHEMA)
else:
    validator = None


def _is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _check_size(val, path, require_array):
    if val is None:
        if require_array:
            raise ValueError(f'{path}: null is not allowed when placeholder is false')
        return
    if not isinstance(val, list) or len(val) != 2 or not all(_is_int(n) and n >= 1 for n in val):
        raise ValueError(f'{path}: expected [int>=1, int>=1]')


def _check_point(val, path, require_array):
    if val is None:
        if require_array:
            raise ValueError(f'{path}: null is not allowed when placeholder is false')
        return
    if not isinstance(val, list) or len(val) != 2 or not all(_is_num(n) and 0 <= n <= 1 for n in val):
        raise ValueError(f'{path}: expected [0..1, 0..1]')


def _check_rect(val, path, require_array):
    if val is None:
        if require_array:
            raise ValueError(f'{path}: null is not allowed when placeholder is false')
        return
    if (
        not isinstance(val, list)
        or len(val) != 4
        or not (_is_int(val[0]) and val[0] >= 0 and _is_int(val[1]) and val[1] >= 0)
        or not (_is_int(val[2]) and val[2] >= 1 and _is_int(val[3]) and val[3] >= 1)
    ):
        raise ValueError(f'{path}: expected [x>=0, y>=0, w>=1, h>=1]')


def _fallback_validate(doc):
    if not isinstance(doc, dict):
        raise ValueError('$: expected object')
    req = {'version', 'breed', 'placeholder', 'size', 'sheets', 'parts'}
    missing = req - doc.keys()
    if missing:
        raise ValueError(f'$: missing required keys {sorted(missing)}')
    extra = doc.keys() - req
    if extra:
        raise ValueError(f'$: unexpected keys {sorted(extra)}')
    if doc['version'] != 1 or isinstance(doc['version'], bool):
        raise ValueError('$.version: must be 1')
    if doc['breed'] not in BREEDS.values():
        raise ValueError('$.breed: invalid breed')
    if not isinstance(doc['placeholder'], bool):
        raise ValueError('$.placeholder: expected boolean')
    non_null = not doc['placeholder']
    _check_size(doc['size'], '$.size', non_null)
    sheets = doc['sheets']
    if not isinstance(sheets, dict) or len(sheets) != 1:
        raise ValueError('$.sheets: expected object with exactly 1 sheet')
    for k, dims in sheets.items():
        if k not in BREEDS:
            raise ValueError(f'$.sheets.{k}: invalid sheet key')
        _check_size(dims, f'$.sheets.{k}', non_null)
    parts = doc['parts']
    if not isinstance(parts, dict) or len(parts) > len(SLOTS):
        raise ValueError('$.parts: expected object with 8 required slots')
    for slot in SLOTS:
        if slot not in parts:
            raise ValueError(f'$.parts: missing required slot {slot}')
    for slot, part in parts.items():
        if not isinstance(part, dict):
            raise ValueError(f'$.parts.{slot}: expected object')
        slot_req = {'sheet', 'rect', 'pivot', 'anchor'}
        if part.keys() != slot_req:
            raise ValueError(f'$.parts.{slot}: keys must be {sorted(slot_req)}')
        if part['sheet'] not in BREEDS:
            raise ValueError(f'$.parts.{slot}.sheet: invalid sheet key')
        _check_rect(part['rect'], f'$.parts.{slot}.rect', non_null)
        _check_point(part['pivot'], f'$.parts.{slot}.pivot', non_null)
        _check_point(part['anchor'], f'$.parts.{slot}.anchor', non_null)


def validate(doc, ready=False):
    if validator is not None:
        error = next(validator.iter_errors(doc), None)
        if error:
            raise ValueError(f'{error.json_path}: {error.message}')
    else:
        _fallback_validate(doc)
    key, dims = next(iter(doc['sheets'].items()))
    if doc['breed'] != BREEDS[key]:
        raise ValueError('breed and sheet do not match')
    if ready and doc['placeholder']:
        raise ValueError('placeholder cannot be registered')
    for slot, part in doc['parts'].items():
        if part['sheet'] != key:
            raise ValueError(f'{slot}: wrong sheet')
        if dims and part['rect']:
            x, y, w, h = part['rect']
            if x+w > dims[0] or y+h > dims[1]:
                raise ValueError(f'{slot}: rectangle outside sheet')
    return key


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--ready', action='store_true')
    parser.add_argument('files', nargs='*', type=Path)
    args = parser.parse_args()
    errors = 0
    for file in args.files or [ROOT / f'{k}_{v}.json' for k,v in BREEDS.items()]:
        try:
            doc = json.loads(file.read_text())
            key = validate(doc, args.ready)
            if file.name != f'{key}_{BREEDS[key]}.json':
                raise ValueError('unexpected file name')
            print(file.name, 'PLACEHOLDER' if doc['placeholder'] else 'READY')
        except (ValueError, OSError) as exc:
            print(file, exc)
            errors += 1
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
