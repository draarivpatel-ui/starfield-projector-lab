import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDomeMesh, generateCollarMesh } from '../src/geometry.js';
import { encodeBinaryStl, parseBinaryStl, validateBinaryStl, validateWatertightMesh } from '../src/stl.js';
import { exportDomeSvg, validateSvg } from '../src/svg.js';

test('dome binary STL is watertight, consistently oriented, positive-volume, and deterministic', () => {
  const mesh = generateDomeMesh();
  const direct = validateWatertightMesh(mesh.triangles);
  assert.equal(direct.valid, true, JSON.stringify(direct));
  assert.ok(direct.volume > 0);
  const first = encodeBinaryStl(mesh, 'test-dome');
  const second = encodeBinaryStl(generateDomeMesh(), 'test-dome');
  assert.deepEqual(second, first, 'binary STL bytes must be deterministic');
  const parsed = parseBinaryStl(first);
  assert.equal(parsed.triangleCount, mesh.triangles.length);
  const roundTrip = validateBinaryStl(first);
  assert.equal(roundTrip.valid, true, roundTrip.error || JSON.stringify(roundTrip.mesh));
  assert.equal(first.length, 84 + mesh.triangles.length * 50);
});

test('collar binary STL is watertight and positive-volume', () => {
  const collar = generateCollarMesh();
  const encoded = encodeBinaryStl(collar, 'test-collar');
  const report = validateBinaryStl(encoded);
  assert.equal(report.valid, true, report.error || JSON.stringify(report.mesh));
  assert.ok(report.mesh.volume > 0);
});

test('binary STL validator rejects truncated or malformed buffers', () => {
  const collar = generateCollarMesh();
  const encoded = encodeBinaryStl(collar, 'truncation-target');
  assert.equal(validateBinaryStl(encoded.subarray(0, encoded.length - 1)).valid, false);
  assert.equal(validateBinaryStl(Buffer.alloc(20)).valid, false);
});

test('SVG gore/mask export is deterministic, local-only, and millimetre scaled', () => {
  const first = exportDomeSvg();
  const second = exportDomeSvg();
  assert.equal(first, second);
  const report = validateSvg(first);
  assert.equal(report.valid, true, JSON.stringify(report));
  assert.equal(report.externalReferences, false);
  assert.ok(first.includes('mm'));
  assert.ok(first.includes('plan-view-aperture-mask'));
  assert.ok(first.includes('dome-gore-template'));
  assert.ok(!first.includes('C:\\') && !first.includes('/Users/'));
});
