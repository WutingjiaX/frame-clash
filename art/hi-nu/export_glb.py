"""Export the editable .blend or a freshly authored scene to a standalone GLB."""
import json
import os
import struct
from pathlib import Path

import bpy


def export(target, generated=None, require_ao=True):
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()
    target.mkdir(parents=True, exist_ok=True)
    glb = target / 'Hi-Nu.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(glb), export_format='GLB', export_animations=True,
        export_animation_mode='NLA_TRACKS', export_yup=True,
        export_force_sampling=True, export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_extras=False,
        export_cameras=False, export_lights=False)
    data = glb.read_bytes()
    doc = json.loads(data[20:20+struct.unpack_from('<I', data, 12)[0]])
    nodes = {n['name'] for n in doc['nodes']}
    clips = {c['name'] for c in doc['animations']}
    if generated is not None:
        assert nodes == set(generated), nodes.symmetric_difference(generated)
    required = set('Hull pelvis chest head backpack rifle barrel shield'.split())
    for stem in 'thigh shin foot upperArm forearm hand pauldron jet skirt tank binder'.split():
        required.update(stem + side for side in 'LR')
    for stem in ('fin', 'leafA', 'leafB'):
        required.update(stem + str(i) for i in range(6))
    assert required <= nodes, 'Missing rigid links: ' + str(required - nodes)
    tracks = set(('Hover Boost Brake Settle Guard Fire Siege Stagger Release Unfold '
                  'Cross Reverse Breaker Rising Pierce').split())
    assert tracks <= clips, 'Missing NLA tracks: ' + str(tracks - clips)
    if require_ao:
        for mesh in doc['meshes']:
            assert all('COLOR_0' in p['attributes'] for p in mesh['primitives']), mesh['name']
    print('EXPORT', len(nodes), 'nodes', len(doc['meshes']), 'meshes',
          len(doc['materials']), 'surfaces', len(clips), 'clips', len(data), 'bytes')
    print('MOTION', sorted(clips))


if __name__ == '__main__':
    export(Path(os.environ.get('HINU_OUT', Path(__file__).resolve().parent/'out')).resolve())
