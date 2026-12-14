import json
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from audit import B, escape, inspect, scan


class Budget(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.directory = self.root/'www/assets/models'
        self.directory.mkdir(parents=True)
        self.file = self.directory/'town_front_bench.glb'

    def make(self, count=24000, mode=4, indexed=True, size=None, image=False):
        prim = {'attributes': {'POSITION': 0}, 'mode': mode}
        if indexed:
            prim['indices'] = 1
        g = {'asset': {'version':'2.0'}, 'meshes':[{'primitives':[prim]}],
             'accessors':[{'count':3 if indexed else count},{'count':count}]}
        data = b''
        if image:
            data = b'\x89PNG\r\n\x1a\n'+bytes(8)+struct.pack('>II',2048,1024)
            g.update(images=[{'bufferView':0}],bufferViews=[{'buffer':0,'byteLength':len(data)}])
        j = json.dumps(g).encode()
        j += b' '*(-len(j)%4)
        length = size or 28+len(j)+len(data)
        with self.file.open('wb') as f:
            f.write(struct.pack('<4sIII4s',b'glTF',2,length,len(j),b'JSON')+j)
            f.write(struct.pack('<I4s',length-28-len(j),b'BIN\0')+data)
            f.truncate(length)
        return inspect(self.file,'town_front_bench')

    def test_boundary(self):
        self.assertFalse(self.make()['warnings'])
        self.assertIn('8001',self.make(24003)['warnings'][0])

    def test_nonindexed_strip_fan(self):
        for mode in (5,6):
            self.assertEqual(self.make(11,mode,False)['triangles'],9)
        self.assertEqual(self.make(12,4,False)['triangles'],4)

    def test_large_faces(self):
        for n in (4993102,4875088):
            self.assertIn('BLOCK triangles',self.make(n*3)['warnings'][0])

    def test_bytes(self):
        self.assertFalse(self.make(size=B['hardBytes'])['warnings'][0].startswith('BLOCK'))
        self.assertIn('BLOCK bytes',self.make(size=B['hardBytes']+4)['warnings'][0])

    def test_texture(self):
        self.assertIn('texture edge',self.make(image=True)['warnings'][0])

    def test_bad_format(self):
        self.file.write_bytes(b'glTF')
        self.assertIn('unreadable',inspect(self.file,'main')['warnings'][0])

    def test_manifest(self):
        (self.directory/'town.json').write_text(json.dumps({'ready':['shops_flower_cart'],
            'recheck':{'shops_flower_cart':{'passed':' '}}}))
        report = scan(self.root,[],None)
        self.assertIn('blocked town ready: shops_flower_cart',report['warnings'])
        self.assertIn('missing town_shops_flower_cart.glb',report['warnings'])

    def test_annotations(self):
        self.make(24003)
        for strict in (False,True):
            cmd = [sys.executable,str(Path(__file__).with_name('audit.py')),str(self.file)]
            r = subprocess.run(cmd+(['--strict'] if strict else []),capture_output=True)
            self.assertEqual(r.returncode,int(strict))
            self.assertIn(b'::warning',r.stderr)
            self.assertEqual(json.loads(r.stdout)['models'][0]['triangles'],8001)
        self.assertEqual(escape('%\r\n'),'%25%0D%0A')


if __name__ == '__main__':
    unittest.main()
