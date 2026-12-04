import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('web studio is modular, offline, CDN-free, and visibly LED-only', () => {
  const html = read('web/index.html');
  const css = read('web/styles.css');
  const app = read('web/app.js');
  assert.match(html, /<canvas id="domeCanvas"/);
  assert.match(html, /<canvas id="ceilingCanvas"/);
  assert.match(html, /<script type="module" src="\.\/app\.js"><\/script>/);
  assert.match(html, /LED tea-light only/);
  for (const text of [html, css, app]) {
    assert.equal(/cdn\.|cdnjs|unpkg|jsdelivr|https:\/\//i.test(text), false);
  }
  assert.match(app, /Export parametric STL files/);
  assert.match(app, /exportDomeSvg/);
});

test('guide is render-only honest and free of fabricated physical-build claims or local paths', () => {
  const guide = read('INSTRUCTABLES_GUIDE.md');
  assert.match(guide, /CAD-render-only draft/);
  assert.match(guide, /not yet physically built or validated/);
  assert.match(guide, /Never use/);
  assert.equal(/C:\\|\/Users\//.test(guide), false);
  assert.equal(/I printed|we printed|tested on my printer|photographed the finished/i.test(guide), false);
});

test('OpenSCAD reference exposes observer parameters and hard safety/dimensional assertions', () => {
  const scad = read('scad/starfield_projector_dome.scad');
  assert.match(scad, /observer_latitude/);
  assert.match(scad, /local_sidereal_time/);
  assert.match(scad, /star_alt/);
  assert.match(scad, /assert\(wall_thickness >= 2\.0/);
  assert.match(scad, /assert\(collar_clearance >= 0\.35/);
  assert.match(scad, /LED tea-light only/);
});
