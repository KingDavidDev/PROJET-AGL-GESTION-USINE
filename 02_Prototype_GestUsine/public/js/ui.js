// Fonctions utilitaires d'interface : création d'éléments, icônes, formats, notifications

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Icônes (tracés simples 24x24, style "ligne")
const PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.8-3.8a6 6 0 01-7.9 7.9l-6.9 6.9a2.1 2.1 0 01-3-3l6.9-6.9a6 6 0 017.9-7.9l-3.8 3.8z"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  nut: '<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z"/><circle cx="12" cy="12" r="3.5"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6"/>',
  truck: '<path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  factory: '<path d="M2 20V9l6 4V9l6 4V9l6 4v7z"/><path d="M17 20v-4M12 20v-4M7 20v-4"/><path d="M20 13V3h2v17"/>',
  line: '<path d="M3 12h18"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><path d="M3 6h18M3 18h18"/>',
  users: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8"/>',
  user: '<path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  logout: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/>',
  download: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>',
  back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  save: '<path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.innerHTML = `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] || PATHS.list}</svg>`;
  return span.firstChild;
}

// ------------------------------------------------------------- formats

const nf = new Intl.NumberFormat('fr-FR');

export const fmt = {
  int: (v) => (v === null || v === undefined || v === '' ? '' : nf.format(v)),
  money: (v) => (v === null || v === undefined || v === '' ? '' : nf.format(Math.round(v)) + ' FCFA'),
  date: (v) => {
    if (!v) return '';
    const [y, m, d] = String(v).slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  },
  datetime: (v) => (v ? `${fmt.date(v)} ${String(v).slice(11, 16)}` : ''),
  duration: (v) => {
    if (v === null || v === undefined || v === '') return '';
    const n = Number(v);
    if (n < 60) return `${n} min`;
    const hh = Math.floor(n / 60);
    const mm = n % 60;
    return mm ? `${hh} h ${String(mm).padStart(2, '0')}` : `${hh} h`;
  },
};

const BADGES = {
  EN_SERVICE: 'b-success', TERMINEE: 'b-success',
  EN_PANNE: 'b-danger', HORS_SERVICE: 'b-muted',
  EN_MAINTENANCE: 'b-warning', EN_COURS: 'b-warning',
  PLANIFIEE: 'b-info',
};

export function badge(value, label) {
  return h('span', { class: `badge ${BADGES[value] || 'b-muted'}` }, label || value);
}

export function renderCell(col, row) {
  const v = row[col.name];
  switch (col.type) {
    case 'ref': return row[col.name + '__label'] ?? v ?? '';
    case 'date': return fmt.date(v);
    case 'datetime': return fmt.datetime(v);
    case 'money': return fmt.money(v);
    case 'duration': return fmt.duration(v);
    case 'int':
      if (col.alertIfPositive && v > 0) return h('span', { class: 'text-danger' }, fmt.int(v));
      return fmt.int(v);
    case 'bool': return v ? badge('EN_SERVICE', 'Oui') : badge('HORS_SERVICE', 'Non');
    case 'select': return col.options?.find((o) => o.value === v)?.label ?? v ?? '';
    case 'badge': return badge(v, col.options?.find((o) => o.value === v)?.label);
    case 'stock':
      return row.sous_seuil
        ? h('span', { class: 'text-danger', title: "Sous le seuil d'alerte" }, fmt.int(v), ' ⚠')
        : fmt.int(v);
    default: return v ?? '';
  }
}

export const isNumericCol = (c) => ['int', 'money', 'duration', 'stock'].includes(c.type);

// ------------------------------------------------------------- notifications

export function toast(message, type = 'ok') {
  const el = h('div', { class: `toast ${type}` }, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), 4000);
}

export function confirmDialog(title, message, okLabel = 'Confirmer') {
  return new Promise((resolve) => {
    const close = (v) => {
      back.remove();
      resolve(v);
    };
    const back = h(
      'div',
      { class: 'modal-back', onclick: (e) => e.target === back && close(false) },
      h(
        'div',
        { class: 'modal', role: 'dialog' },
        h('h3', {}, title),
        h('p', {}, message),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', onclick: () => close(false) }, 'Annuler'),
          h('button', { class: 'btn btn-primary', onclick: () => close(true) }, okLabel)
        )
      )
    );
    document.body.append(back);
  });
}

export function debounce(fn, ms = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function todayIso() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function nowIso() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}
