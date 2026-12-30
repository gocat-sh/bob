import { Vector3, Matrix4, Quaternion, Box3 } from './math.mjs';

function readAccessorCount(g, ext) {
  const attrs = ext?.attributes;
  if (!attrs) return 1;
  for (const key of ['TRANSLATION', 'SCALE', 'ROTATION']) {
    const idx = attrs[key];
    if (idx != null && g.accessors?.[idx]?.count != null) {
      return Math.max(1, g.accessors[idx].count);
    }
  }
  return 1;
}

// Parse GLB 2.0 header, scene hierarchy, instancing, triangle count, bounds, and animation clips.
export function inspect(bytes, { lenient = false } = {}) {
  const b = Buffer.from(bytes);
  if (
    b.length < 28 ||
    b.toString('ascii', 0, 4) !== 'glTF' ||
    b.readUInt32LE(4) !== 2 ||
    b.readUInt32LE(8) !== b.length ||
    b.toString('ascii', 16, 20) !== 'JSON'
  ) {
    throw Error('Invalid GLB 2.0');
  }
  const jsonLen = b.readUInt32LE(12);
  const end = 20 + jsonLen;
  const g = JSON.parse(b.toString('utf8', 20, end));
  const hasBin = end + 8 <= b.length && b.toString('ascii', end + 4, end + 7) === 'BIN';
  if (!lenient && (!hasBin || g.buffers?.some(x => x.uri) || g.images?.some(x => x.uri))) {
    throw Error('Expected a self-contained GLB');
  }

  const box = new Box3();
  const p = new Vector3();
  const corner = new Vector3();
  const visited = new Set();
  let triangles = 0;
  let parts = 0;
  let positions = 0;

  function expandAccessorBounds(a, world) {
    if (!Array.isArray(a?.min) || !Array.isArray(a?.max) || a.min.length < 3 || a.max.length < 3) return;
    for (let dx = 0; dx < 2; dx++) {
      for (let dy = 0; dy < 2; dy++) {
        for (let dz = 0; dz < 2; dz++) {
          corner
            .set(dx ? a.max[0] : a.min[0], dy ? a.max[1] : a.min[1], dz ? a.max[2] : a.min[2])
            .applyMatrix4(world);
          box.expandByPoint(corner);
        }
      }
    }
  }

  function visit(id, parent) {
    if (visited.has(id)) {
      if (lenient) return;
      throw Error('Invalid scene hierarchy');
    }
    visited.add(id);
    const n = g.nodes?.[id];
    if (!n) return;
    const local = n.matrix
      ? new Matrix4().fromArray(n.matrix)
      : new Matrix4().compose(
          new Vector3(...(n.translation ?? [0, 0, 0])),
          new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
          new Vector3(...(n.scale ?? [1, 1, 1])),
        );
    const world = new Matrix4().multiplyMatrices(parent, local);
    if (n.mesh != null && g.meshes?.[n.mesh]) {
      const gpuInst = n.extensions?.EXT_mesh_gpu_instancing;
      const copies = gpuInst ? readAccessorCount(g, gpuInst) : 1;
      parts += copies;
      for (const prim of g.meshes[n.mesh].primitives ?? []) {
        const mode = prim.mode ?? 4;
        const a = prim.attributes?.POSITION != null ? g.accessors?.[prim.attributes.POSITION] : null;
        if (!a) {
          if (!lenient) throw Error('Missing POSITION attribute');
          continue;
        }
        if (mode !== 4) {
          if (!lenient) throw Error('Expected triangle mesh primitives');
          expandAccessorBounds(a, world);
          continue;
        }
        const idxCount = prim.indices != null ? g.accessors?.[prim.indices]?.count : a.count;
        if (Number.isFinite(idxCount)) triangles += (idxCount / 3) * copies;

        const v = a.bufferView != null ? g.bufferViews?.[a.bufferView] : null;
        const canReadVerts =
          hasBin &&
          v &&
          a.componentType === 5126 &&
          a.type === 'VEC3' &&
          !prim.extensions?.KHR_draco_mesh_compression;
        if (!canReadVerts) {
          if (!lenient) throw Error('Expected uncompressed float VEC3 positions');
          expandAccessorBounds(a, world);
          continue;
        }
        positions += a.count;
        if (positions > 30e6) {
          if (!lenient) throw Error('Too many vertices to inspect');
          expandAccessorBounds(a, world);
          continue;
        }
        const start = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
        const stride = v.byteStride ?? 12;
        if (start + Math.max(0, a.count - 1) * stride + 12 > b.length) {
          if (!lenient) throw Error('Truncated vertex buffer');
          expandAccessorBounds(a, world);
          continue;
        }
        for (let i = 0; i < a.count; i++) {
          const off = start + i * stride;
          box.expandByPoint(
            p.set(b.readFloatLE(off), b.readFloatLE(off + 4), b.readFloatLE(off + 8)).applyMatrix4(world),
          );
        }
      }
    }
    for (const child of n.children ?? []) visit(child, world);
  }

  const sceneNodes = g.scenes?.[g.scene ?? 0]?.nodes ?? [];
  for (const id of sceneNodes) visit(id, new Matrix4());
  triangles = Math.round(triangles);
  const size = box.isEmpty() ? null : box.getSize(p).toArray().map(x => +x.toFixed(5));
  if (!lenient && (!Number.isSafeInteger(triangles) || triangles <= 0 || box.isEmpty() || !size?.every(Number.isFinite))) {
    throw Error('Empty or invalid geometry');
  }
  const clips = (g.animations ?? []).map((a, i) => a.name || `Animation ${i + 1}`);
  return {
    triangles: Number.isFinite(triangles) ? triangles : 0,
    parts,
    meshes: g.meshes?.length ?? 0,
    materials: g.materials?.length ?? 0,
    bytes: b.length,
    size: size?.every(Number.isFinite) ? size : [0, 0, 0],
    base: box.isEmpty() ? 0 : +box.min.y.toFixed(5),
    clips,
  };
}
