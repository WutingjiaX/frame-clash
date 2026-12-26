"""Run inside Blender after qa/nu-clearance.mjs. All transforms are head-local."""
import json
from pathlib import Path

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np


def triangles(name):
    mesh = bpy.data.objects[name].data
    mesh.calc_loop_triangles()
    # Blender basis to the +Y up, +Z forward basis used by the game.
    vertices = np.array([(v.co.x, v.co.z, -v.co.y) for v in mesh.vertices])
    indices = np.array([t.vertices[:] for t in mesh.loop_triangles], dtype=np.int32)
    return vertices, indices


def tree(points, faces):
    return BVHTree.FromPolygons(points.tolist(), faces.tolist(), all_triangles=True)


def check(poses):
    vertices, faces = triangles('head')
    # Only the spindle can enter the chest. Circumscribe its sleeve and
    # the short bearing directly above it, retaining the jaw and nape.
    x, y, z = vertices.T
    post = (y < -.152) & (x*x + (z+.009)**2 < .125**2)
    socket = post[faces].all(axis=1)
    assert 0 < socket.sum() < len(faces)
    helmet = tree(vertices, faces)
    low, high = vertices.min(axis=0), vertices.max(axis=0)
    parts = {name: triangles(name) for name in poses[0]['relative']}
    assert set(parts) == {'chest', 'pauldronL', 'pauldronR', 'backpack', 'binderL', 'binderR'}
    for pose in poses:
        for name, (points, tris) in parts.items():
            local = np.array(pose['relative'][name]).reshape((4, 4)).T
            xyz = points @ local[:3, :3].T + local[:3, 3]
            if (xyz.min(axis=0) > high).any() or (xyz.max(axis=0) < low).any():
                continue
            boxes = xyz[tris]
            mask = ((boxes.max(axis=1) >= low) & (boxes.min(axis=1) <= high)).all(axis=1)
            if not mask.any():
                continue
            for h, _ in helmet.overlap(tree(xyz, tris[mask])):
                if name != 'chest' or not socket[h]:
                    raise AssertionError((pose['take'], pose['tick'], name, h, vertices[faces[h]]))
    print('Helmet clearance OK:', len(poses), 'poses against', len(parts), 'rigid links')


if __name__ == '__main__':
    check(json.loads(Path('shots/nu-poses.json').read_text()))
