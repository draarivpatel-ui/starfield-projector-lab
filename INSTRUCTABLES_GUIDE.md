# Draft Instructable: Parametric Starfield Pinhole-Aperture Night-Projector Dome Lab

**Contest fit:** Light up the Night  
**Draft status:** computational design documentation only — not yet physically built or validated  
**Safety classification:** battery-powered LED tea-light only; zero open flame

---

## Honesty notice for publication

This guide is a **CAD-render-only draft**. Do not publish wording or images that imply the dome has already been printed, assembled, photographed in a real room, drop-tested, heat-tested, or otherwise physically validated unless that work has actually been performed and documented. Replace every computational preview with real build photographs only after printing and testing. Do not include personal names, exact home addresses, local file paths, serial numbers, or other private information in publication assets.

## Project summary

Build a spherical-cap planetarium dome whose perforated star field is generated from a real bright-star catalog. Each star's J2000 right ascension and declination is transformed into altitude and azimuth for a configurable observer latitude and local sidereal time. Visual magnitude is mapped monotonically to printable pinhole-aperture diameters from 1.2 mm to 3.4 mm. The computational result is a watertight LED-compatible dome model with a separate snap-fit-style baffle collar for a common 38 mm LED tea-light.

The project is deliberately parametric: changing latitude or LST changes which catalog stars are above the dome horizon and where their apertures appear.

## Safety first

Use only a cool, battery-powered LED tea-light. Never use:

- wax candles or any open flame;
- fuel, alcohol, oil, or solid-fuel burners;
- incandescent or halogen lamps;
- mains-powered improvised lighting;
- damaged batteries or charging cells inside a closed printed part.

FDM polymers can deform, discolor, or ignite when exposed to heat. Even with an LED source, supervise operation, keep the assembly away from curtains and bedding, and discontinue use if the lamp becomes warm, flickers, or damages the printed collar.

## Bill of materials

### Digital materials

- `scad/starfield_projector_dome.scad` — parametric OpenSCAD reference model;
- exported `starfield-projector-dome.stl`;
- exported `led-tealight-baffle-collar.stl`;
- exported `dome-gore-aperture-mask.svg`;
- `verification-report.json` for the selected parameters.

### Proposed physical materials

These are recommended draft materials, not verified measurements from a completed print:

- matte, heat-resistant-as-practical FDM filament suitable for lampshade-adjacent use;
- one battery-powered LED tea-light, nominal body diameter 38 mm;
- optional matte black acrylic-safe paint or removable black cardstock liner for additional stray-light control;
- small flush cutters, deburring tool, and fine sandpaper for cleanup.

Avoid adding glitter, solvent-rich coatings, fabric, paper, or other flammable decoration near the lamp cavity.

## Design constraints used by the generator

| Constraint | Value |
|---|---:|
| printable aperture diameter range | 1.2–3.4 mm |
| minimum structural shell wall parameter | 2.0 mm |
| default shell wall parameter | 2.4 mm |
| minimum aperture-edge bridge web | 1.4 mm |
| nominal LED tea-light diameter | 38.0 mm |
| minimum radial collar clearance | 0.35 mm |
| resulting nominal collar bore diameter | 38.7 mm |
| maximum planned bed footprint | 180 × 180 mm |
| default dome footprint | approximately 169.1 mm diameter |

The generator removes apertures that would violate spacing or rim margins. This is intentional: protecting bridge webs is more important than forcing every bright catalog entry into a particular sky instance.

## Generate the model

From the project root, with Node.js 18.17 or newer:

```sh
npm run export
```

Or choose explicit sky parameters:

```sh
node src/cli.js --latitude 40 --lst 5.5 --out dist
```

Use latitude in degrees north-positive and LST in decimal hours. The exporter writes binary STL files, an SVG mask/gore sheet, and a verification report. Before slicing, inspect the report for:

- `dome.watertight: true`;
- positive dome volume;
- `collar.watertight: true`;
- `constraints.valid: true`;
- the expected aperture count and footprint.

The OpenSCAD model is useful for inspecting and explaining the parametric geometry. The Node exporter is the authoritative manufacturing path because it performs deterministic aperture spacing selection and mesh validation.

## Suggested slicing plan — requires builder validation

No print profile has been physically validated for this draft. Treat the following as a starting point, not a proven recipe:

