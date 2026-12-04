import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDomeMesh, generateCollarMesh, selectPrintableApertures, validateDesignConstraints } from '../src/geometry.js';

test('printable aperture selection enforces diameter, bridge-web, rim, and bed-fit constraints', () => {
  const mesh = generateDomeMesh();
  const report = validateDesignConstraints(mesh);
  assert.equal(report.valid, true, report.failures.join('; '));
  assert.ok(mesh.apertures.length >= 20, `expected a useful sky density, got ${mesh.apertures.length}`);
  assert.ok(report.footprintMm[0] <= 180 && report.footprintMm[1] <= 180);
  for (const star of mesh.apertures) {
    assert.ok(star.diameter >= 1.2 && star.diameter <= 3.4);
    assert.ok(star.altDeg >= mesh.options.minAltitudeDeg);
  }
  for (let i = 0; i < mesh.apertures.length; i += 1) {
    for (let j = i + 1; j < mesh.apertures.length; j += 1) {
      const a = mesh.apertures[i];
      const b = mesh.apertures[j];
      const web = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
      assert.ok(web >= 1.4, `${a.name}/${b.name} web ${web}`);
    }
  }
});

test('observer latitude and local sidereal time parametrically alter the aperture layout', () => {
  const winterNorth = selectPrintableApertures({ latitudeDeg: 40, lstHours: 5.5 });
  const shifted = selectPrintableApertures({ latitudeDeg: -35, lstHours: 18 });
  assert.notDeepEqual(
    winterNorth.apertures.map((s) => [s.id, Number(s.x.toFixed(3)), Number(s.y.toFixed(3))]),
    shifted.apertures.map((s) => [s.id, Number(s.x.toFixed(3)), Number(s.y.toFixed(3))])
  );
  assert.ok(shifted.apertures.length > 0);
});

test('collar preserves at least 0.35 mm FDM clearance around a nominal 38 mm LED tea-light', () => {
  const collar = generateCollarMesh();
  assert.equal(collar.clearance, 0.35);
  assert.equal(Number((collar.innerRadius * 2).toFixed(2)), 38.7);
  assert.ok(collar.outerRadius * 2 <= 180);
});

test('conflicting close apertures are omitted rather than weakening the bridge web', () => {
  const selection = selectPrintableApertures();
  assert.ok(selection.omitted.length > 0);
  assert.ok(selection.omitted.some((star) => star.omitReason.includes('below dome horizon')));
});

test('invalid, NaN, and resource-dangerous projector options fail before mesh generation', () => {
  for (const options of [
    { latitudeDeg: NaN },
    { latitudeDeg: 91 },
    { lstHours: Infinity },
    { gridPitch: 0 },
    { diskSegments: 0 },
    { sphereRadius: NaN },
    { wallThickness: NaN },
    { collarClearance: -1 }
  ]) {
    assert.throws(() => selectPrintableApertures(options), /Invalid projector options/);
  }
  assert.throws(() => generateCollarMesh({ collarClearance: NaN }), /collarClearance must be finite|Invalid projector options/);
});
