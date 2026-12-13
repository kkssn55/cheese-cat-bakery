import json
import unittest
from validate_sheets import ROOT, BREEDS, validate


def template(sheet='13'):
    return json.loads((ROOT / f'{sheet}_{BREEDS[sheet]}.json').read_text())


def synthetic():
    # Placeholder fixture only. This in-memory grid is not an art registration.
    d = template()
    d.update(placeholder=False, size=[8, 1], sheets={'13':[8, 1]})
    for i, part in enumerate(d['parts'].values()):
        part.update(rect=[i,0,1,1], anchor=[.5,.5], pivot=[.5,.5])
    return d


class Sheets(unittest.TestCase):
    def test_four_registrations(self):
        for key in BREEDS:
            doc = template(key)
            self.assertEqual(validate(doc), key)
            if doc['placeholder']:
                self.assertRaises(ValueError, validate, doc, True)

    def test_valid_fixture(self):
        self.assertEqual(validate(synthetic(), True), '13')

    def test_missing_data(self):
        for field in ['rect','pivot','anchor']:
            d = synthetic()
            d['parts']['earL'][field] = None
            self.assertRaises(ValueError, validate, d)

    def test_bounds_and_identity(self):
        for patch in [dict(rect=[8,0,1,1]),dict(rect=[0,0,0,1]),
                      dict(sheet='14'),dict(pivot=[.5,-.1]),dict(anchor=[1.1,0])]:
            d = synthetic()
            d['parts']['tail'].update(patch)
            self.assertRaises(ValueError, validate, d)
        d = synthetic()
        d['breed'] = 'siamese'
        self.assertRaises(ValueError, validate, d)

    def test_missing_slot(self):
        d = synthetic()
        del d['parts']['body']
        self.assertRaises(ValueError, validate, d)


if __name__ == '__main__':
    unittest.main()
