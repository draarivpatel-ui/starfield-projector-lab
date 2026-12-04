import { STAR_CATALOG } from './star-catalog.js';
import { equatorialToHorizontal, horizontalToUnitVector, apertureDiameterForMagnitude } from './astronomy.js';

export const DEFAULT_OPTIONS = Object.freeze({
  latitudeDeg: 40,
  lstHours: 5.5,
  sphereRadius: 90,
  minAltitudeDeg: 20,
  wallThickness: 2.4,
  minWallThickness: 2.0,
  minBridgeWeb: 1.4,
  collarClearance: 0.35,
  gridPitch: 0.5,
  apertureReliefMargin: 0.8,
  bedX: 180,
  bedY: 180,
  diskSegments: 128,
  minApertureDiameter: 1.2,
  maxApertureDiameter: 3.4
});

export function normalizeProjectorOptions(options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const errors = [];
  for (const key of ['latitudeDeg', 'lstHours', 'sphereRadius', 'minAltitudeDeg', 'wallThickness', 'minWallThickness', 'minBridgeWeb', 'collarClearance', 'gridPitch', 'apertureReliefMargin', 'bedX', 'bedY', 'diskSegments', 'minApertureDiameter', 'maxApertureDiameter']) {
    if (!Number.isFinite(opts[key])) errors.push(`${key} must be finite`);
  }
  if (errors.length === 0) {
    if (Math.abs(opts.latitudeDeg) > 89.9) errors.push('latitudeDeg must be within ±89.9 degrees');
    if (Math.abs(opts.lstHours) > 1e6) errors.push('lstHours must be within ±1000000 hours');
    if (opts.sphereRadius <= 0) errors.push('sphereRadius must be positive');
    if (opts.minAltitudeDeg < 0 || opts.minAltitudeDeg >= 85) errors.push('minAltitudeDeg must be in the 0..85 degree range');
    if (opts.minWallThickness < 2.0) errors.push('minWallThickness must be at least 2.0 mm');
    if (opts.wallThickness < opts.minWallThickness || opts.wallThickness >= opts.sphereRadius) errors.push('wallThickness must meet the structural minimum and stay below sphereRadius');
    if (opts.minBridgeWeb < 0) errors.push('minBridgeWeb must be non-negative');
    if (opts.collarClearance < 0.35) errors.push('collarClearance must be at least 0.35 mm');
    if (opts.gridPitch < 0.1 || opts.gridPitch > 5) errors.push('gridPitch must be in the 0.1..5 mm range');
    if (!Number.isInteger(opts.diskSegments) || opts.diskSegments < 16 || opts.diskSegments > 512) errors.push('diskSegments must be an integer in the 16..512 range');
    if (opts.apertureReliefMargin < 0) errors.push('apertureReliefMargin must be non-negative');
    if (opts.bedX <= 0 || opts.bedY <= 0) errors.push('bed dimensions must be positive');
    if (opts.minApertureDiameter < 1.2 || opts.maxApertureDiameter > 3.4 || opts.minApertureDiameter >= opts.maxApertureDiameter) errors.push('aperture diameters must stay ordered within the printable 1.2..3.4 mm range');
    if (errors.length === 0) {
      const radiusLimit = opts.sphereRadius * Math.cos((opts.minAltitudeDeg * Math.PI) / 180);
      if (!(radiusLimit > 0)) errors.push('dome cap radius must be positive');
      else if (radiusLimit * 2 > Math.min(opts.bedX, opts.bedY)) errors.push('dome footprint exceeds the configured print bed before mesh generation');
    }
  }
  if (errors.length) throw new Error(`Invalid projector options: ${errors.join('; ')}`);
  return opts;
}

function keyPoint2(p) {
  return `${Math.round(p[0] * 1e7)},${Math.round(p[1] * 1e7)}`;
}

function polygonArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

function clipConvexPolygon(subject, clip) {
  let output = subject.slice();
  for (let i = 0; i < clip.length && output.length > 0; i += 1) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const input = output;
    output = [];
    const inside = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-10;
    const intersect = (p, q) => {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-14) return q;
      const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den;
      return [p[0] + t * dx, p[1] + t * dy];
    };
    for (let j = 0; j < input.length; j += 1) {
      const current = input[j];
      const previous = input[(j + input.length - 1) % input.length];
      const currentInside = inside(current);
      const previousInside = inside(previous);
      if (currentInside) {
        if (!previousInside) output.push(intersect(previous, current));
        output.push(current);
      } else if (previousInside) {
        output.push(intersect(previous, current));
      }
    }
  }
  return output.length >= 3 && Math.abs(polygonArea(output)) > 1e-9 ? output : [];
}