1. Orient the dome with its open rim flat on the build plate.
2. Use a layer height fine enough to resolve the aperture polygon edges; 0.12–0.2 mm is a reasonable experimental range.
3. Use several outer walls/perimeters so aperture bridges are formed by continuous perimeter material where possible.
4. Avoid random seams directly across dense constellation regions if the slicer exposes seam placement controls.
5. Do not scale the STL down. Scaling may violate the aperture, bridge-web, shell-wall, and clearance constraints.
6. Print the collar separately with the bore vertical.
7. Perform a careful first-layer and bridging inspection. Pinholes are intentional; all other cracks, gaps, or thin membranes should be treated as defects.

Because slicer behavior varies, measure actual aperture diameters and the collar bore after printing before assembling or publishing performance claims.

## Offline planetarium and ceiling studio

Run:

```sh
npm start
```

Open the local URL printed by the server. The studio is local-only and uses HTML5 Canvas with no CDN or external runtime dependency. It provides:

- dome aperture-plan preview;
- ceiling projection preview for configurable ceiling height and LED point height;
- constellation stick-figure overlays;
- latitude and LST controls;
- browser export of the same parametric STL pair;
- SVG aperture-mask/gore export.

The ceiling preview is a geometric point-ray approximation. It does not model LED size, lens diffusion, filament diffusion, aperture edge scattering, room color, or brightness perception. Label it accordingly if used as publication artwork.

## Assembly concept — draft only

1. Inspect both printed parts and remove loose strings or burrs without enlarging the star apertures.
2. Confirm that the LED tea-light enters the C-spring collar bore without force. The collar uses a 24° expansion gap and 0.35 mm nominal radial clearance, but printer tolerances can consume clearance.
3. If the bore is too tight, prefer controlled sanding or reprinting with calibrated expansion settings rather than forcing the lamp. Do not pry the snap gap beyond its elastic range.
4. Place the LED source on a stable, nonflammable surface.
5. Position the collar so it blocks direct lateral LED glare.
6. Lower the dome into place only after confirming the LED is cool in operation and nothing contacts hot or moving parts.
7. Operate the assembled object only under supervision in a darkened, stable, uncluttered area.

Do not glue the tea-light permanently into the collar. Batteries must remain accessible, and the lamp must be removable for inspection and replacement.

## Suggested test protocol before publication

Do not claim completion until a real build has passed tests that you actually perform and record. A responsible validation plan could include:

1. dimensional inspection of at least a representative sample of apertures;
2. caliper measurement of the collar bore and clearance;
3. a supervised cool-operation check using the intended LED tea-light;
4. a projection alignment check in a dark room;
5. a stability check on the intended surface;
6. visual inspection after operation for warping, discoloration, cracking, or odor.

Record uncertainty and failures honestly. If the projection is blurry because a real LED is an extended source rather than an ideal point, say so.

## Troubleshooting guide

- **Too few stars:** increase the dome altitude coverage, choose a different LST, or select a sky season with more bright catalog stars overhead.
- **Constellations incomplete:** spacing rules may omit close companions; do not shrink bridge webs below the constraint just to force a figure.
- **Projection too small:** increase ceiling distance or lower the effective light point only within the constraints of the physical design.
- **Large blurry spots:** real LEDs are extended emitters; try a smaller emitter or a collimating baffle, then document the change.
- **Collar too tight:** verify printer dimensional accuracy; do not force the lamp into the bore.
- **STL rejected by slicer:** re-export using the Node CLI and inspect `verification-report.json` rather than repairing the mesh with uncontrolled automatic tools.

## Publication asset checklist

Before submitting or publishing anywhere:

- use genuine renders labeled as renders, or genuine build photographs labeled as build photographs;
- include the LED-only safety warning near the top;
- state that open flames are prohibited;
- disclose which sky latitude/LST configuration is shown;
- disclose omitted stars when constellation figures are incomplete;
- remove usernames, exact addresses, local disk paths, account identifiers, and metadata-bearing images;
- keep the generated files and guide free of fabricated performance measurements;
- comply with the contest deadline and rules independently; this repository does not register, submit, deploy, or publish anything.

## License and responsibility

This draft does not certify fitness for any physical use. The builder is responsible for material selection, printer calibration, electrical safety, fire safety, supervision, and compliance with local requirements.
