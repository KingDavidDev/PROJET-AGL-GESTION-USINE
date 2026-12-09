// Tableau de bord : indicateurs clés de production, d'arrêts, de maintenance et de stock
import { api } from '../api.js';
import { h, icon, fmt, badge, toast } from '../ui.js';

const SVGNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

const court = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(n));

function kpi(ic, couleur, valeur, libelle) {
  return h('div', { class: 'card kpi' }, h('div', { class: `ic ${couleur}` }, icon(ic)), h('div', {}, h('div', { class: 'v' }, valeur), h('div', { class: 'l' }, libelle)));
}

function graphiqueProduction(data) {
  const W = 720, H = 250, ml = 46, mb = 30, mt = 12, mr = 10;
  const max = Math.max(1, ...data.map((d) => d.quantite));
  const pas = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / pas) * pas;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Production des 14 derniers jours' });
  const ih = H - mb - mt;
  for (let i = 0; i <= 4; i++) {
    const y = mt + ih - (ih * i) / 4;
    svg.append(s('line', { x1: ml, x2: W - mr, y1: y, y2: y, stroke: '#e8ebf0' }));
    svg.append(s('text', { x: ml - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#8a93a3' }, court((top * i) / 4)));
  }
  const bw = (W - ml - mr) / data.length;
  data.forEach((d, i) => {
    const bh = (d.quantite / top) * ih;
    const x = ml + i * bw + bw * 0.18;
    const jour = new Date(d.jour + 'T00:00');
    const dim = jour.getDay() === 0;
    const rect = s('rect', { x, y: mt + ih - bh, width: bw * 0.64, height: Math.max(bh, d.quantite ? 2 : 0), rx: 3, fill: i === data.length - 1 ? '#f08a24' : '#1d4e89' });
    rect.append(s('title', {}, `${fmt.date(d.jour)} : ${fmt.int(d.quantite)} unités (${d.nb_lots} lot(s))`));
    svg.append(rect);
    svg.append(s('text', { x: x + bw * 0.32, y: H - 10, 'text-anchor': 'middle', 'font-size': 10.5, fill: dim ? '#c0c6d0' : '#6b7280' }, d.jour.slice(8, 10) + '/' + d.jour.slice(5, 7)));
  });
  return svg;
}

const COULEURS_ETAT = { EN_SERVICE: '#2e9d6a', EN_MAINTENANCE: '#e0a526', EN_PANNE: '#d64545', HORS_SERVICE: '#9aa3b0' };
const LIB_ETAT = { EN_SERVICE: 'En service', EN_MAINTENANCE: 'En maintenance', EN_PANNE: 'En panne', HORS_SERVICE: 'Hors service' };

function donutMachines(machines) {
  const total = machines.reduce((a, m) => a + m.n, 0) || 1;
  const svg = s('svg', { viewBox: '0 0 160 160', width: 150, height: 150 });
  const r = 58, c = 2 * Math.PI * r;
  let off = 0;
  svg.append(s('circle', { cx: 80, cy: 80, r, fill: 'none', stroke: '#eef1f5', 'stroke-width': 20 }));
  for (const m of machines) {
    const len = (m.n / total) * c;
    svg.append(s('circle', { cx: 80, cy: 80, r, fill: 'none', stroke: COULEURS_ETAT[m.etat], 'stroke-width': 20, 'stroke-dasharray': `${len} ${c - len}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 80 80)' }));
    off += len;
  }
  const enService = machines.find((m) => m.etat === 'EN_SERVICE')?.n || 0;
  svg.append(s('text', { x: 80, y: 78, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 700, fill: '#1f2937' }, Math.round((enService / total) * 100) + '%'));
  svg.append(s('text', { x: 80, y: 98, 'text-anchor': 'middle', 'font-size': 11, fill: '#6b7280' }, 'disponibles'));
  return h(
    'div',
    { style: 'display:flex;gap:18px;align-items:center' },
    svg,
    h('div', {}, machines.map((m) => h('div', { style: 'margin:6px 0;font-size:13px' }, h('i', { class: 'dot', style: `background:${COULEURS_ETAT[m.etat]}` }), `${LIB_ETAT[m.etat]} : `, h('b', {}, m.n))))
  );
}

export async function dashboardView(container) {
  let d;
  try {
    d = await api.get('/api/dashboard?jours=30');
  } catch (e) {
    toast(e.message, 'err');
    return;
  }
  const k = d.kpi;
  const maxArret = Math.max(1, ...d.arretsParType.map((a) => a.minutes));

  container.replaceChildren(
    h(
      'div',
      { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Tableau de bord'), h('p', {}, `Période : 30 derniers jours (du ${fmt.date(d.periode.debut)} au ${fmt.date(d.periode.fin)})`)),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/r/incidents' }, icon('alert'), 'Incidents'), h('a', { class: 'btn btn-primary', href: '#/r/lots/new' }, icon('plus'), 'Nouveau lot'))
    ),
    h(
      'div',
      { class: 'kpis' },
      kpi('box', 'ic-blue', fmt.int(k.nb_lots), 'Lots produits'),
      kpi('chart', 'ic-green', court(k.quantite_produite), 'Unités fabriquées'),
      kpi('alert', 'ic-red', fmt.int(k.nb_incidents), 'Incidents de production'),
      kpi('clock', 'ic-orange', fmt.duration(k.temps_arret), "Temps d'arrêt cumulé"),
      kpi('wrench', 'ic-violet', `${k.interventions_en_cours} / ${k.interventions_planifiees}`, 'Interventions en cours / planifiées'),
      kpi('nut', 'ic-grey', fmt.int(k.pieces_sous_seuil), "Pièces sous le seuil d'alerte")
    ),
    h(
      'div',
      { class: 'dash-grid' },
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, 'Production des 14 derniers jours'), h('small', {}, 'en unités, toutes lignes')),
        h('div', { class: 'card-body' }, graphiqueProduction(d.productionParJour))
      ),
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, 'État du parc machines'), h('small', {}, `MTTR : ${fmt.duration(k.mttr)}`)),
        h('div', { class: 'card-body' }, donutMachines(d.machines))
      )
    ),
    h(
      'div',
      { class: 'dash-grid equal' },
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, "Temps d'arrêt par type d'incident")),
        h(
          'div',
          { class: 'card-body' },
          d.arretsParType.map((a) =>
            h('div', { class: 'hbar' }, h('span', {}, a.libelle), h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${(a.minutes / maxArret) * 100}%` })), h('span', { class: 'val' }, fmt.duration(a.minutes)))
          )
        )
      ),
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, 'Derniers incidents'), h('a', { href: '#/r/incidents' }, 'Tout voir')),
        h(
          'div',
          { class: 'card-body' },
          h(
            'ul',
            { class: 'mini-list' },
            d.derniersIncidents.map((i) =>
              h('li', {}, h('div', {}, h('a', { href: `#/r/incidents/${i.num_incident}` }, i.type), h('div', { class: 'meta' }, `${i.ligne} · ${fmt.datetime(i.date_incident)}`)), h('span', { class: 'badge b-danger' }, fmt.duration(i.temps_arret)))
            )
          )
        )
      ),
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, 'Maintenance à venir')),
        h(
          'div',
          { class: 'card-body' },
          d.prochainesInterventions.length
            ? h(
                'ul',
                { class: 'mini-list' },
                d.prochainesInterventions.map((i) =>
                  h('li', {}, h('div', {}, h('a', { href: `#/r/interventions/${i.num_intervention}` }, `${i.code} - ${i.designation}`), h('div', { class: 'meta' }, fmt.datetime(i.date_heure_debut))), badge(i.statut, i.statut === 'EN_COURS' ? 'En cours' : 'Planifiée'))
                )
              )
            : h('p', { class: 'text-muted' }, 'Aucune intervention planifiée.')
        )
      )
    ),
    h(
      'div',
      { class: 'dash-grid' },
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, 'Synthèse par ligne de fabrication'), h('small', {}, '30 derniers jours')),
        h(
          'div',
          { class: 'table-wrap' },
          h(
            'table',
            { class: 'grid static' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Ligne'), h('th', { class: 'num' }, 'Quantité produite'), h('th', { class: 'num' }, "Temps d'arrêt"))),
            h('tbody', {}, d.productionParLigne.map((l) => h('tr', {}, h('td', {}, `L${l.num_ligne} - ${l.libelle}`), h('td', { class: 'num' }, fmt.int(l.quantite)), h('td', { class: 'num' }, fmt.duration(l.arret)))))
          )
        )
      ),
      h(
        'div',
        { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, 'Alertes de stock'), h('a', { href: '#/r/pieces' }, 'Pièces')),
        h(
          'div',
          { class: 'card-body' },
          d.alertesStock.length
            ? h(
                'ul',
                { class: 'mini-list' },
                d.alertesStock.map((p) =>
                  h('li', {}, h('div', {}, h('a', { href: `#/r/pieces/${encodeURIComponent(p.reference)}` }, p.libelle), h('div', { class: 'meta' }, `${p.reference} · seuil ${p.seuil_alerte}`)), h('span', { class: 'badge b-warning' }, `Stock : ${p.quantite_stock}`))
                )
              )
            : h('p', { class: 'text-muted' }, 'Aucune alerte.')
        )
      )
    )
  );
}
