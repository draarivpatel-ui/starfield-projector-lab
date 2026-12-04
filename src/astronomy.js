export const DEG = Math.PI / 180;

export function normalizeHours(hours) {
  return ((hours % 24) + 24) % 24;
}

export function normalizeDegrees(degrees) {
  return ((degrees % 360) + 360) % 360;
}

/**
 * Exact spherical equatorial-to-horizontal transform.
 * raHours/lstHours are decimal hours; decDeg/latitudeDeg are degrees.
 * Returned azimuth is degrees clockwise from north through east.
 */
export function equatorialToHorizontal({ raHours, decDeg, lstHours, latitudeDeg }) {
  const H = (normalizeHours(lstHours - raHours)) * 15 * DEG;
  const dec = decDeg * DEG;
  const lat = latitudeDeg * DEG;
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const east = -Math.cos(dec) * Math.sin(H);
  const north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H);
  return {
    altDeg: alt / DEG,
    azDeg: normalizeDegrees(Math.atan2(east, north) / DEG),
    hourAngleDeg: H / DEG
  };
}

/** Unit vector in local horizon coordinates: x east, y north, z up. */
export function horizontalToUnitVector(altDeg, azDeg) {
  const alt = altDeg * DEG;
  const az = azDeg * DEG;
  return [
    Math.cos(alt) * Math.sin(az),
    Math.cos(alt) * Math.cos(az),
    Math.sin(alt)
  ];
}

/** Magnitude-to-aperture map, clamped to the printable process window. */
export function apertureDiameterForMagnitude(mag, minDiameter = 1.2, maxDiameter = 3.4) {
  const faintReference = 3.8;
  const brightReference = -1.5;
  const t = Math.max(0, Math.min(1, (mag - brightReference) / (faintReference - brightReference)));
  return Math.max(minDiameter, Math.min(maxDiameter, maxDiameter + t * (minDiameter - maxDiameter)));
}
