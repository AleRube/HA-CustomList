/*
 * Custom List Card per Home Assistant
 * Liste di qualsiasi tipo (spesa, invitati, materiali, film…) basate sulle entità To-do,
 * con categorie personalizzabili, controllo dei doppioni e sezione "Spuntati".
 * https://github.com/AleRube/HA-CustomList
 */

const CLC_VERSION = '0.14.0';
const CLC_STORE_KEY = 'custom_list_card';
const CLC_PRIV_KEY = 'custom_list_card_private';
const CLC_UI_KEY = 'custom-list-card:ui';
const CLC_SET_DESCRIPTION = 64; // TodoListEntityFeature.SET_DESCRIPTION
const CLC_OTHER = 'Altro';

const CLC_DEFAULT_CATS = [
  'Frutta e verdura', 'Panetteria', 'Latticini', 'Carne e pesce', 'Dispensa',
  'Bevande', 'Surgelati', 'Casa e igiene', CLC_OTHER,
];

const CLC_DICT = {
  'Frutta e verdura': ['mel', 'pomodor', 'banan', 'insalat', 'zucchin', 'patat', 'cipoll', 'limon', 'aranc', 'carot', 'frutta', 'verdur', 'pere', 'uva', 'aglio', 'basilic', 'spinac', 'fragol', 'kiwi', 'peperon', 'melanzan', 'finocch', 'sedano', 'prezzemol', 'funghi', 'avocad', 'ananas', 'pesche', 'albicocc', 'cetriol', 'rucola', 'lattuga'],
  'Panetteria': ['pane', 'panin', 'focacc', 'grissin', 'cornett', 'brioche', 'cracker', 'fette biscott', 'piadin', 'tramezzin'],
  'Latticini': ['latte', 'yogurt', 'burro', 'formagg', 'mozzarell', 'parmigian', 'grana', 'ricott', 'panna', 'mascarpon', 'uova', 'stracchin', 'gorgonzol', 'scamorz'],
  'Carne e pesce': ['pollo', 'manzo', 'maial', 'carne', 'macinat', 'salsicc', 'prosciutt', 'salam', 'tonno', 'salmon', 'pesce', 'tacchin', 'bresaol', 'wurstel', 'mortadell', 'speck', 'gamber', 'merluzz', 'vitell', 'bistecc', 'hamburger'],
  'Dispensa': ['pasta', 'spaghett', 'penne', 'riso', 'caffe', 'zucchero', 'farina', 'olio', 'aceto', 'sale', 'passata', 'pelati', 'legum', 'ceci', 'fagiol', 'lenticch', 'biscott', 'marmellat', 'cereal', 'miele', 'pesto', 'sugo', 'tisan', 'nutella', 'cioccolat', 'lievit'],
  'Bevande': ['acqua', 'vino', 'birra', 'succo', 'aranciata', 'coca', 'bibit', 'spumant', 'prosecc', 'chinotto', 'gassosa'],
  'Surgelati': ['surgel', 'gelat', 'piselli', 'bastoncin', 'minestron', 'patatine surg'],
  'Casa e igiene': ['detersiv', 'carta', 'sapone', 'shampoo', 'balsamo', 'dentifric', 'spazzolin', 'spugn', 'sacchett', 'ammorbid', 'candeggin', 'scottex', 'fazzolett', 'deodorant', 'bagnoschiuma', 'pellicol', 'alluminio', 'brillantant', 'pastiglie lavast', 'sgrassator', 'rotoli'],
};

const CLC_TAGS_RE = /^((?:\[(?:cat|qty):[^\]\n]*\][ \t]*)+)\r?\n?/;