function diskPolygon(radius, segments) {
  const poly = [];
  for (let i = 0; i < segments; i += 1) {
    const a = (Math.PI * 2 * i) / segments;
    poly.push([radius * Math.cos(a), radius * Math.sin(a)]);
  }
  return poly;
}

function closestDistanceToSquare(cx, cy, x0, y0, x1, y1) {
  const px = Math.max(x0, Math.min(x1, cx));
  const py = Math.max(y0, Math.min(y1, cy));
  return Math.hypot(cx - px, cy - py);
}

function layoutStars(options = {}) {
  const opts = normalizeProjectorOptions(options);
  const radiusLimit = opts.sphereRadius * Math.cos((opts.minAltitudeDeg * Math.PI) / 180);
  const rows = [];
  for (const star of STAR_CATALOG) {
    const horizontal = equatorialToHorizontal({
      raHours: star.ra,
      decDeg: star.dec,
      lstHours: opts.lstHours,
      latitudeDeg: opts.latitudeDeg
    });
    const unit = horizontalToUnitVector(horizontal.altDeg, horizontal.azDeg);
    const x = opts.sphereRadius * unit[0];
    const y = opts.sphereRadius * unit[1];
    const z = opts.sphereRadius * unit[2];
    const diameter = apertureDiameterForMagnitude(star.mag, opts.minApertureDiameter, opts.maxApertureDiameter);
    rows.push({
      ...star,
      ...horizontal,
      x,
      y,
      z,
      diameter,
      radius: diameter / 2,
      inCap: horizontal.altDeg >= opts.minAltitudeDeg && Math.hypot(x, y) + diameter / 2 + opts.apertureReliefMargin + 1.2 <= radiusLimit
    });
  }
  return { rows, radiusLimit, options: opts };
}

export function selectPrintableApertures(options = {}) {
  const { rows, radiusLimit, options: opts } = layoutStars(options);
  const candidates = rows
    .filter((row) => row.inCap)
    .sort((a, b) => a.mag - b.mag || a.id.localeCompare(b.id));
  const selected = [];
  const omitted = [];
  for (const row of candidates) {
    let reason = null;
    if (Math.hypot(row.x, row.y) + row.radius + opts.apertureReliefMargin + 1.2 > radiusLimit) {
      reason = 'outside cap rim safety margin';
    } else {
      for (const other of selected) {
        const centerDistance = Math.hypot(row.x - other.x, row.y - other.y);
        const web = centerDistance - row.radius - other.radius;
        const reliefDistance = centerDistance - (row.radius + opts.apertureReliefMargin) - (other.radius + opts.apertureReliefMargin);
        if (web < opts.minBridgeWeb || reliefDistance < Math.max(0.2, opts.gridPitch * 2)) {
          reason = `bridge web conflict with ${other.name}`;
          break;
        }
      }
    }
    if (reason) omitted.push({ ...row, omitReason: reason });
    else selected.push(row);
  }
  for (const row of rows.filter((item) => !item.inCap)) {
    omitted.push({ ...row, omitReason: 'below dome horizon for selected latitude/LST' });
  }
  return { apertures: selected, omitted, radiusLimit, options: opts, allStars: rows };
}

function planarBoundaryEdges(triangles) {
  const edges = new Map();
  const add = (a, b) => {
    const ka = keyPoint2(a);
    const kb = keyPoint2(b);
    const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    if (!edges.has(key)) edges.set(key, { count: 0, oriented: [] });
    const record = edges.get(key);
    record.count += 1;
    record.oriented.push([a, b, ka, kb]);
  };
  for (const tri of triangles) {
    add(tri[0], tri[1]);
    add(tri[1], tri[2]);
    add(tri[2], tri[0]);
  }
  return [...edges.values()].filter((edge) => edge.count === 1).map((edge) => edge.oriented[0]);
}

