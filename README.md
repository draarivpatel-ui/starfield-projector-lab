# Parametric Starfield Pinhole-Aperture Night-Projector Dome Lab

A zero-dependency, local-only parametric design lab for an **LED-only** spherical-cap starfield projector dome and matching stray-light baffle collar. It combines:

- an embedded bright-star catalog with J2000 RA/Dec and visual magnitudes;
- exact spherical equatorial-to-horizontal `(altitude, azimuth)` transforms for configurable observer latitude and local sidereal time (LST);
- a pure JavaScript watertight binary-STL mesh generator;
- a parametric OpenSCAD reference model;
- an offline HTML5/Canvas planetarium and ceiling-projection studio;
- deterministic SVG aperture-mask and dome-gore exports;
- a deterministic `node --test` verification suite.

> **Safety:** this object is designed exclusively for a battery-powered LED tea-light. Never place a wax candle, fuel flame, incandescent lamp, or other heat/open-flame source inside or near the printed assembly.

## Quick start

No packages need to be installed. Node.js 18.17 or newer is required.

```sh
npm test
npm run export
npm start
```

Then open the printed local studio URL, normally `http://127.0.0.1:8765/web/index.html`. The studio performs no network requests and uses no CDN or npm runtime dependency.

Useful export parameters:

```sh
node src/cli.js --latitude 40 --lst 5.5 --out dist
```

Generated files are written to the selected output directory:

- `starfield-projector-dome.stl` — binary watertight dome mesh;
- `led-tealight-baffle-collar.stl` — binary watertight C-spring snap collar mesh with a 24° expansion gap;
- `dome-gore-aperture-mask.svg` — plan-view aperture mask plus registration-gore template;
- `verification-report.json` — deterministic geometric verification summary.

## Parametric constraints

Default geometry uses a 90 mm sphere radius and a 20° cap horizon, giving an approximately 169.1 mm footprint. The exporter checks:

- aperture diameters in the printable 1.2–3.4 mm range;
- shell wall parameter at or above the required 2.0 mm structural minimum;
- at least 1.4 mm clear bridge web between aperture edges;
- at least 0.35 mm radial FDM clearance around a nominal 38 mm LED tea-light;
- dome footprint within a 180 × 180 mm bed;
- binary STL byte-count integrity, paired opposite-oriented edges, no degenerate triangles, positive signed volume, and watertight manifold topology.

Stars below the selected dome horizon, or stars whose apertures would violate spacing constraints, are omitted and reported rather than distorted or silently merged.

## OpenSCAD

The parametric reference model is at `scad/starfield_projector_dome.scad`. It embeds the same catalog and implements the RA/Dec → Alt/Az transform directly in OpenSCAD. Set `render_part` to `dome`, `collar`, or `assembly`, and edit `observer_latitude` and `local_sidereal_time` as needed. The verified manufacturing artifacts should be exported with the Node generator because it performs deterministic aperture-spacing selection and mesh validation.

## Project layout

```text
src/       astronomy, catalog, geometry, STL, SVG, CLI, and local server
web/       offline Canvas studio
scad/      parametric OpenSCAD reference model
test/      deterministic node:test verification suite
dist/      generated artifacts (not source)
```

## Honesty and provenance

All geometry, previews, and documentation in this repository are computational/design artifacts. The repository intentionally makes no claim that a physical print has already been manufactured, photographed, measured, or tested. Any physical build instructions in `INSTRUCTABLES_GUIDE.md` are draft guidance that must be independently validated by the builder before publication.
