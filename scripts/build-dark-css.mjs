/**
 * Builds app/dark.css: a dark version of every colour in the app's stylesheets.
 *
 * Each rule that sets a colour is repeated under html[data-theme='dark'] with the
 * colour swapped for its dark counterpart: light surfaces become navy-black, dark
 * text becomes light, light borders become subtle dark lines, and tinted badges
 * keep their hue on a dark tint. Invoice paper stays white.
 *
 * Run after changing styles:  npm run theme:dark
 */
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const sources = [
  'app/globals.css',
  'app/finance-workspace.css',
  'app/glass-ui.css',
  'app/status-pills.css',
  'app/typography.css',
  'app/surfaces.css',
  'app/brand.css',
  'app/settings.css',
  'app/project-sheet.css',
  'app/density.css',
  'app/project-form.css',
];
const prefix = "html[data-theme='dark']";
// Zero-specificity wrapper: each dark copy keeps its source rule's specificity, so the
// dark cascade resolves exactly like the light one (dark.css loads last and wins ties).
const scopedPrefix = `:where(${prefix})`;

// ---------- colour helpers ----------
const named = { white: '#ffffff', black: '#000000' };
function parseColor(token) {
  const raw = named[token.toLowerCase()] ?? token;
  let m = raw.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let hex = m[1];
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('');
    const n = (i) => parseInt(hex.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: hex.length === 8 ? n(6) / 255 : 1 };
  }
  m = raw.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    const num = (v) => (v.endsWith('%') ? (parseFloat(v) * 255) / 100 : parseFloat(v));
    const alpha =
      parts[3] === undefined
        ? 1
        : parts[3].endsWith('%')
          ? parseFloat(parts[3]) / 100
          : parseFloat(parts[3]);
    return { r: num(parts[0]), g: num(parts[1]), b: num(parts[2]), a: alpha };
  }
  return null;
}
function toHsl({ r, g, b }) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}
function hsl(h, s, l, a = 1) {
  const out = `hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`;
  return a < 1 ? `${out} / ${+a.toFixed(3)})` : `${out})`;
}
const rgba = (r, g, b, a) =>
  a < 1 ? `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})` : `rgb(${r}, ${g}, ${b})`;

/** Dark counterpart of one colour for a given role. */
function mapColor(c, role) {
  const { h, s, l } = toHsl(c);
  const grey = s < 14 || l > 97;
  if (role === 'shadow') {
    if (l > 60) return rgba(0, 0, 0, Math.min(0.4, c.a * 0.6));
    return rgba(0, 0, 0, Math.min(0.55, c.a * 1.8));
  }
  // Translucent overlays: white glass becomes dark glass, dark tints become light tints.
  if (c.a < 1) {
    if (role === 'text')
      return l < 50 ? rgba(230, 236, 245, Math.max(c.a, 0.6)) : rgba(c.r, c.g, c.b, c.a);
    if (l > 85) return rgba(17, 26, 43, Math.max(c.a, 0.6));
    if (l < 35 && grey) return rgba(230, 236, 245, Math.min(c.a * 1.3, 0.35));
    if (l < 35) return hsl(h, Math.min(s, 70), 70, Math.min(c.a * 1.6, 0.5));
    return hsl(h, Math.min(s, 70), Math.max(l, 55), c.a);
  }
  if (role === 'text') {
    if (l > 80) return hsl(h, s, l); // already light (text on coloured buttons)
    if (grey) return l < 22 ? '#e6ecf5' : l < 40 ? '#c8d2e0' : l < 62 ? '#97a5bb' : '#7d8ba3';
    return hsl(h, Math.min(s, 85), Math.max(66, Math.min(78, 100 - l * 0.6)));
  }
  if (role === 'line') {
    if (grey)
      return l > 90
        ? '#22304a'
        : l > 75
          ? '#2c3b57'
          : l > 55
            ? '#3a4b68'
            : hsl(h, s, Math.max(l, 45));
    return l > 70 ? hsl(h, Math.min(s, 45), 30) : hsl(h, Math.min(s, 75), Math.max(l, 45));
  }
  // surface (backgrounds, fills)
  if (grey) {
    if (l >= 99) return '#111a2b';
    if (l >= 96) return '#0f1727';
    if (l >= 93) return '#172236';
    if (l >= 88) return '#1c2941';
    if (l >= 75) return '#24334e';
    if (l >= 50) return '#3a4b68';
    return l < 12 ? '#e6ecf5' : hsl(h, s, l); // near-black fills (rare) stay readable
  }
  if (l > 80) return hsl(h, Math.min(s, 55), 17); // tinted badge / card
  if (l > 65) return hsl(h, Math.min(s, 55), 26);
  if (l < 22) return hsl(h, Math.min(s, 70), 34); // navy fills lift so they show on dark
  return hsl(h, s, l); // brand accents keep their colour
}