function clcNorm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}
function clcStem(w) { return w.length > 4 ? w.replace(/[aeiou]$/, '') : w; }
function clcSimilar(q, name) {
  const qs = clcNorm(q).split(' ').filter(Boolean).map(clcStem);
  const ws = clcNorm(name).split(' ');
  return qs.length > 0 && qs.every((t) => ws.some((w) => w.indexOf(t) === 0));
}
function clcCap(s) {
  const t = String(s).trim().replace(/\s+/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function clcCatName(s) {
  const t = String(s || '').replace(/[\[\]\n\r]/g, ' ').trim();
  return t ? clcCap(t).slice(0, 40) : '';
}
function clcEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function clcParseDesc(d) {
  const text = d || '';
  const m = text.match(CLC_TAGS_RE);
  if (!m) return { cat: null, qty: '', rest: text };
  let cat = null; let qty = '';
  m[1].replace(/\[(cat|qty):([^\]\n]*)\]/g, (all, k, v) => { if (k === 'cat') cat = v.trim(); else qty = v.trim(); return all; });
  return { cat, qty, rest: text.slice(m[0].length) };
}
function clcBuildDesc(cat, qty, rest) {
  const tags = (cat ? '[cat:' + cat + ']' : '') + (qty ? '[qty:' + qty + ']' : '');
  return tags + (rest ? (tags ? '\n' : '') + rest : '');
}
function clcQty(s) {
  return String(s == null ? '' : s).replace(/[\[\]\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 16);
}
// quantità non indicata = 1
const CLC_DEFAULT_QTY = '1';
function clcQtyOr1(s) { return clcQty(s) || CLC_DEFAULT_QTY; }
// unità di misura: '' = Q.tà nel menu, mostrata come «pz» sulle voci
const CLC_UNITS = [['', 'Q.tà'], ['g', 'g'], ['hg', 'hg'], ['kg', 'kg'], ['ml', 'ml'], ['lt', 'lt'], ['conf', 'conf']];
const CLC_UNIT_ALIASES = {
  g: 'g', gr: 'g', grammi: 'g', hg: 'hg', etto: 'hg', etti: 'hg', kg: 'kg', chili: 'kg', kili: 'kg',
  ml: 'ml', l: 'lt', lt: 'lt', litro: 'lt', litri: 'lt', conf: 'conf', 'conf.': 'conf', confezione: 'conf', confezioni: 'conf',
  pz: '', pezzi: '', pezzo: '', 'q.tà': '', qta: '',
};
// "500 g" -> { num: '500', unit: 'g' }; testo non riconosciuto -> { num: testo, unit: '' }
function clcQtyParts(s) {
  const t = clcQty(s);
  const m = t.match(/^(\d+(?:[.,]\d+)?)\s*([^\d\s][^\d]*)?$/);
  if (m) {
    const u = (m[2] || '').trim().toLowerCase();
    if (!u) return { num: m[1], unit: '' };
    if (Object.prototype.hasOwnProperty.call(CLC_UNIT_ALIASES, u)) return { num: m[1], unit: CLC_UNIT_ALIASES[u] };
  }
  return { num: t, unit: '' };
}
// numero (vuoto = 1) + unità scelta; se nel numero c'è già un'unità riconosciuta la usa
function clcQtyJoin(num, unit) {
  const p = clcQtyParts(num);
  const u = unit || p.unit;
  const n = p.num || CLC_DEFAULT_QTY;
  return clcQty(u ? n + ' ' + u : n);
}
// testo della quantità sulla voce: i pezzi diventano «6 pz»
function clcQtyLabel(qty) {
  const p = clcQtyParts(qty);
  if (!p.unit && /^\d+(?:[.,]\d+)?$/.test(p.num)) return p.num + ' pz';
  return clcQty(qty);
}
function clcUnitOptions(sel) {
  return CLC_UNITS.map(([v, l]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${l}</option>`).join('');
}

const CLC_ICONS = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  fold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20l5-5 5 5M7 4l5 5 5-5"/></svg>',
  unfold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 15l5 5 5-5M7 9l5-5 5 5"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.6.7 2.7 2.4 3 4.7"/></svg>',
  tags: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>',
};

const CLC_STYLE = `
:host { display: block; }
[hidden] { display: none !important; }
.wrap > div:empty { display: none; }
ha-card { padding: 12px 14px; }
.wrap { display: flex; flex-direction: column; gap: 10px; container-type: inline-size; }
button { font: inherit; color: inherit; cursor: pointer; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
svg { width: 18px; height: 18px; flex: none; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.head { display: flex; align-items: center; gap: 12px; }
.title { font-size: 18px; font-weight: 500; color: var(--primary-text-color); }
.sub { font-size: 13px; color: var(--secondary-text-color); }
.topbar { display: flex; align-items: center; gap: 6px; }
.lbtn { flex: 1; min-width: 0; height: 44px; box-sizing: border-box; padding: 0 10px 0 14px; border: 1px solid var(--divider-color); border-radius: 10px; background: transparent; color: var(--primary-text-color); font-size: 16px; font-weight: 500; display: flex; align-items: center; gap: 8px; }
.lbtn .ln { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lbtn .n { font-size: 13px; font-weight: 400; color: var(--secondary-text-color); }
.lbtn svg { width: 16px; height: 16px; color: var(--secondary-text-color); }
.lbtn > svg:last-child { margin-left: auto; }
.tool { flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 10px; background: var(--secondary-background-color); color: var(--primary-text-color); font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.tool svg { width: 20px; height: 20px; }
.tool:disabled { opacity: 0.4; cursor: default; }
.tool.add { width: 48px; background: var(--primary-color); color: var(--text-primary-color, #fff); }
.tool.add svg { width: 22px; height: 22px; }
@container (max-width: 300px) { .topbar { gap: 4px; } .tool, .tool.add { width: 38px; } .lbtn { padding: 0 6px 0 8px; gap: 4px; } .lbtn .n { display: none; } }
.lists { display: flex; flex-direction: column; gap: 8px; }
.lrow { display: flex; align-items: center; gap: 4px; }
.lrow .ibtn { width: 44px; height: 44px; }
.lundo { min-height: 44px; padding: 0 14px; border: 0; border-radius: 10px; background: var(--secondary-background-color); color: var(--primary-text-color); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; text-align: left; }
.lundo span { min-width: 0; overflow-wrap: anywhere; }
.btn.del { background: var(--error-color, #db4437); color: #fff; }
.lopt { flex: 1; min-width: 0; min-height: 56px; box-sizing: border-box; padding: 6px 14px; border: 2px solid var(--divider-color); border-radius: 10px; background: transparent; color: var(--primary-text-color); font-size: 16px; font-weight: 500; display: flex; align-items: center; gap: 10px; text-align: left; }
.lopt[aria-current="true"] { border-color: var(--primary-color); background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.12); }
.lopt .lt { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.lopt small { display: flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 400; color: var(--secondary-text-color); }
.lopt small svg { width: 13px; height: 13px; }
.lopt .n { flex: none; font-size: 14px; font-weight: 400; color: var(--secondary-text-color); }
.lnew { min-height: 48px; border: 1px dashed var(--secondary-text-color); border-radius: 10px; background: none; color: var(--primary-color); font-size: 15px; font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 6px; }
.vis { display: flex; flex-direction: column; gap: 6px; border: 0; margin: 0; padding: 0; }
.opt { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--divider-color); background: var(--card-background-color, #fff); cursor: pointer; }
.opt input { margin: 3px 0 0; width: 18px; height: 18px; accent-color: var(--primary-color); flex: none; }
.opt b { display: block; font-size: 15px; font-weight: 500; color: var(--primary-text-color); }
.opt small { display: block; font-size: 13px; color: var(--secondary-text-color); }
.opt.off { opacity: 0.55; cursor: not-allowed; }
input[type="text"] { flex: 1; min-width: 0; height: 48px; box-sizing: border-box; padding: 0 14px; border-radius: 10px; border: 1px solid var(--divider-color); background: var(--secondary-background-color); color: var(--primary-text-color); font: inherit; font-size: 16px; }
input.small { height: 40px; font-size: 15px; }
input.qtyf { flex: none; width: 52px; padding: 0 6px; text-align: center; }
select.unit { flex: none; width: 74px; height: 48px; padding: 0 6px; border-radius: 10px; border: 1px solid var(--divider-color); background: var(--secondary-background-color); color: var(--primary-text-color); font: inherit; font-size: 15px; }
.erow select.unit, .addcat select.unit { flex: none; width: 74px; height: 40px; background: var(--card-background-color, #fff); }
.btn:disabled { opacity: 0.45; cursor: default; }
dialog.dlg { box-sizing: border-box; width: min(440px, calc(100vw - 24px)); max-width: none; max-height: calc(100vh - 48px); max-height: calc(100dvh - 48px); margin: max(24px, 8vh) auto auto; padding: 0; border: 0; border-radius: 16px; overflow: auto; overscroll-behavior: contain; color: var(--primary-text-color); background: linear-gradient(var(--card-background-color, #fff) 0 0), var(--primary-background-color, #fff); box-shadow: 0 12px 40px rgba(0,0,0,0.35); }
dialog.dlg::backdrop { background: rgba(0,0,0,0.5); }
.dbody { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px 16px; }
.dbody > div:empty { display: none; }
.dhead { display: flex; align-items: center; gap: 8px; }
.dhead h2 { flex: 1; min-width: 0; margin: 0; font-size: 18px; font-weight: 500; overflow-wrap: anywhere; }
.dbody > input[type="text"] { flex: none; width: 100%; }
.field { display: flex; align-items: center; gap: 8px; }
.field > label { width: 76px; flex: none; font-size: 14px; color: var(--secondary-text-color); }
.field input.qtyf { flex: 1; width: auto; }
.field select { flex: 1; min-width: 0; width: auto; height: 48px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--divider-color); background: var(--secondary-background-color); color: var(--primary-text-color); font: inherit; font-size: 16px; }
.dact { display: flex; justify-content: flex-end; gap: 8px; }
#pending:not(:empty) ~ .dact, #askqty:not(:empty) ~ .dact { display: none; }
.qty { flex: none; min-width: 36px; max-width: 110px; height: 30px; padding: 0 10px; border: 0; border-radius: 15px; background: var(--secondary-background-color); color: var(--primary-text-color); font-size: 14px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row.done .qty { color: var(--secondary-text-color); }
.chk, .nm { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: manipulation; }
.row.editing { background: var(--secondary-background-color); padding: 10px; margin: 4px 0; }
.editbox { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.editbox > input { flex: none; }
.erow { display: flex; gap: 8px; }
.erow input.qtyin, .addcat input.qtyin { flex: none; width: 64px; text-align: center; }
.erow select { flex: 1; min-width: 0; height: 40px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--divider-color); background: var(--card-background-color, #fff); color: var(--primary-text-color); font: inherit; font-size: 15px; }
.editbox input[type="text"], .panel input[type="text"] { background: var(--card-background-color, #fff); }
.eact { display: flex; align-items: center; gap: 8px; }
.eact .sp { flex: 1; }
.panel > input { flex: none; }
.btn { height: 48px; padding: 0 18px; border-radius: 10px; border: 0; background: var(--primary-color); color: var(--text-primary-color, #fff); font-weight: 500; font-size: 15px; display: flex; align-items: center; gap: 6px; flex: none; }
.btn.small { height: 40px; padding: 0 14px; font-size: 14px; }
.btn.ghost { background: none; color: var(--secondary-text-color); }
.link { min-height: 40px; padding: 0 10px; border: 0; background: none; border-radius: 8px; color: var(--primary-color); font-weight: 500; font-size: 14px; display: flex; align-items: center; gap: 6px; }
.panel { border: 1px solid var(--divider-color); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; background: var(--secondary-background-color); }
.panel .msg { font-size: 14px; line-height: 1.4; color: var(--primary-text-color); }
.panel .actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.pick { min-height: 44px; display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--divider-color); background: var(--card-background-color, #fff); color: var(--primary-text-color); font-size: 15px; font-weight: 500; text-align: left; }
.pick span:last-child { font-size: 12px; font-weight: 400; color: var(--secondary-text-color); }
.toast { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; background: rgba(var(--rgb-warning-color, 255, 166, 0), 0.18); color: var(--primary-text-color); font-size: 14px; }
.toast:empty { display: none; }
.list { display: flex; flex-direction: column; gap: 6px; }
.link:disabled { opacity: 0.35; cursor: default; }
.empty { padding: 24px 8px; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
.group { display: flex; flex-direction: column; }
.ghead { width: 100%; min-height: 42px; display: flex; align-items: center; gap: 8px; padding: 4px 10px; border: 0; border-top: 1px solid var(--divider-color); background: transparent; color: var(--secondary-text-color); text-align: left; }
.ghead svg { width: 16px; height: 16px; transition: transform 0.2s; }
.ghead[aria-expanded="true"] svg { transform: rotate(90deg); }
.ghead .gn { flex: 1; min-width: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.ghead .badge { font-size: 12px; min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: 11px; background: var(--secondary-background-color); display: flex; align-items: center; justify-content: center; }
.group.cart .ghead { border-top: 0; border-radius: 10px; background: var(--secondary-background-color); margin-top: 6px; }
.group.cart .ghead .badge { background: var(--card-background-color, #fff); }
.row { display: flex; align-items: center; border-radius: 10px; transition: background 0.4s; }
.row.flash { background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.16); }
.chk { flex: none; width: 48px; min-height: 48px; display: flex; align-items: center; justify-content: center; padding: 0; border: 0; background: none; border-radius: 10px; }
.nm { flex: 1; min-width: 0; min-height: 48px; display: flex; align-items: center; gap: 10px; padding-right: 6px; }
.box { width: 22px; height: 22px; box-sizing: border-box; flex: none; border-radius: 6px; border: 2px solid var(--secondary-text-color); display: flex; align-items: center; justify-content: center; color: var(--text-primary-color, #fff); }
.box svg { width: 14px; height: 14px; opacity: 0; }
.chk[aria-pressed="true"] .box { background: var(--primary-color); border-color: var(--primary-color); }
.chk[aria-pressed="true"] .box svg { opacity: 1; }
.name { flex: 1; min-width: 0; font-size: 16px; color: var(--primary-text-color); overflow-wrap: anywhere; }
.row.done .name { color: var(--secondary-text-color); text-decoration: line-through; text-decoration-thickness: 2px; }
.tag { font-size: 12px; color: var(--secondary-text-color); flex: none; }
.ibtn { width: 40px; height: 40px; flex: none; border: 0; background: none; border-radius: 20px; display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); position: relative; }
.foot { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid var(--divider-color); }
.prog { height: 6px; border-radius: 3px; background: var(--secondary-background-color); overflow: hidden; }
.prog div { height: 6px; background: var(--primary-color); border-radius: 3px; transition: width 0.3s; }
.foot .line { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: var(--secondary-text-color); }
.foot .line .r { display: flex; gap: 4px; }
.mrow { display: flex; align-items: center; gap: 4px; min-height: 44px; border-bottom: 1px solid var(--divider-color); }
.mrow:last-of-type { border-bottom: 0; }
.mrow .mn { flex: 1; min-width: 0; font-size: 15px; color: var(--primary-text-color); padding-left: 4px; }
.mrow .fixed { font-size: 12px; color: var(--secondary-text-color); padding-right: 8px; }
.mhead { display: flex; justify-content: space-between; align-items: center; font-weight: 500; color: var(--primary-text-color); }
.mhead > span { display: flex; align-items: center; gap: 6px; }
.opt b svg { width: 16px; height: 16px; vertical-align: -3px; }
.danger { color: var(--error-color, #db4437); font-weight: 500; font-size: 13px; width: auto; padding: 0 10px; }
.addcat { display: flex; gap: 8px; padding-top: 4px; }
.err { color: var(--error-color, #db4437); font-size: 14px; }
`;

class CustomListCard extends HTMLElement {
  constructor() {
    super();
    this._items = {};
    this._unsubs = {};
    this._ud = { categories: null, itemCats: {}, itemQty: {} };
    this._priv = { lists: [] };
    this._privJson = '';
    this._privSub = false;
    this._privUnsub = null;
    this._listEdit = null;
    this._listUndo = [];
    this._udLoaded = false;
    this._active = null;
    this._pending = null;
    this._toast = '';
    this._flashKey = null;
    this._cartOpen = false;
    this._manageOpen = false;
    this._editCat = -1;
    this._confirmDel = -1;
    this._rows = [];
    this._catsCache = [];
    this._entityKey = '';
    let ui = {};
    try { ui = JSON.parse(localStorage.getItem(CLC_UI_KEY) || '{}'); } catch (e) { ui = {}; }
    this._sort = ui.sort === 'az' ? 'az' : 'cat';
    this._collapsed = ui.collapsed || {};
  }

  static getStubConfig(hass) {
    const first = hass ? Object.keys(hass.states).find((e) => e.startsWith('todo.')) : null;
    return { entities: first ? [first] : [] };
  }

  setConfig(config) {
    if (!config) throw new Error('Configurazione non valida');
    const entities = (config.entities || []).map((e) => (typeof e === 'string' ? { entity: e } : e));
    entities.forEach((e) => {
      if (!e.entity || !String(e.entity).startsWith('todo.')) throw new Error('Ogni lista deve essere un\'entità todo.*');
    });
    this._config = {
      title: config.title ? String(config.title) : '',
      entities,
      categories: Array.isArray(config.categories) && config.categories.length ? config.categories.map(String) : null,
    };
    this._entityKey = '';
    if (this._hass) this._syncEntities();
  }

  getCardSize() { return 8; }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (!this._built) this._build();
    // menu a tendina e campi nativi seguono il tema chiaro/scuro di Home Assistant
    const dark = !!(hass.themes && hass.themes.darkMode);
    if (this._dark !== dark) { this._dark = dark; this.style.colorScheme = dark ? 'dark' : 'light'; }
    if (first) this._loadUserData();
    if (!this._privSub) this._subscribePrivate();
    this._syncEntities();
  }

  connectedCallback() {
    if (this._hass) {
      this._entityKey = '';
      if (!this._privSub) this._subscribePrivate();
      this._syncEntities();
    }
  }

  disconnectedCallback() {
    this._closeAdd();
    this._closeLists();
    this._unsubscribeAll();
    if (this._privUnsub) { try { this._privUnsub(); } catch (e) { /* ignorato */ } }
    this._privUnsub = null;
    this._privSub = false;
    this._entityKey = '';
    clearTimeout(this._tm);
  }

  /* ---------- dati ---------- */

  _entityIds() {
    // una lista eliminata può essere ancora nella configurazione della card
    if (this._config.entities.length) return this._config.entities.map((e) => e.entity).filter((e) => this._hass.states[e]);
    return Object.keys(this._hass.states).filter((e) => e.startsWith('todo.')).sort();
  }

  // liste condivise (entità todo.*) seguite dalle liste private dell'utente
  _listIds() {
    return this._entityIds().concat(this._priv.lists.map((l) => 'p:' + l.id));
  }

  _isPriv(id) { return !!id && id.indexOf('p:') === 0; }

  _privList(id) { return this._priv.lists.find((l) => 'p:' + l.id === id); }

  _entityName(eid) {
    if (this._isPriv(eid)) { const l = this._privList(eid); return l ? l.name : 'Lista'; }
    const conf = this._config.entities.find((e) => e.entity === eid);
    if (conf && conf.name) return conf.name;
    const st = this._hass.states[eid];
    return (st && st.attributes.friendly_name) || eid.replace('todo.', '');
  }

  _supportsDesc(eid) {
    if (this._isPriv(eid)) return true;
    const st = this._hass.states[eid];
    return !!(st && ((st.attributes.supported_features || 0) & CLC_SET_DESCRIPTION));
  }

  _syncEntities() {
    if (!this._hass || !this._config) return;
    const ids = this._entityIds();
    const key = ids.join('|');
    const names = ids.map((eid) => this._entityName(eid)).join('|');
    const renamed = names !== this._namesKey;
    this._namesKey = names;
    if (key === this._entityKey) { if (renamed) this._renderTabs(); return; }
    this._entityKey = key;
    this._unsubscribeAll();
    if (this._selectAfterId && ids.includes(this._selectAfterId)) {
      this._active = this._selectAfterId; this._selectAfterId = null; this._selectAfter = null;
    } else if (this._selectAfter) {
      const n = clcNorm(this._selectAfter);
      const found = ids.find((eid) => clcNorm(this._entityName(eid)) === n);
      if (found) { this._active = found; this._selectAfter = null; this._selectAfterId = null; }
    }
    const all = this._listIds();
    if (!all.includes(this._active)) { this._active = all[0] || null; this._editUid = null; this._closeAdd(); }
    ids.forEach((eid) => this._subscribe(eid));
    this._renderAll();
  }

  async _subscribePrivate() {
    if (!this._hass) return;
    this._privSub = true;
    const apply = (value) => {
      const v = value && Array.isArray(value.lists) ? value : { lists: [] };
      const json = JSON.stringify(v);
      if (json === this._privJson) return;
      this._privJson = json;
      this._priv = JSON.parse(json);
      this._priv.lists.forEach((l) => { this._items['p:' + l.id] = l.items || []; });
      const all = this._listIds();
      if (!all.includes(this._active)) this._active = all[0] || null;
      this._renderAll();
    };
    try {
      const unsub = await this._hass.connection.subscribeMessage((m) => apply(m.value), { type: 'frontend/subscribe_user_data', key: CLC_PRIV_KEY });
      if (this._privSub) this._privUnsub = unsub; else unsub();
    } catch (e) {
      try {
        const r = await this._hass.callWS({ type: 'frontend/get_user_data', key: CLC_PRIV_KEY });
        apply(r && r.value);
      } catch (e2) { apply(null); }
    }
  }

  _savePriv() {
    this._privJson = JSON.stringify(this._priv);
    this._hass.callWS({ type: 'frontend/set_user_data', key: CLC_PRIV_KEY, value: this._priv }).catch(() => {
      this._showToast('Errore nel salvataggio della lista privata');
    });
  }

  _privOp(id, service, data) {
    const L = this._privList(id);
    if (!L) return;
    L.items = L.items || [];
    const ids = [].concat(data.item == null ? [] : data.item);
    if (service === 'add_item') {
      L.items.push({ uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), summary: data.item, status: 'needs_action', description: data.description || '' });
    } else if (service === 'update_item') {
      L.items.forEach((i) => {
        if (i.uid !== data.item) return;
        if (data.status) i.status = data.status;
        if (data.rename) i.summary = data.rename;
        if (data.description !== undefined) i.description = data.description;
      });
    } else if (service === 'remove_item') {
      L.items = L.items.filter((i) => !ids.includes(i.uid));
    } else if (service === 'remove_completed_items') {
      L.items = L.items.filter((i) => i.status !== 'completed');
    }
    this._items[id] = JSON.parse(JSON.stringify(L.items));
    this._savePriv();
    if (id === this._active) this._renderData(); else this._renderTabs();
  }

  _callFor(id, service, data) {
    if (this._isPriv(id)) { this._privOp(id, service, data); return Promise.resolve(); }
    return this._hass.callService('todo', service, data, { entity_id: id }).catch((e) => {
      this._showToast('Errore: ' + (e && e.message ? e.message : service));
    });
  }

  async _subscribe(eid) {
    try {
      const unsub = await this._hass.connection.subscribeMessage((msg) => {
        this._items[eid] = msg.items || [];
        this._applyFixups(eid);
        if (eid === this._active) this._renderData(); else this._renderTabs();
      }, { type: 'todo/item/subscribe', entity_id: eid });
      if (this._entityKey.split('|').includes(eid)) this._unsubs[eid] = unsub; else unsub();
    } catch (e) {
      try {
        const res = await this._hass.callWS({ type: 'todo/item/list', entity_id: eid });
        this._items[eid] = res.items || [];
        this._renderData();
      } catch (e2) {
        this._error = 'Impossibile leggere ' + eid;
        this._renderData();
      }
    }
  }

  _unsubscribeAll() {
    Object.values(this._unsubs).forEach((u) => { try { u(); } catch (e) { /* ignorato */ } });
    this._unsubs = {};
  }

  async _loadUserData() {
    try {
      const res = await this._hass.callWS({ type: 'frontend/get_user_data', key: CLC_STORE_KEY });
      if (res && res.value) this._ud = { categories: res.value.categories || null, itemCats: res.value.itemCats || {}, itemQty: res.value.itemQty || {} };
    } catch (e) { /* nessun dato salvato */ }
    this._udLoaded = true;
    this._renderAll();
  }

  _saveUserData() {
    if (!this._hass) return;
    this._hass.callWS({ type: 'frontend/set_user_data', key: CLC_STORE_KEY, value: this._ud }).catch(() => {});
  }

  _saveUi() {
    try { localStorage.setItem(CLC_UI_KEY, JSON.stringify({ sort: this._sort, collapsed: this._collapsed })); } catch (e) { /* ignorato */ }
  }

  _baseCats() {
    let c = (this._ud.categories && this._ud.categories.length) ? this._ud.categories.slice()
      : (this._config.categories || CLC_DEFAULT_CATS).slice();
    const seen = new Set();
    c = c.map((x) => String(x).trim()).filter((x) => x && !seen.has(clcNorm(x)) && seen.add(clcNorm(x)));
    c = c.filter((x) => clcNorm(x) !== clcNorm(CLC_OTHER));
    c.push(CLC_OTHER);
    return c;
  }

  _guessCat(name, cats) {
    const known = this._ud.itemCats[clcNorm(name)];
    if (known && cats.includes(known)) return known;
    const n = clcNorm(name);
    const exact = cats.find((c) => clcNorm(c) === n);
    if (exact) return exact;
    for (const c of Object.keys(CLC_DICT)) {
      if (!cats.includes(c)) continue;
      if (CLC_DICT[c].some((k) => n.indexOf(k) === 0 || n.indexOf(' ' + k) >= 0)) return c;
    }
    return CLC_OTHER;
  }

  _mapItems(eid, base) {
    const desc = this._supportsDesc(eid);
    return (this._items[eid] || []).map((it) => {
      const p = clcParseDesc(it.description);
      let cat = desc ? p.cat : null;
      if (!cat) cat = this._guessCat(it.summary, base);
      const qty = (desc ? p.qty : this._ud.itemQty[clcNorm(it.summary)]) || CLC_DEFAULT_QTY;
      return { uid: it.uid, name: it.summary, done: it.status === 'completed', cat, qty, rest: p.rest, eid };
    });
  }

  _cats(items) {
    const base = this._baseCats();
    const extra = [];
    items.forEach((i) => {
      if (!base.some((c) => clcNorm(c) === clcNorm(i.cat)) && !extra.some((c) => clcNorm(c) === clcNorm(i.cat))) extra.push(i.cat);
    });
    return base.slice(0, -1).concat(extra, [CLC_OTHER]);
  }

  _activeItems() {
    if (!this._active) return [];
    return this._mapItems(this._active, this._baseCats());
  }

  /* ---------- servizi ---------- */

  _call(service, data) {
    return this._callFor(this._active, service, data);
  }

  _setLocal(uid, patch) {
    const list = this._items[this._active] || [];
    this._items[this._active] = list.map((i) => (i.uid === uid ? Object.assign({}, i, patch) : i));
  }

  _showToast(msg, flashKey, cat) {
    this._toast = msg || '';
    this._flashKey = flashKey || null;
    if (cat && this._collapsed[cat]) { this._collapsed[cat] = false; this._saveUi(); }
    clearTimeout(this._tm);
    this._tm = setTimeout(() => { this._toast = ''; this._flashKey = null; this._renderToast(); this._renderList(); }, 2800);
    this._renderToast();
  }

  _rememberCat(name, cat) {
    this._ud.itemCats[clcNorm(name)] = cat;
    this._saveUserData();
  }

  /* ---------- popup delle liste ---------- */

  _openLists() {
    const dlg = this.shadowRoot.getElementById('listDlg');
    if (dlg.open) return;
    this._listEdit = null;
    this._toast = '';
    this._renderToast();
    this._showNewList(false);
    this._renderTabs();
    dlg.showModal();
    const cur = dlg.querySelector('.lopt[aria-current="true"]');
    if (cur) cur.focus();
  }

  _closeLists() {
    if (!this._built) return;
    const dlg = this.shadowRoot.getElementById('listDlg');
    if (dlg.open) dlg.close();
  }

  _showNewList(show) {
    this.shadowRoot.getElementById('newlist').hidden = !show;
    this.shadowRoot.getElementById('newlistBtn').hidden = show;
  }

  /* ---------- popup di inserimento ---------- */

  _addOpen() { return !!this._built && this.shadowRoot.getElementById('addDlg').open; }

  _openAdd() {
    if (!this._active || this._addOpen()) return;
    const root = this.shadowRoot;
    this._editUid = null;
    this._confirmItemDel = false;
    this._toast = '';
    this._renderToast();
    this._renderList();
    this._resetAdd();
    this._renderCatSelect('__auto');
    root.getElementById('addTitle').textContent = 'Aggiungi a «' + this._entityName(this._active) + '»';
    root.getElementById('addDlg').showModal();
    root.getElementById('inp').focus();
  }

  _closeAdd() { if (this._addOpen()) this.shadowRoot.getElementById('addDlg').close(); }

  _resetAdd() {
    const root = this.shadowRoot;
    ['inp', 'qty', 'unit', 'newcatInp'].forEach((id) => { root.getElementById(id).value = ''; });
    root.getElementById('newcat').hidden = true;
    this._pending = null;
    this._askQty = null;
    this._renderPending();
    this._renderAsk();
    this._renderToast();
  }

  _add(force) {
    const inp = this.shadowRoot.getElementById('inp');
    const qtyInp = this.shadowRoot.getElementById('qty');
    const raw = (inp.value || '').trim();
    if (!raw || !this._active) return;
    const unitSel = this.shadowRoot.getElementById('unit');
    const qty = clcQtyJoin(qtyInp.value, unitSel.value);
    const items = this._activeItems();
    const found = items.find((i) => clcNorm(i.name) === clcNorm(raw));
    if (found) { this._reuse(found); return; }
    if (!force) {
      const sim = items.filter((i) => clcSimilar(raw, i.name));
      if (sim.length) {
        this._pending = { name: clcCap(raw), uids: sim.map((i) => i.uid) };
        this._toast = '';
        this._renderPending(); this._renderToast();
        this.shadowRoot.getElementById('pending').scrollIntoView({ block: 'nearest' });
        return;
      }
    }
    const sel = this.shadowRoot.getElementById('cat').value;
    const cats = this._cats(items);
    const name = clcCap(raw);
    const cat = (sel && sel !== '__auto' && cats.includes(sel)) ? sel : this._guessCat(name, cats);
    if (sel && sel !== '__auto') this._rememberCat(name, cat);
    const data = { item: name };
    if (this._supportsDesc(this._active)) data.description = clcBuildDesc(cat, qty, '');
    else { this._rememberCat(name, cat); this._rememberQty(name, qty); }
    this._call('add_item', data);
    this._record({ type: 'add', name });
    inp.value = '';
    qtyInp.value = '';
    unitSel.value = '';
    this._pending = null;
    this._renderPending();
    this._showToast('«' + name + '» aggiunta in ' + cat + ' · ' + clcQtyLabel(qty), clcNorm(name), cat);
    this._renderList();
    inp.focus(); // il popup resta aperto per la voce successiva
  }

  // voce già in lista: se la quantità non è stata scritta, la chiede
  _reuse(item) {
    const inp = this.shadowRoot.getElementById('inp');
    const qtyInp = this.shadowRoot.getElementById('qty');
    const unitSel = this.shadowRoot.getElementById('unit');
    const typed = (clcQty(qtyInp.value) || unitSel.value) ? clcQtyJoin(qtyInp.value, unitSel.value) : '';
    inp.value = '';
    qtyInp.value = '';
    unitSel.value = '';
    this._pending = null;
    this._renderPending();
    if (typed) { this._applyReuse(item, typed); inp.focus(); return; }
    this._askQty = item.uid;
    this._toast = '';
    this._renderToast();
    this._renderAsk();
    const a = this.shadowRoot.getElementById('askQtyInp');
    if (a) a.focus();
  }

  // toglie la spunta e imposta la quantità (vuota = 1)
  _applyReuse(item, value) {
    const qty = clcQtyOr1(value);
    const qtyChanged = qty !== (item.qty || '');
    const data = { item: item.uid };
    const patch = {};
    if (item.done) { data.status = 'needs_action'; patch.status = 'needs_action'; }
    if (qtyChanged) {
      if (this._supportsDesc(this._active)) {
        data.description = clcBuildDesc(item.cat, qty, item.rest);
        patch.description = data.description;
      } else {
        this._rememberQty(item.name, qty);
      }
    }
    if (Object.keys(patch).length || qtyChanged) this._record(this._snapshot(item, 'riaggiunta'));
    if (Object.keys(patch).length) {
      this._setLocal(item.uid, patch);
      this._call('update_item', data);
    }
    let msg = item.done ? '«' + item.name + '» rimessa in lista' : '«' + item.name + '» è già in lista';
    msg += ' · quantità: ' + clcQtyLabel(qty);
    this._showToast(msg, clcNorm(item.name), item.cat);
    this._renderData();
  }

  _closeAsk() {
    this._askQty = null;
    this._renderAsk();
  }

  _confirmAsk(value) {
    const item = this._activeItems().find((i) => i.uid === this._askQty);
    this._askQty = null;
    this._renderAsk();
    if (item) this._applyReuse(item, value);
    const inp = this.shadowRoot.getElementById('inp');
    if (inp) inp.focus();
  }

  _askValue() {
    const n = this.shadowRoot.getElementById('askQtyInp');
    const u = this.shadowRoot.getElementById('askUnit');
    return clcQtyJoin(n ? n.value : '', u ? u.value : '');
  }

  _renderAsk() {
    if (!this._built) return;
    const el = this.shadowRoot.getElementById('askqty');
    const item = this._askQty ? this._activeItems().find((i) => i.uid === this._askQty) : null;
    if (!item) { this._askQty = null; el.innerHTML = ''; return; }
    const n = clcEsc(item.name);
    const prev = item.qty ? `<button type="button" class="btn small ghost" data-action="ask-prev">Come prima: ${clcEsc(clcQtyLabel(item.qty))}</button>` : '';
    el.innerHTML = `<div class="panel" role="group" aria-label="Quantità di ${n}">
      <label class="msg" for="askQtyInp"><strong>«${n}»</strong> ${item.done ? 'era già nella lista, spuntata' : 'è già in lista'}. Inserisci la quantità:</label>
      <div class="addcat">
        <input id="askQtyInp" class="small qtyin" type="text" inputmode="decimal" placeholder="1" maxlength="16" autocomplete="off" enterkeyhint="done">
        <label for="askUnit" class="sr">Unità di misura</label>
        <select id="askUnit" class="unit">${clcUnitOptions(clcQtyParts(item.qty).unit)}</select>
        <button type="button" class="btn small" data-action="ask-ok">Conferma</button>
      </div>
      <div class="actions">${prev}<button type="button" class="btn small ghost" data-action="ask-cancel">Annulla</button></div>
      <div class="sub">Se lasci vuoto, la quantità è 1.</div>
    </div>`;
  }

  _rememberQty(name, qty) {
    const k = clcNorm(name);
    if (qty) this._ud.itemQty[k] = qty; else delete this._ud.itemQty[k];
    this._saveUserData();
  }

  _setQty(item, value) {
    const qty = clcQtyOr1(value);
    if (qty === (item.qty || '')) return;
    if (this._supportsDesc(this._active)) {
      const description = clcBuildDesc(item.cat, qty, item.rest);
      this._setLocal(item.uid, { description });
      this._call('update_item', { item: item.uid, description });
    } else {
      this._rememberQty(item.name, qty);
    }
  }

  _openEdit(item, focusId) {
    if (!item) return;
    this._editUid = item.uid;
    this._renderList();
    const f = this.shadowRoot.getElementById(focusId || 'eName');
    if (f) { f.focus(); if (f.select) f.select(); }
  }

  _closeEdit() {
    this._editUid = null;
    this._confirmItemDel = false;
    this._renderList();
  }

  _saveEdit() {
    const item = this._activeItems().find((i) => i.uid === this._editUid);
    if (!item) { this._closeEdit(); return; }
    const root = this.shadowRoot;
    const name = clcCap((root.getElementById('eName').value || '').replace(/\s+/g, ' ').trim());
    const qty = clcQtyJoin(root.getElementById('eQty').value, root.getElementById('eUnit').value);
    const catSel = root.getElementById('eCat').value;
    if (!name) { this._showToast('Il nome non può essere vuoto'); return; }
    const renamed = name !== item.name;
    if (renamed && this._activeItems().some((i) => i.uid !== item.uid && clcNorm(i.name) === clcNorm(name))) {
      this._showToast('«' + name + '» è già in lista');
      return;
    }
    const cat = catSel || item.cat;
    const data = { item: item.uid };
    const patch = {};
    if (renamed) { data.rename = name; patch.summary = name; }
    if (this._supportsDesc(this._active)) {
      if (cat !== item.cat || qty !== (item.qty || '')) {
        data.description = clcBuildDesc(cat, qty, item.rest);
        patch.description = data.description;
      }
    }
    const snap = this._snapshot(item, 'modifica');
    if (cat !== item.cat || renamed) this._rememberCat(name, cat);
    if (!this._supportsDesc(this._active)) {
      if (renamed) this._rememberQty(item.name, '');
      this._rememberQty(name, qty);
    }
    if (Object.keys(patch).length || cat !== item.cat || qty !== item.qty) this._record(snap);
    if (Object.keys(patch).length) {
      this._setLocal(item.uid, patch);
      this._call('update_item', data);
    }
    this._editUid = null;
    this._showToast('', clcNorm(name), cat);
    this._renderData();
  }


  _toggle(item) {
    this._record(this._snapshot(item, 'spunta'));
    const status = item.done ? 'needs_action' : 'completed';
    this._setLocal(item.uid, { status });
    this._call('update_item', { item: item.uid, status });
    this._renderData();
  }

  _remove(item) {
    this._record({ type: 'remove', what: 'eliminazione di «' + item.name + '»', items: [this._raw(item)] });
    this._items[this._active] = (this._items[this._active] || []).filter((i) => i.uid !== item.uid);
    this._call('remove_item', { item: [item.uid] });
    this._renderData();
  }



  _clearDone() {
    const done = this._activeItems().filter((i) => i.done);
    if (!done.length) return;
    this._record({ type: 'remove', what: 'rimozione di ' + done.length + (done.length === 1 ? ' voce spuntata' : ' voci spuntate'), items: done.map((i) => this._raw(i)) });
    this._items[this._active] = (this._items[this._active] || []).filter((i) => i.status !== 'completed');
    this._call('remove_completed_items', {});
    this._renderData();
  }

  /* ---------- annulla ---------- */

  _raw(item) {
    const it = (this._items[this._active] || []).find((x) => x.uid === item.uid) || {};
    return { summary: item.name, status: item.done ? 'completed' : 'needs_action', description: it.description || '', cat: item.cat, qty: item.qty };
  }

  _snapshot(item, what) {
    return { type: 'update', uid: item.uid, what: what + ' di «' + item.name + '»', name: item.name, prev: this._raw(item) };
  }

  _record(entry) {
    entry.list = this._active;
    this._undo = (this._undo || []).concat([entry]).slice(-30);
  }

  _canUndo() { return (this._undo || []).some((e) => e.list === this._active); }

  _doUndo() {
    const stack = this._undo || [];
    let idx = -1;
    for (let i = stack.length - 1; i >= 0; i -= 1) { if (stack[i].list === this._active) { idx = i; break; } }
    if (idx < 0) return;
    const e = stack.splice(idx, 1)[0];
    const list = e.list;
    const desc = this._supportsDesc(list);
    const items = this._items[list] || [];
    if (e.type === 'add') {
      const it = items.find((x) => clcNorm(x.summary) === clcNorm(e.name));
      if (it) {
        this._items[list] = items.filter((x) => x.uid !== it.uid);
        this._callFor(list, 'remove_item', { item: [it.uid] });
      }
      this._showToast('Annullata l\'aggiunta di «' + e.name + '»');
    } else if (e.type === 'update') {
      const it = items.find((x) => x.uid === e.uid);
      if (it) {
        const p = e.prev;
        const data = { item: it.uid };
        const patch = {};
        if (it.summary !== p.summary) { data.rename = p.summary; patch.summary = p.summary; }
        if (it.status !== p.status) { data.status = p.status; patch.status = p.status; }
        if (desc && (it.description || '') !== p.description) { data.description = p.description; patch.description = p.description; }
        if (!desc) {
          if (clcNorm(it.summary) !== clcNorm(p.summary)) this._rememberQty(it.summary, '');
          this._rememberQty(p.summary, p.qty);
          this._rememberCat(p.summary, p.cat);
        }
        if (Object.keys(patch).length) {
          this._items[list] = items.map((x) => (x.uid === it.uid ? Object.assign({}, x, patch) : x));
          this._callFor(list, 'update_item', data);
        }
      }
      this._showToast('Annullata: ' + e.what, clcNorm(e.prev.summary), e.prev.cat);
    } else if (e.type === 'remove') {
      e.items.forEach((p) => this._readd(list, p));
      this._showToast('Annullata: ' + e.what, e.items.length === 1 ? clcNorm(e.items[0].summary) : null, e.items[0] && e.items[0].cat);
    }
    this._renderData();
  }

  // rimette una voce eliminata, con descrizione e stato
  _readd(list, p) {
    if (this._isPriv(list)) {
      this._privOp(list, 'add_item', { item: p.summary, description: p.description });
      const L = this._privList(list);
      const added = L && L.items[L.items.length - 1];
      if (added && p.status === 'completed') this._privOp(list, 'update_item', { item: added.uid, status: 'completed' });
      return;
    }
    const data = { item: p.summary };
    if (this._supportsDesc(list) && p.description) data.description = p.description;
    if (!this._supportsDesc(list)) { this._rememberQty(p.summary, p.qty); this._rememberCat(p.summary, p.cat); }
    if (p.status === 'completed') this._fixups = (this._fixups || []).concat([{ list, key: clcNorm(p.summary) }]);
    this._callFor(list, 'add_item', data);
  }

  // dopo aver rimesso una voce spuntata, appena arriva la rispunta
  _applyFixups(list) {
    if (!this._fixups || !this._fixups.length) return;
    this._fixups = this._fixups.filter((f) => {
      if (f.list !== list) return true;
      const it = (this._items[list] || []).find((x) => clcNorm(x.summary) === f.key && x.status !== 'completed');
      if (!it) return true;
      this._callFor(list, 'update_item', { item: it.uid, status: 'completed' });
      return false;
    });
  }

  /* ---------- categorie ---------- */

  _setCats(list) {
    this._ud.categories = list.filter((c) => clcNorm(c) !== clcNorm(CLC_OTHER)).concat([CLC_OTHER]);
    this._saveUserData();
  }

  _addCat(name, select) {
    const n = clcCatName(name);
    if (!n) return false;
    const base = this._baseCats();
    const existing = base.find((c) => clcNorm(c) === clcNorm(n));
    if (existing) {
      this._showToast('La categoria «' + existing + '» esiste già');
    } else {
      this._setCats(base.slice(0, -1).concat([n]));
    }
    this._renderCatSelect(select ? (existing || n) : undefined);
    this._renderData();
    if (this._manageOpen) this._renderManage();
    return true;
  }

  // Riassegna le voci di tutte le liste da una categoria a un'altra
  _reassign(from, to) {
    const base = this._baseCats();
    Object.keys(this._ud.itemCats).forEach((k) => {
      if (clcNorm(this._ud.itemCats[k]) === clcNorm(from)) { if (to === CLC_OTHER) delete this._ud.itemCats[k]; else this._ud.itemCats[k] = to; }
    });
    this._listIds().forEach((eid) => {
      if (!this._supportsDesc(eid)) return;
      this._mapItems(eid, base).forEach((i) => {
        if (clcNorm(i.cat) !== clcNorm(from)) return;
        const description = clcBuildDesc(to, i.qty, i.rest);
        this._items[eid] = (this._items[eid] || []).map((x) => (x.uid === i.uid ? Object.assign({}, x, { description }) : x));
        this._callFor(eid, 'update_item', { item: i.uid, description });
      });
    });
  }

  _catAction(action, ci) {
    const cats = this._cats(this._activeItems());
    const name = cats[ci];
    if (name == null || name === CLC_OTHER) return;
    const base = this._baseCats().slice(0, -1);
    if (!base.includes(name)) base.push(name); // categoria trovata solo sulle voci
    const idx = base.indexOf(name);
    if (action === 'up' && idx > 0) { base.splice(idx, 1); base.splice(idx - 1, 0, name); this._setCats(base); }
    if (action === 'down' && idx < base.length - 1) { base.splice(idx, 1); base.splice(idx + 1, 0, name); this._setCats(base); }
    if (action === 'edit') { this._editCat = ci; this._confirmDel = -1; }
    if (action === 'del') {
      if (this._confirmDel !== ci) { this._confirmDel = ci; this._renderManage(); return; }
      base.splice(idx, 1);
      this._reassign(name, CLC_OTHER);
      this._setCats(base);
      this._confirmDel = -1;
      this._showToast('Categoria «' + name + '» eliminata: le sue voci sono in ' + CLC_OTHER);
    }
    if (action === 'save') {
      const inp = this.shadowRoot.getElementById('ren');
      const nn = clcCatName(inp ? inp.value : '');
      if (nn && nn !== name) {
        if (base.some((c) => c !== name && clcNorm(c) === clcNorm(nn)) || clcNorm(nn) === clcNorm(CLC_OTHER)) {
          this._showToast('La categoria «' + nn + '» esiste già');
          return;
        }
        base[idx] = nn;
        this._reassign(name, nn);
        if (this._collapsed[name] != null) { this._collapsed[nn] = this._collapsed[name]; delete this._collapsed[name]; this._saveUi(); }
        this._setCats(base);
      }
      this._editCat = -1;
    }
    this._renderCatSelect();
    this._renderManage();
    this._renderData();
    if (action === 'edit') {
      const r = this.shadowRoot.getElementById('ren');
      if (r) { r.focus(); r.select(); }
    }
  }

  /* ---------- interfaccia ---------- */

  _build() {
    this._built = true;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${CLC_STYLE}</style>
      <ha-card>
        <div class="wrap">
          <div class="head" id="head" hidden><div class="title" id="title"></div></div>
          <div class="topbar">
            <button class="lbtn" data-action="open-lists" id="listBtn" type="button" aria-haspopup="dialog"></button>
            <button class="tool" data-action="sort" id="sortBtn" type="button"></button>
            <button class="tool" data-action="undo" id="undoBtn" type="button" title="Annulla l'ultima azione" aria-label="Annulla l'ultima azione">${CLC_ICONS.undo}</button>
            <button class="tool" data-action="fold-all" id="foldBtn" type="button"></button>
            <button class="tool add" data-action="open-add" id="openAdd" type="button" aria-haspopup="dialog" title="Aggiungi" aria-label="Aggiungi">${CLC_ICONS.plus}</button>
          </div>
          <div class="toast" id="toast" role="status" aria-live="polite"></div>
          <div class="list" id="list"></div>
          <div class="foot">
            <div class="prog"><div id="prog" style="width:0%"></div></div>
            <div class="line">
              <span id="progress"></span>
              <span class="r">
                <button class="link" type="button" data-action="manage">${CLC_ICONS.tags}Categorie</button>
                <button class="link" type="button" data-action="clear">Rimuovi spuntati</button>
              </span>
            </div>
          </div>
          <div id="manage"></div>
        </div>
      </ha-card>
      <dialog class="dlg" id="listDlg" aria-labelledby="listDlgTitle">
        <div class="dbody">
          <div class="dhead">
            <h2 id="listDlgTitle">Scegli la lista</h2>
            <button class="ibtn" type="button" data-action="close-lists" aria-label="Chiudi">${CLC_ICONS.x}</button>
          </div>
          <div class="lists" id="lists"></div>
          <div class="toast" id="listToast" role="status" aria-live="polite"></div>
          <button class="lundo" type="button" data-action="list-undo" id="listUndo" hidden></button>
          <button class="lnew" type="button" data-action="newlist" id="newlistBtn">${CLC_ICONS.plus}Nuova lista</button>
          <div class="panel" id="newlist" hidden>
            <label for="newlistInp" class="msg">Nome della nuova lista</label>
            <input id="newlistInp" class="small" type="text" placeholder="Es. Spesa, Regali, Farmacia" autocomplete="off">
            <fieldset class="vis">
              <legend class="sr">Chi può vedere la lista</legend>
              <label class="opt" id="optShared"><input type="radio" name="vis" value="shared" id="visShared"><span><b>${CLC_ICONS.users} Condivisa</b><small>La vedono e la modificano tutti gli utenti di casa</small></span></label>
              <label class="opt" id="optPrivate"><input type="radio" name="vis" value="private" id="visPrivate"><span><b>${CLC_ICONS.lock} Privata</b><small>La vedi e la modifichi solo tu</small></span></label>
            </fieldset>
            <div class="sub" id="newlistNote"></div>
            <div class="actions">
              <button class="btn small ghost" type="button" data-action="newlist-cancel">Annulla</button>
              <button class="btn small" type="button" data-action="newlist-save" id="newlistSave">Crea lista</button>
            </div>
          </div>
        </div>
      </dialog>
      <dialog class="dlg" id="addDlg" aria-labelledby="addTitle">
        <div class="dbody">
          <div class="dhead">
            <h2 id="addTitle">Aggiungi</h2>
            <button class="ibtn" type="button" data-action="close-add" aria-label="Chiudi">${CLC_ICONS.x}</button>
          </div>
          <label for="inp" class="sr">Nuova voce</label>
          <input id="inp" type="text" placeholder="Cosa vuoi aggiungere?" autocomplete="off" enterkeyhint="done">
          <div class="field">
            <label for="qty">Quantità</label>
            <input id="qty" class="qtyf" type="text" inputmode="decimal" placeholder="1" autocomplete="off" enterkeyhint="done" maxlength="16">
            <label for="unit" class="sr">Unità di misura</label>
            <select id="unit">${clcUnitOptions('')}</select>
          </div>
          <div class="field">
            <label for="cat">Categoria</label>
            <select id="cat" data-action="cat-select"></select>
          </div>
          <div class="panel" id="newcat" hidden>
            <label for="newcatInp" class="msg">Nome della nuova categoria</label>
            <div class="addcat">
              <input id="newcatInp" class="small" type="text" placeholder="Es. Elettronica" autocomplete="off">
              <button class="btn small" type="button" data-action="newcat-save">Crea</button>
            </div>
            <div class="actions"><button class="btn small ghost" type="button" data-action="newcat-cancel">Annulla</button></div>
          </div>
          <div id="pending"></div>
          <div id="askqty"></div>
          <div class="toast" id="addToast" role="status" aria-live="polite"></div>
          <div class="dact">
            <button class="btn ghost" type="button" data-action="close-add">Chiudi</button>
            <button class="btn" type="button" data-action="add">${CLC_ICONS.plus}Aggiungi</button>
          </div>
        </div>
      </dialog>`;
    root.addEventListener('click', (e) => this._onClick(e));
    root.addEventListener('change', (e) => this._onChange(e));
    root.addEventListener('keydown', (e) => this._onKey(e));
    // tenere premuta una voce (o tasto destro) apre la modifica
    const rowIdx = (e) => {
      const b = e.composedPath().find((n) => n.dataset && n.dataset.lp !== undefined);
      return b ? Number(b.dataset.i) : -1;
    };
    const cancelPress = () => { clearTimeout(this._pressTm); this._pressTm = null; };
    root.addEventListener('pointerdown', (e) => {
      this._suppressClick = false;
      if (e.button !== 0) return;
      const i = rowIdx(e);
      if (i < 0) return;
      this._pressXY = [e.clientX, e.clientY];
      cancelPress();
      this._pressTm = setTimeout(() => {
        this._pressTm = null;
        this._suppressClick = true;
        if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* ignorato */ } }
        this._openEdit(this._rows[i]);
      }, 500);
    });
    root.addEventListener('pointermove', (e) => {
      if (this._pressTm && this._pressXY && Math.hypot(e.clientX - this._pressXY[0], e.clientY - this._pressXY[1]) > 10) cancelPress();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => root.addEventListener(ev, cancelPress));
    root.addEventListener('contextmenu', (e) => {
      const i = rowIdx(e);
      if (i < 0) return;
      e.preventDefault();
      cancelPress();
      const item = this._rows[i];
      if (item && this._editUid !== item.uid) this._openEdit(item);
    });
    root.getElementById('addDlg').addEventListener('close', () => this._resetAdd());
    root.getElementById('listDlg').addEventListener('close', () => { this._listEdit = null; this._showNewList(false); this._renderTabs(); this._renderToast(); });
    // i popup si chiudono anche toccando fuori, ma solo se il tocco è iniziato fuori
    ['addDlg', 'listDlg'].forEach((id) => {
      const dlg = root.getElementById(id);
      let downOut = false;
      dlg.addEventListener('pointerdown', (e) => { downOut = e.target === dlg; });
      dlg.addEventListener('click', (e) => { if (downOut && e.target === dlg) dlg.close(); });
    });
    root.getElementById('inp').addEventListener('input', () => {
      if (this._pending) { this._pending = null; this._renderPending(); }
      if (this._askQty) this._closeAsk();
    });
  }

  _onKey(e) {
    const t = e.composedPath()[0];
    if (!t || t.tagName !== 'INPUT') return;
    e.stopPropagation();
    if ((t.id === 'eName' || t.id === 'eQty') && e.key === 'Escape') { e.preventDefault(); this._closeEdit(); return; }
    if (t.id === 'askQtyInp' && e.key === 'Escape') { e.preventDefault(); this._closeAsk(); return; }
    if (t.id === 'listName' && e.key === 'Escape') { e.preventDefault(); this._closeListEdit(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (t.id === 'inp' || t.id === 'qty') this._add(false);
    else if (t.id === 'eName' || t.id === 'eQty') this._saveEdit();
    else if (t.id === 'askQtyInp') this._confirmAsk(this._askValue());
    else if (t.id === 'newcatInp') this._saveNewCat();
    else if (t.id === 'mnew') this._addCatFromManage();
    else if (t.id === 'ren') this._catAction('save', this._editCat);
    else if (t.id === 'newlistInp') this._createList();
    else if (t.id === 'listName') this._renameList();
  }

  _onChange(e) {
    const t = e.composedPath()[0];
    if (!t || !t.dataset) return;
    if (t.dataset.action === 'cat-select' && t.value === '__new') {
      t.value = this._lastCatSel || '__auto';
      const box = this.shadowRoot.getElementById('newcat');
      box.hidden = false;
      const inp = this.shadowRoot.getElementById('newcatInp');
      inp.value = '';
      inp.focus();
    } else if (t.dataset.action === 'cat-select') {
      this._lastCatSel = t.value;
    }
  }

  _onClick(e) {
    if (this._suppressClick) { this._suppressClick = false; e.preventDefault(); return; }
    const btn = e.composedPath().find((n) => n.dataset && n.dataset.action && n.tagName === 'BUTTON');
    if (!btn) return;
    const a = btn.dataset.action;
    const i = btn.dataset.i != null ? Number(btn.dataset.i) : -1;
    const item = i >= 0 ? this._rows[i] : null;
    switch (a) {
      case 'open-add': this._openAdd(); break;
      case 'close-add': this._closeAdd(); break;
      case 'add': this._add(false); break;
      case 'add-force': this._add(true); break;
      case 'pick': if (item) this._reuse(item); break;
      case 'qty-edit': this._openEdit(item, 'eQty'); break;
      case 'edit': this._openEdit(item); break;
      case 'ask-ok': this._confirmAsk(this._askValue()); break;
      case 'ask-prev': {
        const it = this._activeItems().find((x) => x.uid === this._askQty);
        this._confirmAsk(it ? it.qty : '');
        break;
      }
      case 'ask-cancel': this._closeAsk(); break;
      case 'edit-save': this._saveEdit(); break;
      case 'edit-cancel': this._closeEdit(); break;
      case 'edit-del': {
        const it = this._activeItems().find((x) => x.uid === this._editUid);
        if (!it) { this._closeEdit(); break; }
        if (!this._confirmItemDel) { this._confirmItemDel = true; this._renderList(); break; }
        this._editUid = null; this._confirmItemDel = false;
        this._remove(it);
        break;
      }
      case 'cancel-pending': this._pending = null; this._renderPending(); break;
      case 'toggle': if (item) this._toggle(item); break;
      case 'remove': if (item) this._remove(item); break;
      case 'tab':
        this._active = btn.dataset.eid; this._pending = null; this._toast = ''; this._flashKey = null;
        this._editUid = null; this._askQty = null;
        this._closeLists(); this._renderAll(); break;
      case 'open-lists': this._openLists(); break;
      case 'close-lists': this._closeLists(); break;
      case 'newlist': this._openNewList(); break;
      case 'newlist-cancel': this._showNewList(false); break;
      case 'newlist-save': this._createList(); break;
      case 'list-edit': this._editList(btn.dataset.eid); break;
      case 'list-edit-cancel': case 'list-del-no': this._closeListEdit(); break;
      case 'list-rename': this._renameList(); break;
      case 'list-del': this._askDeleteList(); break;
      case 'list-del-yes': this._deleteList(); break;
      case 'list-undo': this._undoList(); break;
      case 'sort': this._sort = this._sort === 'cat' ? 'az' : 'cat'; this._saveUi(); this._renderData(); break;
      case 'group': {
        const c = this._catsCache[Number(btn.dataset.ci)];
        if (c != null) { this._collapsed[c] = !this._collapsed[c]; this._saveUi(); this._renderList(); }
        break;
      }
      case 'cart': this._cartOpen = !this._cartOpen; this._renderList(); break;
      case 'fold-all': {
        const visible = this._visibleCats || [];
        const allClosed = visible.length > 0 && visible.every((c) => this._collapsed[c]);
        visible.forEach((c) => { this._collapsed[c] = !allClosed; });
        this._saveUi(); this._renderList();
        break;
      }
      case 'clear': this._clearDone(); break;
      case 'undo': this._doUndo(); break;
      case 'manage': this._manageOpen = !this._manageOpen; this._editCat = -1; this._confirmDel = -1; this._renderManage(); break;
      case 'newcat-save': this._saveNewCat(); break;
      case 'newcat-cancel': this.shadowRoot.getElementById('newcat').hidden = true; break;
      case 'cat-up': this._catAction('up', Number(btn.dataset.ci)); break;
      case 'cat-down': this._catAction('down', Number(btn.dataset.ci)); break;
      case 'cat-edit': this._catAction('edit', Number(btn.dataset.ci)); break;
      case 'cat-save': this._catAction('save', Number(btn.dataset.ci)); break;
      case 'cat-cancel': this._editCat = -1; this._renderManage(); break;
      case 'cat-del': this._catAction('del', Number(btn.dataset.ci)); break;
      case 'cat-add': this._addCatFromManage(); break;
      default: break;
    }
  }

  _saveNewCat() {
    const inp = this.shadowRoot.getElementById('newcatInp');
    if (this._addCat(inp.value, true)) {
      this.shadowRoot.getElementById('newcat').hidden = true;
      this.shadowRoot.getElementById('inp').focus();
    }
  }

  _addCatFromManage() {
    const inp = this.shadowRoot.getElementById('mnew');
    if (inp && this._addCat(inp.value, false)) {
      const again = this.shadowRoot.getElementById('mnew');
      if (again) { again.value = ''; again.focus(); }
    }
  }

  _isAdmin() { return !!(this._hass && this._hass.user && this._hass.user.is_admin); }

  // con l'integrazione Custom List chiunque può creare liste condivise
  _hasCreateService() {
    const s = this._hass && this._hass.services && this._hass.services.custom_list;
    return !!(s && s.create_list);
  }

  _canCreateShared() { return this._hasCreateService() || this._isAdmin(); }

  _openNewList() {
    this._listEdit = null;
    this._renderTabs();
    this._showNewList(true);
    const can = this._canCreateShared();
    const shared = this.shadowRoot.getElementById('visShared');
    shared.disabled = !can;
    this.shadowRoot.getElementById('optShared').classList.toggle('off', !can);
    (can ? shared : this.shadowRoot.getElementById('visPrivate')).checked = true;
    this.shadowRoot.getElementById('newlistNote').textContent = can ? ''
      : 'Per creare liste condivise serve l\'integrazione Custom List: chiedi a un amministratore di aggiungerla. Intanto puoi creare liste private.';
    const inp = this.shadowRoot.getElementById('newlistInp');
    inp.value = '';
    inp.focus();
    this.shadowRoot.getElementById('newlist').scrollIntoView({ block: 'nearest' });
  }

  async _createList() {
    const root = this.shadowRoot;
    const name = clcCatName(root.getElementById('newlistInp').value);
    const note = root.getElementById('newlistNote');
    if (!name) { note.textContent = 'Scrivi un nome per la lista.'; return; }
    if (this._listIds().some((id) => clcNorm(this._entityName(id)) === clcNorm(name))) {
      note.textContent = 'Hai già una lista con questo nome.';
      return;
    }
    const priv = root.getElementById('visPrivate').checked;
    if (priv) {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      this._priv.lists.push({ id, name, items: [] });
      this._items['p:' + id] = [];
      this._active = 'p:' + id;
      this._savePriv();
      this._closeLists();
      this._renderAll();
      this._showToast('Lista privata «' + name + '» creata: la vedi solo tu');
      return;
    }
    if (!this._canCreateShared()) return;
    const btn = root.getElementById('newlistSave');
    btn.disabled = true;
    note.textContent = 'Creo la lista…';
    let created = null;
    try {
      if (this._hasCreateService()) {
        const r = await this._hass.callWS({
          type: 'call_service', domain: 'custom_list', service: 'create_list',
          service_data: { name }, return_response: true,
        });
        created = r && r.response ? r.response.entity_id : null;
      } else {
        const flow = await this._hass.callApi('POST', 'config/config_entries/flow', { handler: 'local_todo', show_advanced_options: false });
        const res = await this._hass.callApi('POST', 'config/config_entries/flow/' + flow.flow_id, { todo_list_name: name });
        if (res.type === 'abort') throw new Error(res.reason === 'already_configured' ? 'esiste già una lista con questo nome' : res.reason);
        if (res.type !== 'create_entry') throw new Error('creazione non completata');
      }
      this._closeLists();
      note.textContent = '';
      if (this._config.entities.length) {
        this._showToast('Lista «' + name + '» creata. Per vederla qui aggiungila alle entities della card.');
      } else {
        if (created) this._selectShared(created); else this._selectAfter = name;
        this._showToast('Lista condivisa «' + name + '» creata: la vedono tutti');
      }
    } catch (e) {
      note.textContent = 'Non sono riuscito a creare la lista: ' + (e && (e.message || e.body && e.body.message) ? (e.message || e.body.message) : 'errore');
    }
    btn.disabled = false;
  }

  /* ---------- rinomina, elimina e annulla delle liste ---------- */

  _hasListServices() {
    const c = this._hass && this._hass.services && this._hass.services.custom_list;
    return !!(c && c.rename_list && c.delete_list && c.restore_list);
  }

  // le liste condivise si modificano solo se l'integrazione ha i servizi
  _canEditList(id) { return this._isPriv(id) || this._hasListServices(); }

  // si eliminano dalla card solo le liste locali: le altre appartengono a un'altra integrazione
  _canDeleteList(id) {
    if (this._isPriv(id)) return true;
    const reg = this._hass.entities && this._hass.entities[id];
    return !reg || !reg.platform || reg.platform === 'local_todo';
  }

  async _listService(service, data) {
    const r = await this._hass.callWS({ type: 'call_service', domain: 'custom_list', service, service_data: data, return_response: true });
    return (r && r.response) || {};
  }

  _editList(id) {
    this._listEdit = { id, confirm: false };
    this._toast = '';
    this._renderToast();
    this._showNewList(false);
    this._renderTabs();
    const inp = this.shadowRoot.getElementById('listName');
    if (inp) { inp.focus(); inp.select(); }
  }

  _closeListEdit() {
    this._listEdit = null;
    this._renderTabs();
  }

  _pushListUndo(entry) { this._listUndo = (this._listUndo || []).concat([entry]).slice(-20); }

  // esegue un'azione sulle liste una alla volta e mostra l'eventuale errore nel popup
  async _listAction(fn) {
    if (this._listBusy) return;
    this._listBusy = true;
    try {
      await fn();
    } catch (e) {
      this._showToast('Non riuscito: ' + ((e && (e.message || (e.body && e.body.message))) || 'errore'));
    }
    this._listBusy = false;
    this._renderTabs();
  }

  async _setListName(id, name) {
    if (this._isPriv(id)) {
      const L = this._privList(id);
      if (!L) throw new Error('la lista non c\'è più');
      L.name = name;
      this._savePriv();
      return;
    }
    await this._listService('rename_list', { entity_id: id, name });
  }

  _renameList() {
    const ed = this._listEdit;
    const inp = this.shadowRoot.getElementById('listName');
    if (!ed || !inp) return;
    const id = ed.id;
    const from = this._entityName(id);
    const name = clcCatName(inp.value);
    if (!name) { this._showToast('Scrivi un nome per la lista'); return; }
    if (name === from) { this._closeListEdit(); return; }
    if (this._nameTaken(name, id)) { this._showToast('Hai già una lista con questo nome'); return; }
    this._listAction(async () => {
      await this._setListName(id, name);
      this._pushListUndo({ type: 'rename', id, from, to: name });
      this._listEdit = null;
      this._showToast('«' + from + '» ora si chiama «' + name + '»');
    });
  }

  _nameTaken(name, skip) {
    return this._listIds().some((x) => x !== skip && clcNorm(this._entityName(x)) === clcNorm(name));
  }

  _askDeleteList() {
    if (!this._listEdit) return;
    this._listEdit.confirm = true;
    this._renderTabs();
    const no = this.shadowRoot.getElementById('listDelNo');
    if (no) no.focus();
  }

  _deleteList() {
    const ed = this._listEdit;
    if (!ed || !ed.confirm) return;
    const id = ed.id;
    const name = this._entityName(id);
    const wasActive = id === this._active;
    this._listAction(async () => {
      if (this._isPriv(id)) {
        const index = this._priv.lists.findIndex((l) => 'p:' + l.id === id);
        if (index < 0) return;
        const list = this._priv.lists.splice(index, 1)[0];
        this._savePriv();
        delete this._items[id];
        this._pushListUndo({ type: 'delete', id, name, list, index, wasActive });
        this._listEdit = null;
        if (wasActive) { this._active = this._listIds()[0] || null; this._editUid = null; }
        this._renderAll();
      } else {
        const res = await this._listService('delete_list', { entity_id: id });
        this._pushListUndo({ type: 'delete', id, name, restoreId: res.restore_id, wasActive });
        this._listEdit = null;
      }
      this._showToast('Lista «' + name + '» eliminata');
    });
  }

  _undoList() {
    const e = (this._listUndo || [])[(this._listUndo || []).length - 1];
    if (!e) return;
    this._listAction(async () => {
      if (e.type === 'rename') {
        if (this._nameTaken(e.from, e.id)) throw new Error('c\'è già una lista «' + e.from + '»');
        await this._setListName(e.id, e.from);
        this._showToast('La lista si chiama di nuovo «' + e.from + '»');
      } else {
        if (this._nameTaken(e.name)) throw new Error('c\'è già una lista «' + e.name + '»');
        if (e.list) {
          this._priv.lists.splice(e.index, 0, e.list);
          this._items[e.id] = e.list.items || [];
          this._savePriv();
          if (e.wasActive) this._active = e.id;
        } else {
          const res = await this._listService('restore_list', { restore_id: e.restoreId });
          // se l'id di prima era occupato, le azioni precedenti seguono quello nuovo
          if (res.entity_id && res.entity_id !== e.id) {
            this._listUndo.forEach((u) => { if (u !== e && u.id === e.id) u.id = res.entity_id; });
            (this._undo || []).forEach((u) => { if (u.list === e.id) u.list = res.entity_id; });
          }
          if (e.wasActive) this._selectShared(res.entity_id);
        }
        this._showToast('Lista «' + e.name + '» ripristinata con le sue voci');
      }
      this._listUndo = this._listUndo.filter((u) => u !== e);
      this._renderAll();
    });
  }

  // apre una lista condivisa appena creata, anche se l'entità deve ancora arrivare
  _selectShared(id) {
    if (!id) return;
    if (this._entityIds().includes(id)) { this._active = id; this._renderAll(); } else this._selectAfterId = id;
  }

  _listRow(eid, left) {
    const name = clcEsc(this._entityName(eid));
    const ed = this._listEdit;
    if (ed && ed.id === eid && ed.confirm) {
      const n = (this._items[eid] || []).length;
      const what = n ? ` e ${n === 1 ? 'la sua voce' : 'le sue ' + n + ' voci'}` : '';
      return `<div class="panel" role="group" aria-label="Conferma eliminazione">
        <div class="msg">Eliminare la lista <strong>«${name}»</strong>${what}?${this._isPriv(eid) ? '' : ' È condivisa: sparisce per tutti gli utenti di casa.'}</div>
        <div class="actions"><button type="button" class="btn small ghost" data-action="list-del-no" id="listDelNo">No, tienila</button>
          <button type="button" class="btn small del" data-action="list-del-yes">Sì, elimina</button></div></div>`;
    }
    if (ed && ed.id === eid) {
      const conf = this._config.entities.find((e) => e.entity === eid);
      const fixed = !!(conf && conf.name);
      return `<div class="panel" role="group" aria-label="Modifica la lista ${name}">
        <label for="listName" class="msg">Nome della lista</label>
        <input id="listName" class="small" type="text" value="${name}" maxlength="40" autocomplete="off" enterkeyhint="done"${fixed ? ' disabled' : ''}>
        ${fixed ? '<div class="sub">Il nome è impostato nella configurazione della card: si cambia lì.</div>' : ''}
        ${this._canDeleteList(eid) ? '' : '<div class="sub">Questa lista appartiene a un\'altra integrazione: si elimina da lì.</div>'}
        <div class="eact">${this._canDeleteList(eid) ? '<button type="button" class="link danger" data-action="list-del">Elimina</button>' : ''}<span class="sp"></span>
          <button type="button" class="btn small ghost" data-action="list-edit-cancel">Annulla</button>
          ${fixed ? '' : '<button type="button" class="btn small" data-action="list-rename">Salva</button>'}</div></div>`;
    }
    return `<div class="lrow"><button type="button" class="lopt" data-action="tab" data-eid="${clcEsc(eid)}" aria-current="${eid === this._active}">
        <span class="lt">${name}<small>${this._isPriv(eid) ? CLC_ICONS.lock + 'Privata, la vedi solo tu' : 'Condivisa'}</small></span>
        <span class="n">${left} da spuntare</span></button>${this._canEditList(eid) ? `<button type="button" class="ibtn" data-action="list-edit" data-eid="${clcEsc(eid)}" aria-label="Modifica la lista ${name}" title="Rinomina o elimina">${CLC_ICONS.edit}</button>` : ''}</div>`;
  }

  _renderAll() {
    if (!this._built || !this._config) return;
    this.shadowRoot.getElementById('title').textContent = this._config.title;
    this.shadowRoot.getElementById('head').hidden = !this._config.title;
    this._renderTabs();
    this._renderCatSelect();
    this._renderPending();
    this._renderAsk();
    this._renderToast();
    this._renderData();
    this._renderManage();
  }

  _renderData() {
    this._renderTabs();
    this._renderList();
    this._renderFooter();
  }

  _renderTabs() {
    if (!this._built || !this._hass) return;
    const ids = this._listIds();
    const left = (eid) => (this._items[eid] || []).filter((i) => i.status !== 'completed').length;
    const a = this._active;
    const btn = this.shadowRoot.getElementById('listBtn');
    const name = a ? this._entityName(a) : 'Liste';
    btn.innerHTML = `${a && this._isPriv(a) ? CLC_ICONS.lock : ''}<span class="ln">${clcEsc(name)}</span>${a ? `<span class="n">${left(a)}</span>` : ''}${CLC_ICONS.down}`;
    btn.setAttribute('aria-label', a ? `Lista ${name}, ${left(a)} da spuntare. Cambia lista` : 'Scegli o crea una lista');
    if (this._listEdit && !ids.includes(this._listEdit.id)) this._listEdit = null;
    const box = this.shadowRoot.getElementById('lists');
    const old = this.shadowRoot.getElementById('listName');
    const typed = old && this._listEdit && this._listEdit.id === this._listEditDrawn ? [old.value, this.shadowRoot.activeElement === old] : null;
    box.innerHTML = ids.map((eid) => this._listRow(eid, left(eid))).join('');
    this._listEditDrawn = this._listEdit ? this._listEdit.id : null;
    // un aggiornamento in arrivo non cancella il nome che si sta scrivendo
    const inp = this.shadowRoot.getElementById('listName');
    if (typed && inp) { inp.value = typed[0]; if (typed[1]) inp.focus(); }
    const last = (this._listUndo || [])[(this._listUndo || []).length - 1];
    const undo = this.shadowRoot.getElementById('listUndo');
    undo.hidden = !last || !!this._listEdit;
    if (last) {
      undo.innerHTML = CLC_ICONS.undo + '<span>' + clcEsc(last.type === 'rename'
        ? 'Annulla il cambio nome: torna «' + last.from + '»' : 'Annulla l\'eliminazione di «' + last.name + '»') + '</span>';
    }
  }

  // tasti della riga in alto: ordinamento, annulla, comprimi
  _renderTools() {
    const root = this.shadowRoot;
    const byCat = this._sort === 'cat';
    const sort = root.getElementById('sortBtn');
    sort.innerHTML = byCat ? CLC_ICONS.tags : 'A–Z';
    sort.title = byCat ? 'Ordine per categorie: passa ad A–Z' : 'Ordine A–Z: passa alle categorie';
    sort.setAttribute('aria-label', sort.title);
    root.getElementById('undoBtn').disabled = !this._canUndo();
    const vis = this._visibleCats || [];
    const allClosed = vis.length > 0 && vis.every((c) => this._collapsed[c]);
    const fold = root.getElementById('foldBtn');
    fold.innerHTML = allClosed ? CLC_ICONS.unfold : CLC_ICONS.fold;
    fold.title = allClosed ? 'Espandi tutto' : 'Comprimi tutto';
    fold.setAttribute('aria-label', fold.title);
    fold.disabled = !vis.length;
  }

  _renderCatSelect(value) {
    if (!this._built) return;
    const sel = this.shadowRoot.getElementById('cat');
    const cur = value || sel.value || this._lastCatSel || '__auto';
    const cats = this._cats(this._activeItems());
    sel.innerHTML = '<option value="__auto">Automatica</option>'
      + cats.map((c) => `<option value="${clcEsc(c)}">${clcEsc(c)}</option>`).join('')
      + '<option value="__new">+ Nuova categoria…</option>';
    sel.value = (cur === '__auto' || cats.includes(cur)) ? cur : '__auto';
    this._lastCatSel = sel.value;
  }

  _renderPending() {
    if (!this._built) return;
    const el = this.shadowRoot.getElementById('pending');
    if (!this._pending) { el.innerHTML = ''; return; }
    const items = this._activeItems().filter((i) => this._pending.uids.includes(i.uid));
    if (!items.length) { this._pending = null; el.innerHTML = ''; return; }
    // le voci proposte usano lo stesso indice di _rows
    const picks = items.map((i) => {
      const idx = this._rowIndex(i);
      return `<button type="button" class="pick" data-action="pick" data-i="${idx}"><span>${clcEsc(i.name)}</span><span>${i.done ? 'spuntata · togli la spunta' : 'già in lista'}</span></button>`;
    }).join('');
    const n = clcEsc(this._pending.name);
    el.innerHTML = `<div class="panel" role="group" aria-label="Voci simili già in lista">
      <div class="msg">Hai già in lista qualcosa di simile a <strong>«${n}»</strong>. Scegli una voce esistente o aggiungine una nuova:</div>
      ${picks}
      <div class="actions">
        <button type="button" class="btn small ghost" data-action="cancel-pending">Annulla</button>
        <button type="button" class="btn small" data-action="add-force">Aggiungi solo «${n}»</button>
      </div></div>`;
  }

  _rowIndex(item) {
    let idx = this._rows.findIndex((r) => r.uid === item.uid);
    if (idx < 0) { this._rows.push(item); idx = this._rows.length - 1; }
    return idx;
  }

  _renderToast() {
    if (!this._built) return;
    // con il popup aperto il messaggio si vede lì, altrimenti sopra la lista
    const html = this._toast ? CLC_ICONS.info + '<span>' + clcEsc(this._toast) + '</span>' : '';
    const open = this._addOpen();
    const lists = this.shadowRoot.getElementById('listDlg').open;
    this.shadowRoot.getElementById('toast').innerHTML = open || lists ? '' : html;
    this.shadowRoot.getElementById('listToast').innerHTML = lists ? html : '';
    this.shadowRoot.getElementById('addToast').innerHTML = open ? html : '';
  }

  _row(item, showCat, cats) {
    const idx = this._rowIndex(item);
    const flash = this._flashKey && clcNorm(item.name) === this._flashKey;
    if (this._editUid === item.uid) {
      const copts = cats.map((c) => `<option value="${clcEsc(c)}"${c === item.cat ? ' selected' : ''}>${clcEsc(c)}</option>`).join('');
      return `<div class="row editing"><div class="editbox" role="group" aria-label="Modifica ${clcEsc(item.name)}">
        <label for="eName" class="sr">Nome</label>
        <input id="eName" class="small" type="text" value="${clcEsc(item.name)}" autocomplete="off" enterkeyhint="done">
        <div class="erow">
          <label for="eQty" class="sr">Quantità</label>
          <input id="eQty" class="small qtyin" type="text" inputmode="decimal" value="${clcEsc(clcQtyParts(item.qty).num)}" placeholder="1" maxlength="16" autocomplete="off" enterkeyhint="done">
          <label for="eUnit" class="sr">Unità di misura</label>
          <select id="eUnit" class="unit">${clcUnitOptions(clcQtyParts(item.qty).unit)}</select>
          <label for="eCat" class="sr">Categoria</label>
          <select id="eCat">${copts}</select>
        </div>
        <div class="eact">
          <button type="button" class="link danger" data-action="edit-del">${this._confirmItemDel ? 'Tocca di nuovo per eliminare' : 'Elimina'}</button>
          <span class="sp"></span>
          <button type="button" class="btn small ghost" data-action="edit-cancel">Annulla</button>
          <button type="button" class="btn small" data-action="edit-save">Salva</button>
        </div>
      </div></div>`;
    }
    let qty = '';
    {
      const ql = clcQtyLabel(item.qty);
      qty = `<button type="button" class="qty" data-action="qty-edit" data-i="${idx}" aria-label="Quantità di ${clcEsc(item.name)}: ${clcEsc(ql)}. Modifica">${clcEsc(ql)}</button>`;
    }
    return `<div class="row${flash ? ' flash' : ''}${item.done ? ' done' : ''}">
      <button type="button" class="chk" data-action="toggle" data-i="${idx}" data-lp aria-pressed="${item.done}" aria-label="${item.done ? 'Togli la spunta a' : 'Spunta'} ${clcEsc(item.name)}"><span class="box">${CLC_ICONS.check}</span></button>
      <span class="nm" data-i="${idx}" data-lp><span class="name">${clcEsc(item.name)}</span>${showCat ? `<span class="tag">${clcEsc(item.cat)}</span>` : ''}</span>
      ${qty}
      <button type="button" class="ibtn" data-action="edit" data-i="${idx}" aria-label="Modifica ${clcEsc(item.name)}" title="Modifica">${CLC_ICONS.edit}</button>
    </div>`;
  }

  _renderList() {
    if (!this._built) return;
    const el = this.shadowRoot.getElementById('list');
    this._visibleCats = [];
    this._renderTools();
    if (!this._hass) return;
    if (!this._active) {
      el.innerHTML = '<div class="empty">Nessuna lista: creane una dal tasto «Liste».</div>';
      return;
    }
    if (this._error) { el.innerHTML = `<div class="err">${clcEsc(this._error)}</div>`; return; }
    this._rows = [];
    const items = this._activeItems().sort((a, b) => a.name.localeCompare(b.name, 'it'));
    const cats = this._cats(items);
    this._catsCache = cats;
    const todo = items.filter((i) => !i.done);
    const cart = items.filter((i) => i.done);
    let html = '';
    this._visibleCats = [];
    const groups = this._sort === 'cat' ? cats.map((c, ci) => ({ c, ci, items: todo.filter((i) => i.cat === c) })).filter((g) => g.items.length) : [];
    if (!items.length) {
      html += '<div class="empty">Lista vuota: premi + per inserire la prima voce.</div>';
    } else if (!todo.length) {
      html += '<div class="empty">Hai spuntato tutto.</div>';
    }
    if (this._sort === 'cat') {
      this._visibleCats = groups.map((g) => g.c);
      groups.forEach((g) => {
        const open = !this._collapsed[g.c];
        html += `<div class="group"><button type="button" class="ghead" data-action="group" data-ci="${g.ci}" aria-expanded="${open}">${CLC_ICONS.chevron}<span class="gn">${clcEsc(g.c)}</span><span class="badge">${g.items.length}</span></button>`;
        if (open) html += g.items.map((i) => this._row(i, false, cats)).join('');
        html += '</div>';
      });
    } else if (todo.length) {
      html += '<div class="group">' + todo.map((i) => this._row(i, true, cats)).join('') + '</div>';
    }
    if (cart.length) {
      html += `<div class="group cart"><button type="button" class="ghead" data-action="cart" aria-expanded="${this._cartOpen}">${CLC_ICONS.chevron}<span class="gn">Spuntati</span><span class="badge">${cart.length}</span></button>`;
      if (this._cartOpen) html += cart.map((i) => this._row(i, true, cats)).join('');
      html += '</div>';
    }
    this._renderTools();
    const keep = {};
    if (this._renderedEditUid && this._renderedEditUid === this._editUid) {
      ['eName', 'eQty', 'eUnit', 'eCat'].forEach((id) => { const n = this.shadowRoot.getElementById(id); if (n) keep[id] = n.value; });
    }
    this._renderedEditUid = this._editUid;
    const focused = this.shadowRoot.activeElement ? this.shadowRoot.activeElement.id : null;
    el.innerHTML = html;
    Object.keys(keep).forEach((id) => { const n = this.shadowRoot.getElementById(id); if (n) n.value = keep[id]; });
    if (focused && keep[focused] !== undefined) { const n = this.shadowRoot.getElementById(focused); if (n) n.focus(); }
    if (this._pending) this._renderPending();
  }

  _renderFooter() {
    if (!this._built) return;
    this.shadowRoot.getElementById('openAdd').disabled = !this._active;
    const items = this._activeItems();
    const done = items.filter((i) => i.done).length;
    const pct = items.length ? Math.round((done / items.length) * 100) : 0;
    this.shadowRoot.getElementById('prog').style.width = pct + '%';
    this.shadowRoot.getElementById('progress').textContent = done + (done === 1 ? ' spuntata' : ' spuntate');
  }

  _renderManage() {
    if (!this._built) return;
    const el = this.shadowRoot.getElementById('manage');
    if (!this._manageOpen) { el.innerHTML = ''; return; }
    const cats = this._cats(this._activeItems());
    const last = cats.length - 2;
    const rows = cats.map((c, ci) => {
      if (c === CLC_OTHER) return `<div class="mrow"><span class="mn">${clcEsc(c)}</span><span class="fixed">sempre in fondo</span></div>`;
      if (ci === this._editCat) {
        return `<div class="mrow"><label for="ren" class="sr">Nuovo nome per ${clcEsc(c)}</label><input id="ren" class="small" type="text" value="${clcEsc(c)}" autocomplete="off">
          <button type="button" class="btn small" data-action="cat-save" data-ci="${ci}">Salva</button>
          <button type="button" class="btn small ghost" data-action="cat-cancel">Annulla</button></div>`;
      }
      const del = this._confirmDel === ci
        ? `<button type="button" class="ibtn danger" data-action="cat-del" data-ci="${ci}">Elimina?</button>`
        : `<button type="button" class="ibtn" data-action="cat-del" data-ci="${ci}" aria-label="Elimina ${clcEsc(c)}">${CLC_ICONS.x}</button>`;
      return `<div class="mrow"><span class="mn">${clcEsc(c)}</span>
        <button type="button" class="ibtn" data-action="cat-up" data-ci="${ci}" aria-label="Sposta su ${clcEsc(c)}"${ci === 0 ? ' disabled' : ''}>${CLC_ICONS.up}</button>
        <button type="button" class="ibtn" data-action="cat-down" data-ci="${ci}" aria-label="Sposta giù ${clcEsc(c)}"${ci === last ? ' disabled' : ''}>${CLC_ICONS.down}</button>
        <button type="button" class="ibtn" data-action="cat-edit" data-ci="${ci}" aria-label="Rinomina ${clcEsc(c)}">${CLC_ICONS.edit}</button>
        ${del}</div>`;
    }).join('');
    el.innerHTML = `<div class="panel">
      <div class="mhead"><span>Categorie</span><button type="button" class="btn small ghost" data-action="manage">Chiudi</button></div>
      <div>${rows}</div>
      <div class="addcat"><label for="mnew" class="sr">Nuova categoria</label><input id="mnew" class="small" type="text" placeholder="Nuova categoria" autocomplete="off">
        <button type="button" class="btn small" data-action="cat-add">${CLC_ICONS.plus}Aggiungi</button></div>
      <div class="sub">L'ordine delle categorie è quello in cui le vedi nella lista: mettile nell'ordine che preferisci (per la spesa, per esempio, quello dei reparti del supermercato).</div>
    </div>`;
  }
}

if (!customElements.get('custom-list-card')) {
  customElements.define('custom-list-card', CustomListCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'custom-list-card')) {
  window.customCards.push({
    type: 'custom-list-card',
    name: 'Custom List Card',
    description: 'Liste di ogni tipo (spesa, invitati, materiali, film…) con categorie personalizzabili, controllo dei doppioni, liste condivise e private.',
    preview: false,
  });
}

console.info('%c CUSTOM-LIST-CARD %c v' + CLC_VERSION + ' ', 'color:#fff;background:#0277bd;font-weight:700', 'color:#0277bd;background:#fff');