function makePlanarDome(apertures, opts) {
  const grid = opts.gridPitch;
  const radiusLimit = opts.radiusLimit;
  const extent = Math.ceil(radiusLimit / grid) + 1;
  const clip = diskPolygon(radiusLimit, opts.diskSegments);
  const cells = new Map();
  for (let i = -extent; i < extent; i += 1) {
    for (let j = -extent; j < extent; j += 1) {
      const x0 = i * grid;
      const y0 = j * grid;
      const x1 = x0 + grid;
      const y1 = y0 + grid;
      const cx = x0 + grid / 2;
      const cy = y0 + grid / 2;
      const closest = closestDistanceToSquare(0, 0, x0, y0, x1, y1);
      if (closest > radiusLimit + 0.04) continue;
      const square = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const maxRadius = Math.max(...square.map((p) => Math.hypot(p[0], p[1])));
      let poly;
      if (maxRadius < radiusLimit - 0.04) poly = square;
      else poly = clipConvexPolygon(square, clip);
      if (poly.length >= 3 && Math.abs(polygonArea(poly)) > 1e-7) {
        if (polygonArea(poly) < 0) poly.reverse();
        cells.set(`${i},${j}`, { i, j, x0, y0, x1, y1, cx, cy, poly });
      }
    }
  }

  const removal = new Map();
  for (const aperture of apertures) {
    const cutRadius = aperture.radius + opts.apertureReliefMargin;
    const keys = [];
    const span = Math.ceil((cutRadius + grid) / grid) + 1;
    const ci = Math.round(aperture.x / grid - 0.5);
    const cj = Math.round(aperture.y / grid - 0.5);
    for (let i = ci - span; i <= ci + span; i += 1) {
      for (let j = cj - span; j <= cj + span; j += 1) {
        const key = `${i},${j}`;
        const cell = cells.get(key);
        if (!cell) continue;
        if (closestDistanceToSquare(aperture.x, aperture.y, cell.x0, cell.y0, cell.x1, cell.y1) <= cutRadius) {
          keys.push(key);
        }
      }
    }
    if (keys.length < 8) throw new Error(`aperture ${aperture.name} removal stencil too small`);
    removal.set(aperture.id, keys);
    for (const key of keys) cells.delete(key);
  }

  const boundarySeeds = [];
  for (const cell of cells.values()) {
    for (let k = 0; k < cell.poly.length; k += 1) {
      boundarySeeds.push([cell.poly[k], cell.poly[(k + 1) % cell.poly.length]]);
    }
  }
  const incidence = new Map();
  for (const [a, b] of boundarySeeds) {
    const ka = keyPoint2(a);
    const kb = keyPoint2(b);
    const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    if (!incidence.has(key)) incidence.set(key, { count: 0, a, b });
    incidence.get(key).count += 1;
  }

  const triangles = [];
  const addPlanarTri = (a, b, c) => {
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross > 1e-10) triangles.push([a, b, c]);
    else if (cross < -1e-10) triangles.push([a, c, b]);
  };
  for (const cell of cells.values()) {
    const base = cell.poly[0];
    for (let k = 1; k + 1 < cell.poly.length; k += 1) {
      addPlanarTri(base, cell.poly[k], cell.poly[k + 1]);
    }
  }

  const apertureBoundaries = [];
  for (const aperture of apertures) {
    const cutRadius = aperture.radius + opts.apertureReliefMargin;
    const vertexMap = new Map();
    for (const record of incidence.values()) {
      if (record.count !== 1) continue;
      const pa = record.a;
      const pb = record.b;
      const mx = (pa[0] + pb[0]) / 2;
      const my = (pa[1] + pb[1]) / 2;
      if (Math.hypot(mx - aperture.x, my - aperture.y) <= cutRadius + grid * 1.75) {
        vertexMap.set(keyPoint2(pa), pa);
        vertexMap.set(keyPoint2(pb), pb);
      }
    }
    const outer = [...vertexMap.values()]
      .filter((p) => {
        const r = Math.hypot(p[0] - aperture.x, p[1] - aperture.y);
        return r > aperture.radius + 0.15 && r < cutRadius + grid * 1.8;
      })
      .sort((a, b) => Math.atan2(a[1] - aperture.y, a[0] - aperture.x) - Math.atan2(b[1] - aperture.y, b[0] - aperture.x));
    const deduped = [];
    for (const p of outer) {
      const last = deduped[deduped.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-8) deduped.push(p);
    }
    if (deduped.length < 12) throw new Error(`aperture ${aperture.name} boundary reconstruction failed (${deduped.length})`);
    if (polygonArea(deduped) < 0) deduped.reverse();
    const n = deduped.length;
    const inner = deduped.map((p) => {
      const angle = Math.atan2(p[1] - aperture.y, p[0] - aperture.x);
      return [aperture.x + aperture.radius * Math.cos(angle), aperture.y + aperture.radius * Math.sin(angle)];
    });
    for (let k = 0; k < n; k += 1) {
      const kn = (k + 1) % n;
      addPlanarTri(deduped[k], deduped[kn], inner[kn]);
      addPlanarTri(deduped[k], inner[kn], inner[k]);
    }
    const minBoundaryRadius = Math.min(...deduped.map((p) => Math.hypot(p[0] - aperture.x, p[1] - aperture.y)));
    apertureBoundaries.push({ aperture, outer: deduped, inner, minBoundaryRadius, segments: n });
  }

  return { triangles, apertureBoundaries };
}