const colorToken = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/gi;
function roleFor(prop) {
  if (/shadow/.test(prop)) return 'shadow';
  if (
    /^(color|caret-color|-webkit-text-fill-color|fill|stroke|text-decoration-color|accent-color)$/.test(
      prop,
    )
  )
    return 'text';
  if (/border|outline|column-rule/.test(prop)) return 'line';
  if (/background|^--/.test(prop)) return 'surface';
  return null;
}
function roleForVariable(name, value) {
  const n = name.toLowerCase();
  if (/shadow/.test(n)) return 'shadow';
  if (/ink|text|muted|fg|title/.test(n)) return 'text';
  if (/line|border|edge|rule|divider/.test(n)) return 'line';
  if (/ring|focus/.test(n)) return 'shadow';
  return value ? 'surface' : null;
}
function mapValue(value, role) {
  let changed = false;
  const out = value.replace(colorToken, (token) => {
    const parsed = parseColor(token);
    if (!parsed) return token;
    const next = mapColor(parsed, role);
    if (next !== token) changed = true;
    return next;
  });
  return changed ? out : null;
}

function prefixSelector(selector) {
  return selector
    .split(',')
    .map((part) => {
      const s = part.trim();
      if (!s) return s;
      if (/^:root\b/.test(s)) return s.replace(/^:root/, prefix);
      if (/^html\b/.test(s))
        return s.replace(/^html(\[[^\]]*\])?/, (m) => `${prefix}${m.slice(4)}`);
      return `${scopedPrefix} ${s}`;
    })
    .join(',\n');
}

// Invoice paper and print output stay light.
const keepLight = /\binv-|invoice-preview|\.inv\b|print|letter-preview|\.doc-sheet/;

const out = [];
for (const file of sources) {
  const root = postcss.parse(readFileSync(file, 'utf8'), { from: file });
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
    if (keepLight.test(rule.selector)) return;
    const decls = [];
    rule.each((node) => {
      if (node.type !== 'decl') return;
      const role = node.prop.startsWith('--')
        ? roleForVariable(node.prop, node.value)
        : roleFor(node.prop);
      if (!role) return;
      const next = mapValue(node.value, role);
      // Unchanged colour declarations (none, transparent, var(...)) are copied too, so a
      // later rule that clears a colour still beats the dark copy of an earlier one.
      decls.push(`  ${node.prop}: ${next ?? node.value}${node.important ? ' !important' : ''};`);
    });
    if (!decls.length) return;
    let css = `${prefixSelector(rule.selector)} {\n${decls.join('\n')}\n}`;
    // Keep the rule inside its media query.
    for (let parent = rule.parent; parent && parent.type === 'atrule'; parent = parent.parent) {
      if (parent.name === 'media' || parent.name === 'supports')
        css = `@${parent.name} ${parent.params} {\n${css}\n}`;
      else return;
    }
    out.push(css);
  });
}

const header = `/*
 * GENERATED by scripts/build-dark-css.mjs — do not edit by hand.
 * Dark versions of the colours in the app stylesheets. Run \`npm run theme:dark\`
 * after changing styles. Hand-written dark tweaks live in dark-extra.css.
 */
`;
writeFileSync('app/dark.css', header + out.join('\n') + '\n');
console.log(`app/dark.css: ${out.length} rules`);
