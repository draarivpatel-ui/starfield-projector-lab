import { selectPrintableApertures, generateDomeMesh, generateCollarMesh, validateDesignConstraints } from '../src/geometry.js';
import { CONSTELLATION_LINES } from '../src/star-catalog.js';
import { exportDomeSvg } from '../src/svg.js';

const ui = {
  latitude: document.querySelector('#latitude'),
  lst: document.querySelector('#lst'),
  ceiling: document.querySelector('#ceiling'),
  lightz: document.querySelector('#lightz'),
  sticks: document.querySelector('#sticks'),
  stats: document.querySelector('#stats'),
  dome: document.querySelector('#domeCanvas'),
  ceilingCanvas: document.querySelector('#ceilingCanvas'),
  exportStl: document.querySelector('#exportStl'),
  exportSvg: document.querySelector('#exportSvg'),
  formError: document.querySelector('#formError')
};

function readValidatedParams() {
  const errors = [];
  const numberField = (input, label, min, max) => {
    const raw = input.value.trim();
    const value = Number(raw);
    const invalid = raw === '' || !Number.isFinite(value) || value < min || value > max;
    input.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    if (invalid) errors.push(`${label} must be a finite number from ${min} to ${max}.`);
    return value;
  };
  const latitudeDeg = numberField(ui.latitude, 'Observer latitude', -89.9, 89.9);
  const lstHours = numberField(ui.lst, 'Local sidereal time', -1000000, 1000000);
  const ceilingZ = numberField(ui.ceiling, 'Ceiling height', 500, 6000);
  const lightZ = numberField(ui.lightz, 'LED point height', 0, 80);
  if (Number.isFinite(ceilingZ) && Number.isFinite(lightZ) && lightZ >= ceilingZ) {
    ui.lightz.setAttribute('aria-invalid', 'true');
    errors.push('LED point height must be below the ceiling height.');
  }
  if (errors.length) throw new Error(errors.join(' '));
  return { latitudeDeg, lstHours, ceilingZ, lightZ };
}

function showFormError(error) {
  ui.formError.textContent = error.message;
}

function clearFormError() {
  ui.formError.textContent = '';
}

function resizeCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.max(320, Math.round(rect.width * dpr));
  if (canvas.width !== size) canvas.width = canvas.height = size;
  return size;
}

function clear(canvas) {
  const size = resizeCanvas(canvas);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#02040a';
  ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  return { ctx, size };
}

function drawGrid(ctx, radius, scale) {
  ctx.strokeStyle = '#182642';
  ctx.lineWidth = 1;
  for (const f of [1 / 3, 2 / 3, 1]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * f * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-radius * scale, 0);
  ctx.lineTo(radius * scale, 0);
  ctx.moveTo(0, -radius * scale);
  ctx.lineTo(0, radius * scale);
  ctx.stroke();
}

function stickPairs(apertures) {
  const byId = new Map(apertures.map((star) => [star.id, star]));
  const pairs = [];
  for (const [constellation, edges] of CONSTELLATION_LINES) {
    for (const [a, b] of edges) {
      if (byId.has(a) && byId.has(b)) pairs.push([byId.get(a), byId.get(b), constellation]);
    }
  }
  return pairs;
}

