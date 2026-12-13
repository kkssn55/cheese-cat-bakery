"""Validate per-breed single-sheet registrations without guessing coordinates."""
import argparse
import json
from pathlib import Path
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent / 'sheets'
BREEDS = {'13':'maine_coon', '14':'gray_tabby', '15':'cheese_tabby', '16':'siamese'}
SCHEMA = json.loads((ROOT / 'skin.schema.json').read_text())
Draft202012Validator.check_schema(SCHEMA)
validator = Draft202012Validator(SCHEMA)


def validate(doc, ready=False):
    error = next(validator.iter_errors(doc), None)
    if error:
        raise ValueError(f'{error.json_path}: {error.message}')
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