function indexedPlanarMesh(triangles) {
  const points = [];
  const lookup = new Map();
  const indexFor = (p) => {
    const key = keyPoint2(p);
    if (!lookup.has(key)) {
      lookup.set(key, points.length);
      points.push([p[0], p[1]]);
    }
    return lookup.get(key);
  };
  return {
    points,
    lookup,
    triangles: triangles.map((tri) => tri.map(indexFor))
  };
}

export function generateDomeMesh(options = {}) {
  const selection = selectPrintableApertures(options);
  const opts = selection.options;
  const planar = makePlanarDome(selection.apertures, { ...opts, radiusLimit: selection.radiusLimit });
  const indexed = indexedPlanarMesh(planar.triangles);
  const R = opts.sphereRadius;
  const Ri = R - opts.wallThickness;
  const zOuter = (x, y) => Math.sqrt(Math.max(0, R * R - x * x - y * y));
  const zInner = (x, y) => Math.sqrt(Math.max(0, Ri * Ri - x * x - y * y));
  const outer = indexed.points.map(([x, y]) => [x, y, zOuter(x, y)]);
  const inner = indexed.points.map(([x, y]) => [x, y, zInner(x, y)]);
  const triangles = [];
  for (const tri of indexed.triangles) {
    triangles.push([outer[tri[0]], outer[tri[1]], outer[tri[2]]]);
    triangles.push([inner[tri[0]], inner[tri[2]], inner[tri[1]]]);
  }
  const boundaries = planarBoundaryEdges(planar.triangles);
  for (const [a2, b2] of boundaries) {
    const ia = indexed.lookup.get(keyPoint2(a2));
    const ib = indexed.lookup.get(keyPoint2(b2));
    const oa = outer[ia];
    const ob = outer[ib];
    const na = inner[ia];
    const nb = inner[ib];
    triangles.push([oa, na, nb]);
    triangles.push([oa, nb, ob]);
  }
  return {
    kind: 'starfield-projector-dome',
    triangles,
    apertures: selection.apertures,
    omitted: selection.omitted,
    apertureBoundaries: planar.apertureBoundaries,
    planar,
    options: opts,
    radiusLimit: selection.radiusLimit
  };
}

function pointInTriangle2(p, a, b, c) {
  const area = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
  const a1 = area(p, a, b);
  const a2 = area(p, b, c);
  const a3 = area(p, c, a);
  return a1 >= -1e-10 && a2 >= -1e-10 && a3 >= -1e-10;
}

function triangulatePolygon2(poly) {
  const remaining = poly.map((_, index) => index);
  const output = [];
  let guard = 0;
  while (remaining.length > 3 && guard < 1000) {
    guard += 1;
    let clipped = false;
    for (let i = 0; i < remaining.length; i += 1) {
      const ia = remaining[(i + remaining.length - 1) % remaining.length];
      const ib = remaining[i];
      const ic = remaining[(i + 1) % remaining.length];
      const a = poly[ia];
      const b = poly[ib];
      const c = poly[ic];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-10) continue;
      let contains = false;
      for (const index of remaining) {
        if (index === ia || index === ib || index === ic) continue;
        if (pointInTriangle2(poly[index], a, b, c)) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        output.push([ia, ib, ic]);
        remaining.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) throw new Error('profile end-cap triangulation failed');
  }
  if (remaining.length === 3) output.push([remaining[0], remaining[1], remaining[2]]);
  return output;
}

