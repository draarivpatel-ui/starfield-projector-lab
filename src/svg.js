import { selectPrintableApertures } from './geometry.js';

function mm(value) {
  return Number(value.toFixed(4)).toString();
}

function esc(value) {
  return String(value).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

/** Deterministic offline SVG containing both a plan-view pinhole mask and printable gore registration strips. */
export function exportDomeSvg(options = {}) {
  const selection = selectPrintableApertures(options);
  const radius = selection.radiusLimit;
  const margin = 8;
  const panelGap = 12;
  const maskWidth = radius * 2 + margin * 2;
  const goreCount = 8;
  const goreWidth = (Math.PI * 2 * radius) / goreCount;
  const goreHeight = radius * (1 - Math.sin((selection.options.minAltitudeDeg * Math.PI) / 180)) + 12;
  const width = maskWidth + panelGap + goreWidth + margin * 2;
  const height = Math.max(maskWidth, goreHeight + margin * 2);
  const cx = margin + radius;
  const cy = margin + radius;
  const gx = maskWidth + panelGap + margin;
  const gy = margin;
  const parts = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${mm(width)}mm" height="${mm(height)}mm" viewBox="0 0 ${mm(width)} ${mm(height)}" version="1.1">`,
    `<title>Parametric starfield dome aperture mask and gore template</title>`,
    `<desc>Generated deterministically. Units are millimetres. LED tea-light use only; no open flame.</desc>`,
    `<style>text{font-family:monospace;font-size:3px}.cut{fill:none;stroke:#000;stroke-width:.2}.fold{fill:none;stroke:#555;stroke-width:.12;stroke-dasharray:1 1}.star{fill:#000}</style>`,
    `<g id="plan-view-aperture-mask">`,
    `<circle class="cut" cx="${mm(cx)}" cy="${mm(cy)}" r="${mm(radius)}"/>`,
    `<line class="fold" x1="${mm(cx - radius)}" y1="${mm(cy)}" x2="${mm(cx + radius)}" y2="${mm(cy)}"/>`,
    `<line class="fold" x1="${mm(cx)}" y1="${mm(cy - radius)}" x2="${mm(cx)}" y2="${mm(cy + radius)}"/>`
  ];
  for (const star of selection.apertures) {
    parts.push(`<circle class="star" id="star-${esc(star.id)}" cx="${mm(cx + star.x)}" cy="${mm(cy - star.y)}" r="${mm(star.radius)}"><title>${esc(star.name)} · ${esc(star.constellation)} · aperture ${mm(star.diameter)} mm</title></circle>`);
  }
  parts.push(`<text x="${mm(margin)}" y="${mm(height - 3)}">plan-view aperture mask · ${selection.apertures.length} stars</text>`);
  parts.push(`</g>`);
  parts.push(`<g id="dome-gore-template">`);
  parts.push(`<path class="cut" d="M ${mm(gx)} ${mm(gy + goreHeight)} Q ${mm(gx + goreWidth / 2)} ${mm(gy - 4)} ${mm(gx + goreWidth)} ${mm(gy + goreHeight)} L ${mm(gx + goreWidth)} ${mm(gy + goreHeight + 5)} L ${mm(gx)} ${mm(gy + goreHeight + 5)} Z"/>`);
  for (let i = 1; i < 4; i += 1) {
    const x = gx + (goreWidth * i) / 4;
    parts.push(`<line class="fold" x1="${mm(x)}" y1="${mm(gy + 2)}" x2="${mm(x)}" y2="${mm(gy + goreHeight + 4)}"/>`);
  }
  parts.push(`<text x="${mm(gx)}" y="${mm(gy + goreHeight + 9)}">one of ${goreCount} registration gores · scale 1:1</text>`);
  parts.push(`</g>`);
  parts.push(`<metadata>latitude=${mm(selection.options.latitudeDeg)};lst=${mm(selection.options.lstHours)};generated-by=starfield-projector-lab</metadata>`);
  parts.push(`</svg>`);
  return `${parts.join('\n')}\n`;
}

export function validateSvg(text) {
  const externalReferences = /(?:href|src)\s*=\s*["'](?:https?:)?\/\//i.test(text) || /@import/i.test(text);
  const circles = (text.match(/<circle\b/g) || []).length;
  const paths = (text.match(/<path\b/g) || []).length;
  return {
    valid: text.startsWith('<?xml') && text.includes('<svg ') && text.trimEnd().endsWith('</svg>') && !externalReferences && circles > 0 && paths > 0,
    externalReferences,
    circles,
    paths
  };
}
