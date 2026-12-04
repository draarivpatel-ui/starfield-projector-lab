import test from 'node:test';
import assert from 'node:assert/strict';
import { equatorialToHorizontal, horizontalToUnitVector, apertureDiameterForMagnitude } from '../src/astronomy.js';

const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('RA/Dec to Alt/Az is exact on the local meridian', () => {
  const result = equatorialToHorizontal({ raHours: 6.7525, decDeg: -16.7161, lstHours: 6.7525, latitudeDeg: 40 });
  close(result.altDeg, 33.2839, 1e-9);
  close(result.azDeg, 180, 1e-9);
});

test('east and west hour angles produce mathematically consistent horizon vectors', () => {
  const base = { raHours: 5, decDeg: 10, lstHours: 5, latitudeDeg: 40 };
  const east = equatorialToHorizontal({ ...base, lstHours: 4 });
  const west = equatorialToHorizontal({ ...base, lstHours: 6 });
  assert.ok(east.azDeg < 180, `rising object azimuth ${east.azDeg}`);
  assert.ok(west.azDeg > 180, `setting object azimuth ${west.azDeg}`);
  close(east.altDeg, west.altDeg, 1e-10);
  const unit = horizontalToUnitVector(east.altDeg, east.azDeg);
  close(Math.hypot(...unit), 1, 1e-12);
});

test('circumpolar pole behavior is stable and azimuth is normalized', () => {
  const polaris = equatorialToHorizontal({ raHours: 2.5303, decDeg: 89.2641, lstHours: 0, latitudeDeg: 40 });
  assert.ok(polaris.altDeg > 39 && polaris.altDeg < 40.8, `Polaris altitude ${polaris.altDeg}`);
  assert.ok(polaris.azDeg >= 0 && polaris.azDeg < 360);
  const southern = equatorialToHorizontal({ raHours: 6, decDeg: -60, lstHours: 6, latitudeDeg: -35 });
  close(southern.altDeg, 65, 1e-9);
});

test('visual magnitude maps monotonically to printable aperture diameters', () => {
  close(apertureDiameterForMagnitude(-2), 3.4, 1e-12);
  assert.ok(apertureDiameterForMagnitude(-1.44) <= 3.4);
  close(apertureDiameterForMagnitude(10), 1.2, 1e-12);
  const bright = apertureDiameterForMagnitude(0);
  const faint = apertureDiameterForMagnitude(3);
  assert.ok(bright > faint, `${bright} should exceed ${faint}`);
  assert.ok(faint >= 1.2 && bright <= 3.4);
});
