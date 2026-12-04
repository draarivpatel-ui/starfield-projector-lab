function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function triangleNormal(a, b, c) {
  const n = cross(subtract(b, a), subtract(c, a));
  const length = Math.hypot(n[0], n[1], n[2]);
  return length > 0 ? n.map((v) => v / length) : [0, 0, 0];
}

/** Encode a mesh as a binary STL Buffer. */
export function encodeBinaryStl(mesh, name = mesh.kind || 'starfield-mesh') {
  const count = mesh.triangles.length;
  const buffer = Buffer.alloc(84 + count * 50);
  const safeName = Buffer.from(String(name).replace(/[^\x20-\x7e]/g, ' ').slice(0, 78), 'ascii');
  safeName.copy(buffer, 0);
  buffer.writeUInt32LE(count, 80);
  let offset = 84;
  for (const tri of mesh.triangles) {
    const normal = triangleNormal(tri[0], tri[1], tri[2]);
    for (const value of normal) {
      buffer.writeFloatLE(value, offset);
      offset += 4;
    }
    for (const vertex of tri) {
      for (let axis = 0; axis < 3; axis += 1) {
        buffer.writeFloatLE(vertex[axis], offset);
        offset += 4;
      }
    }
    buffer.writeUInt16LE(0, offset);
    offset += 2;
  }
  return buffer;
}

export function parseBinaryStl(buffer) {
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
  if (buffer.length < 84) throw new Error('binary STL shorter than header');
  const count = buffer.readUInt32LE(80);
  const expected = 84 + count * 50;
  if (buffer.length !== expected) throw new Error(`binary STL byte length mismatch: got ${buffer.length}, expected ${expected}`);
  const triangles = [];
  let offset = 84;
  for (let i = 0; i < count; i += 1) {
    offset += 12;
    const tri = [];
    for (let v = 0; v < 3; v += 1) {
      tri.push([buffer.readFloatLE(offset), buffer.readFloatLE(offset + 4), buffer.readFloatLE(offset + 8)]);
      offset += 12;
    }
    triangles.push(tri);
    offset += 2;
  }
  return { triangleCount: count, triangles };
}

function vertexKey(v) {
  return `${v[0].toPrecision(8)}|${v[1].toPrecision(8)}|${v[2].toPrecision(8)}`;
}

function edgeKeys(a, b) {
  const ka = vertexKey(a);
  const kb = vertexKey(b);
  return {
    undirected: ka < kb ? `${ka}--${kb}` : `${kb}--${ka}`,
    directed: `${ka}>>${kb}`
  };
}

export function validateWatertightMesh(triangles) {
  const edgeMap = new Map();
  let volume = 0;
  let minArea = Infinity;
  let degenerate = 0;
  for (const tri of triangles) {
    const ab = subtract(tri[1], tri[0]);
    const ac = subtract(tri[2], tri[0]);
    const twiceAreaVector = cross(ab, ac);
    const area = Math.hypot(...twiceAreaVector) / 2;
    minArea = Math.min(minArea, area);
    if (area < 1e-8) degenerate += 1;
    volume += dot(tri[0], cross(tri[1], tri[2])) / 6;
    for (let e = 0; e < 3; e += 1) {
      const a = tri[e];
      const b = tri[(e + 1) % 3];
      const keys = edgeKeys(a, b);
      if (!edgeMap.has(keys.undirected)) edgeMap.set(keys.undirected, { count: 0, directions: new Set() });
      const edge = edgeMap.get(keys.undirected);
      edge.count += 1;
      edge.directions.add(keys.directed);
    }
  }
  let nonManifoldEdges = 0;
  let inconsistentlyOrientedEdges = 0;
  for (const edge of edgeMap.values()) {
    if (edge.count !== 2) nonManifoldEdges += 1;
    else if (edge.directions.size !== 2) inconsistentlyOrientedEdges += 1;
  }
  return {
    valid: nonManifoldEdges === 0 && inconsistentlyOrientedEdges === 0 && degenerate === 0 && volume > 0,
    triangleCount: triangles.length,
    edgeCount: edgeMap.size,
    nonManifoldEdges,
    inconsistentlyOrientedEdges,
    degenerate,
    minArea,
    volume
  };
}

export function validateBinaryStl(buffer) {
  try {
    const parsed = parseBinaryStl(buffer);
    const mesh = validateWatertightMesh(parsed.triangles);
    return { valid: mesh.valid, parsed, mesh };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}
