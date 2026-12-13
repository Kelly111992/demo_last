// Genera assets/clave/icons.js (window.ClaveIcon) a partir de Lucide.
// Uso: LUCIDE_DIR=<ruta a lucide-static/icons> node scripts/build-icons.mjs
// Agrega nombres a NAMES y vuelve a correrlo; el archivo generado se versiona.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.env.LUCIDE_DIR;
if (!dir) { console.error('Falta LUCIDE_DIR'); process.exit(1); }
const NAMES = ['alarm-clock','badge-plus','bike','building','chef-hat','download','flask-conical','flower','footprints','hospital','lightbulb','map','medal','music','refresh-cw','scroll-text','shopping-cart','shower-head','smile','volume-2','layers', 
  'message-circle','sparkles','calendar','calendar-check','table','mail','clock','filter','folder','shield-check','contact',
  'credit-card','camera','webhook','check','circle-check','package','kanban','wrench','pen-line','file-text','search','star',
  'palette','globe','zap','utensils','layout-dashboard','list','shopping-bag','stethoscope','dumbbell','scissors','house',
  'bed-double','car','briefcase','user','phone','send','play','copy','plus','minus','triangle-alert','receipt','bell',
  'brain','code','eye','map-pin','external-link','arrow-left','circle-x','loader','calculator','heart','tag','store',
  'graduation-cap','workflow','app-window','monitor','smartphone','wallet','gift','sun','moon','car-front','key-round',
  'hotel','building-2','sparkle','chart-column','trending-up','users','settings','bot','x','menu','circle-dot','droplet',
  'flame','leaf','wine','coffee','cake','pizza','soup','beef','cup-soda','beer','salad','ice-cream-cone','fish','clipboard-list',
  'syringe','pill','tooth','eye','bone','heart-pulse','microscope','baby','activity','timer','trophy','flower-2','paintbrush',
  'hand','gem','bath','waves','plane','car-taxi-front','party-popper','martini','door-open','wifi','parking-meter','badge-percent',
  'gauge','battery','disc','cog','fuel','thermometer','hammer','rocket','handshake','target','line-chart','piggy-bank','percent',
  'shirt','ruler','hard-hat','landmark','key','calendar-days','message-square','headphones','circle-help','info','lock','ticket'
];
const out = {}; const missing = [];
for (const n of [...new Set(NAMES)]) {
  try {
    const svg = readFileSync(`${dir}/${n}.svg`, 'utf8');
    out[n] = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '').replace(/\s+/g, ' ').trim();
  } catch { missing.push(n); }
}
const js = `/* Íconos de Lucide (ISC), generados por scripts/build-icons.mjs. No editar a mano.
   ClaveIcon('calendar') devuelve un <svg> en línea que hereda el color del texto. */
(function () {
  var P = ${JSON.stringify(out)};
  window.ClaveIcon = function (name, cls) {
    var d = P[name] || P['circle-dot'];
    return '<svg class="ci-svg' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
  };
  function fill(root) { (root || document).querySelectorAll('[data-icon]').forEach(function (el) { if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', window.ClaveIcon(el.getAttribute('data-icon'))); }); }
  window.ClaveIcon.fill = fill;
  function start() {
    fill();
    // Lo que se pinta después (mensajes, avisos, tarjetas) también recibe su ícono.
    if (window.MutationObserver) new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
        var n = ms[i].addedNodes[j];
        if (n.nodeType !== 1) continue;
        if (n.hasAttribute('data-icon')) fill(n.parentNode); else if (n.querySelector('[data-icon]')) fill(n);
      }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
})();
`;
writeFileSync(new URL('../demos-ia/assets/clave/icons.js', import.meta.url), js);
console.log('íconos:', Object.keys(out).length, 'faltan:', missing.join(', ') || 'ninguno');
