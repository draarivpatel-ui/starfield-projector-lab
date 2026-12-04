import fs from 'node:fs';
import path from 'node:path';
import { generateDomeMesh, generateCollarMesh, validateDesignConstraints, DEFAULT_OPTIONS } from './geometry.js';
import { encodeBinaryStl, validateBinaryStl } from './stl.js';
import { exportDomeSvg, validateSvg } from './svg.js';

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const options = {
  ...DEFAULT_OPTIONS,
  latitudeDeg: Number(argValue('--latitude', DEFAULT_OPTIONS.latitudeDeg)),
  lstHours: Number(argValue('--lst', DEFAULT_OPTIONS.lstHours))
};
if (!Number.isFinite(options.latitudeDeg) || Math.abs(options.latitudeDeg) > 89.9) throw new Error('--latitude must be finite and within ±89.9 degrees');
if (!Number.isFinite(options.lstHours)) throw new Error('--lst must be a finite decimal-hour value');

const outDir = path.resolve(argValue('--out', 'dist'));
fs.mkdirSync(outDir, { recursive: true });

const dome = generateDomeMesh(options);
const collar = generateCollarMesh(options);
const domeStl = encodeBinaryStl(dome, 'parametric-starfield-pinhole-dome');
const collarStl = encodeBinaryStl(collar, 'snap-fit-led-tealight-baffle-collar');
const svg = exportDomeSvg(options);

const domePath = path.join(outDir, 'starfield-projector-dome.stl');
const collarPath = path.join(outDir, 'led-tealight-baffle-collar.stl');
const svgPath = path.join(outDir, 'dome-gore-aperture-mask.svg');
const reportPath = path.join(outDir, 'verification-report.json');
fs.writeFileSync(domePath, domeStl);
fs.writeFileSync(collarPath, collarStl);
fs.writeFileSync(svgPath, svg);

const domeValidation = validateBinaryStl(domeStl);
const collarValidation = validateBinaryStl(collarStl);
const constraints = validateDesignConstraints(dome);
const svgValidation = validateSvg(svg);
const report = {
  generatedBy: 'starfield-projector-lab deterministic local exporter',
  options: {
    latitudeDeg: options.latitudeDeg,
    lstHours: options.lstHours,
    sphereRadius: options.sphereRadius,
    minAltitudeDeg: options.minAltitudeDeg,
    wallThickness: options.wallThickness,
    minBridgeWeb: options.minBridgeWeb,
    collarClearance: options.collarClearance
  },
  safety: 'LED tea-light only. Never use a candle or open flame in or near this printed object.',
  dome: {
    triangles: dome.triangles.length,
    apertureCount: dome.apertures.length,
    omittedCatalogEntries: dome.omitted.length,
    watertight: domeValidation.valid,
    volumeMm3: domeValidation.mesh?.volume ?? null,
    footprintMm: constraints.footprintMm,
    constraints
  },
  collar: {
    triangles: collar.triangles.length,
    watertight: collarValidation.valid,
    volumeMm3: collarValidation.mesh?.volume ?? null,
    clearanceMm: collar.clearance
  },
  svg: svgValidation,
  files: {
    domeStl: path.basename(domePath),
    collarStl: path.basename(collarPath),
    svg: path.basename(svgPath)
  }
};
fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ ...report, reportFile: path.basename(reportPath) }, null, 2));
if (!domeValidation.valid || !collarValidation.valid || !constraints.valid || !svgValidation.valid) process.exitCode = 1;