function drawDome(selection) {
  const { ctx, size } = clear(ui.dome);
  const radius = selection.radiusLimit;
  const scale = (size * 0.45) / radius;
  drawGrid(ctx, radius, scale);
  ctx.strokeStyle = '#8bd3ff';
  ctx.lineWidth = Math.max(1.5, size / 420);
  ctx.beginPath();
  ctx.arc(0, 0, radius * scale, 0, Math.PI * 2);
  ctx.stroke();
  if (ui.sticks.checked) {
    ctx.strokeStyle = '#355ba8';
    ctx.lineWidth = Math.max(1, size / 650);
    for (const [a, b] of stickPairs(selection.apertures)) {
      ctx.beginPath();
      ctx.moveTo(a.x * scale, -a.y * scale);
      ctx.lineTo(b.x * scale, -b.y * scale);
      ctx.stroke();
    }
  }
  for (const star of selection.apertures) {
    const r = Math.max(2.2, star.radius * scale);
    const gradient = ctx.createRadialGradient(star.x * scale, -star.y * scale, 0, star.x * scale, -star.y * scale, r * 2.8);
    gradient.addColorStop(0, 'rgba(255,255,230,1)');
    gradient.addColorStop(0.35, 'rgba(139,211,255,.8)');
    gradient.addColorStop(1, 'rgba(139,211,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(star.x * scale, -star.y * scale, r * 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff9bf';
    ctx.beginPath();
    ctx.arc(star.x * scale, -star.y * scale, r, 0, Math.PI * 2);
    ctx.fill();
    if (star.mag < 1.3) {
      ctx.fillStyle = '#cbd9ff';
      ctx.font = `${Math.max(10, size / 54)}px system-ui`;
      ctx.fillText(star.name, star.x * scale + 5, -star.y * scale - 5);
    }
  }
  ctx.restore();
}

function projectionRows(selection, view) {
  const opts = selection.options;
  const R = opts.sphereRadius;
  const rimZ = R * Math.sin((opts.minAltitudeDeg * Math.PI) / 180);
  const ceilingZ = view.ceilingZ;
  const lightZ = view.lightZ;
  return selection.apertures.map((star) => {
    const z = Math.sqrt(Math.max(0, R * R - star.x * star.x - star.y * star.y)) - rimZ;
    const dz = z - lightZ;
    if (dz <= 1e-6) return { ...star, projected: false };
    const t = (ceilingZ - lightZ) / dz;
    return { ...star, projected: true, px: star.x * t, py: star.y * t, pz: z, rayScale: t };
  }).filter((star) => star.projected && Number.isFinite(star.px) && Number.isFinite(star.py));
}

function drawCeiling(selection, view) {
  const rows = projectionRows(selection, view);
  const { ctx, size } = clear(ui.ceilingCanvas);
  if (!rows.length) {
    ctx.restore();
    return rows;
  }
  const extent = Math.max(100, ...rows.map((star) => Math.max(Math.abs(star.px), Math.abs(star.py)))) * 1.12;
  const scale = (size * 0.45) / extent;
  ctx.strokeStyle = '#24375d';
  ctx.lineWidth = 1;
  const step = Math.pow(10, Math.floor(Math.log10(extent))) / 2;
  for (let x = 0; x <= extent; x += step) {
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * x * scale, -extent * scale); ctx.lineTo(sx * x * scale, extent * scale); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-extent * scale, sx * x * scale); ctx.lineTo(extent * scale, sx * x * scale); ctx.stroke();
    }
  }
  const byId = new Map(rows.map((star) => [star.id, star]));
  if (ui.sticks.checked) {
    ctx.strokeStyle = '#355ba8';
    ctx.lineWidth = Math.max(1, size / 650);
    for (const [, edges] of CONSTELLATION_LINES) {
      for (const [aid, bid] of edges) {
        const a = byId.get(aid);
        const b = byId.get(bid);
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.px * scale, -a.py * scale);
        ctx.lineTo(b.px * scale, -b.py * scale);
        ctx.stroke();
      }
    }
  }
  for (const star of rows) {
    const spread = Math.max(2, star.radius * star.rayScale * scale * 0.4);
    ctx.fillStyle = 'rgba(255,246,190,.95)';
    ctx.beginPath();
    ctx.arc(star.px * scale, -star.py * scale, spread, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(139,211,255,.28)';
    ctx.beginPath();
    ctx.arc(star.px * scale, -star.py * scale, spread * 2.2, 0, Math.PI * 2);
    ctx.stroke();
    if (star.mag < 1.3) {
      ctx.fillStyle = '#cbd9ff';
      ctx.font = `${Math.max(10, size / 56)}px system-ui`;
      ctx.fillText(star.name, star.px * scale + 5, -star.py * scale - 5);
    }
  }
  ctx.restore();
  return rows;
}

function render() {
  let view;
  try {
    view = readValidatedParams();
    clearFormError();
  } catch (error) {
    showFormError(error);
    ui.stats.innerHTML = '';
    return;
  }
  let selection;
  try {
    selection = selectPrintableApertures(view);
  } catch (error) {
    showFormError(error);
    ui.stats.innerHTML = '';
    return;
  }
  drawDome(selection);
  const projected = drawCeiling(selection, view);
  ui.stats.innerHTML = '';
  const stats = [
    `${selection.apertures.length} printable apertures`,
    `${selection.omitted.length} catalog entries omitted`,
    `${projected.length} ceiling rays`,
    `${(selection.radiusLimit * 2).toFixed(1)} mm dome footprint`,
    `apertures 1.2–3.4 mm`
  ];
  for (const text of stats) {
    const chip = document.createElement('span');
    chip.textContent = text;
    ui.stats.appendChild(chip);
  }
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function normal(a, b, c) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function browserBinaryStl(mesh) {
  const count = mesh.triangles.length;
  const buffer = new ArrayBuffer(84 + count * 50);
  const view = new DataView(buffer);
  view.setUint32(80, count, true);
  let offset = 84;
  for (const tri of mesh.triangles) {
    const n = normal(tri[0], tri[1], tri[2]);
    for (const value of n) { view.setFloat32(offset, value, true); offset += 4; }
    for (const vertex of tri) {
      for (let axis = 0; axis < 3; axis += 1) { view.setFloat32(offset, vertex[axis], true); offset += 4; }
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'model/stl' });
}

for (const input of [ui.latitude, ui.lst, ui.ceiling, ui.lightz, ui.sticks]) input.addEventListener('input', render);
window.addEventListener('resize', render);

ui.exportSvg.addEventListener('click', () => {
  try {
    const svg = exportDomeSvg(readValidatedParams());
    clearFormError();
    download(new Blob([svg], { type: 'image/svg+xml' }), 'dome-gore-aperture-mask.svg');
  } catch (error) {
    showFormError(error);
  }
});

ui.exportStl.addEventListener('click', async () => {
  ui.exportStl.disabled = true;
  ui.exportStl.textContent = 'Generating watertight meshes…';
  await new Promise((resolve) => setTimeout(resolve, 30));
  try {
    const options = readValidatedParams();
    const dome = generateDomeMesh(options);
    const collar = generateCollarMesh(options);
    const constraints = validateDesignConstraints(dome);
    if (!constraints.valid) throw new Error(constraints.failures.join('; '));
    download(browserBinaryStl(dome), 'starfield-projector-dome.stl');
    download(browserBinaryStl(collar), 'led-tealight-baffle-collar.stl');
    ui.exportStl.textContent = `Exported ${dome.apertures.length}-aperture STL pair`;
  } catch (error) {
    ui.exportStl.textContent = `Export failed: ${error.message}`;
  } finally {
    setTimeout(() => {
      ui.exportStl.disabled = false;
      ui.exportStl.textContent = 'Export parametric STL files';
    }, 1800);
  }
});

render();