function revolutionProfileMesh(profile, segments = 96, kind = 'collar', angleSpanDeg = 360) {
  const triangles = [];
  const full = Math.abs(angleSpanDeg - 360) < 1e-9;
  const span = (angleSpanDeg * Math.PI) / 180;
  const steps = full ? segments : segments;
  const pointAt = (r, z, step) => {
    const a = (span * step) / steps;
    return [r * Math.cos(a), r * Math.sin(a), z];
  };
  const lastStep = full ? segments : segments;
  for (let e = 0; e < profile.length; e += 1) {
    const p0 = profile[e];
    const p1 = profile[(e + 1) % profile.length];
    for (let s = 0; s < lastStep; s += 1) {
      const sn = full ? (s + 1) % segments : s + 1;
      if (!full && sn > segments) continue;
      const p0a = pointAt(p0[0], p0[1], s);
      const p0b = pointAt(p0[0], p0[1], sn);
      const p1a = pointAt(p1[0], p1[1], s);
      const p1b = pointAt(p1[0], p1[1], sn);
      triangles.push([p0a, p1b, p1a]);
      triangles.push([p0a, p0b, p1b]);
    }
  }
  if (!full) {
    const capTriangles = triangulatePolygon2(profile);
    const capPoint = (index, step) => pointAt(profile[index][0], profile[index][1], step);
    for (const tri of capTriangles) {
      triangles.push([capPoint(tri[0], 0), capPoint(tri[1], 0), capPoint(tri[2], 0)]);
      triangles.push([capPoint(tri[0], segments), capPoint(tri[2], segments), capPoint(tri[1], segments)]);
    }
  }
  return { kind, triangles, profile, segments, angleSpanDeg };
}

export function generateCollarMesh(options = {}) {
  const opts = normalizeProjectorOptions(options);
  const teaLightRadius = 19;
  const innerRadius = teaLightRadius + opts.collarClearance;
  const outerRadius = innerRadius + 8.65;
  const height = 12;
  const profile = [
    [innerRadius, 0],
    [outerRadius, 0],
    [outerRadius, height],
    [innerRadius + 1.55, height],
    [innerRadius + 1.55, height - 1.3],
    [innerRadius + 0.42, height - 2.15],
    [innerRadius + 0.42, height - 4.1],
    [innerRadius, height - 4.75]
  ];
  const mesh = revolutionProfileMesh(profile, 96, 'snap-fit-led-tealight-baffle-collar', 336);
  mesh.innerRadius = innerRadius;
  mesh.outerRadius = outerRadius;
  mesh.height = height;
  mesh.clearance = opts.collarClearance;
  return mesh;
}

export function validateDesignConstraints(mesh) {
  const failures = [];
  const opts = mesh.options || { ...DEFAULT_OPTIONS };
  for (const aperture of mesh.apertures || []) {
    if (aperture.diameter < 1.2 - 1e-9 || aperture.diameter > 3.4 + 1e-9) failures.push(`${aperture.name}: aperture diameter outside printable range`);
    if (Math.hypot(aperture.x, aperture.y) + aperture.radius > mesh.radiusLimit + 1e-9) failures.push(`${aperture.name}: aperture outside cap`);
  }
  for (let i = 0; i < (mesh.apertures || []).length; i += 1) {
    for (let j = i + 1; j < mesh.apertures.length; j += 1) {
      const a = mesh.apertures[i];
      const b = mesh.apertures[j];
      const web = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
      if (web < opts.minBridgeWeb - 1e-9) failures.push(`${a.name}/${b.name}: bridge web ${web.toFixed(3)}mm`);
    }
  }
  const diameter = mesh.radiusLimit * 2;
  if (diameter > opts.bedX + 1e-9 || diameter > opts.bedY + 1e-9) failures.push(`bed footprint ${diameter.toFixed(2)}mm exceeds 180mm`);
  if (opts.wallThickness < opts.minWallThickness - 1e-9) failures.push('wall thickness below 2.0mm');
  return { valid: failures.length === 0, failures, footprintMm: [diameter, diameter], apertureCount: mesh.apertures.length };
}
