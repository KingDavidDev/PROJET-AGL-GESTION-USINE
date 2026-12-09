// Vue "liste" générique : recherche, filtres, tri, export CSV
import { api } from '../api.js';
import { h, icon, renderCell, isNumericCol, debounce, toast, fmt } from '../ui.js';

export async function listView(container, def) {
  const state = { q: '', filters: {}, sort: null, dir: 1, rows: [] };

  const countEl = h('span', { class: 'count' });
  const tbody = h('tbody');
  const thead = h('thead');
  const csvLink = h('a', { class: 'btn', href: '#', download: `${def.name}.csv` }, icon('download'), 'Exporter (CSV)');

  const search = h('input', {
    type: 'search',
    placeholder: `Rechercher dans ${def.label.toLowerCase()}…`,
    oninput: debounce((e) => {
      state.q = e.target.value;
      charger();
    }),
  });

  const filtres = await Promise.all(
    (def.filters || []).map(async (f) => {
      const opts = f.options || (await api.options(f.ref).catch(() => []));
      return h(
        'select',
        {
          onchange: (e) => {
            state.filters[f.name] = e.target.value;
            charger();
          },
        },
        h('option', { value: '' }, `${f.label} : tous`),
        opts.map((o) => h('option', { value: o.value }, o.label))
      );
    })
  );

  function params() {
    return { q: state.q, ...state.filters };
  }

  function entetes() {
    thead.replaceChildren(
      h(
        'tr',
        {},
        def.columns.map((c) =>
          h(
            'th',
            {
              class: isNumericCol(c) ? 'num' : '',
              onclick: () => {
                state.dir = state.sort === c.name ? -state.dir : 1;
                state.sort = c.name;
                entetes();
                lignes();
              },
            },
            c.label,
            state.sort === c.name ? h('span', { class: 'sort' }, state.dir > 0 ? '▲' : '▼') : null
          )
        )
      )
    );
  }

  function lignes() {
    let rows = [...state.rows];
    if (state.sort) {
      const k = state.sort;
      const col = def.columns.find((c) => c.name === k);
      const key = col?.type === 'ref' ? k + '__label' : k;
      rows.sort((a, b) => {
        const x = a[key] ?? '';
        const y = b[key] ?? '';
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * state.dir;
      });
    }
    if (!rows.length) {
      tbody.replaceChildren(h('tr', {}, h('td', { colspan: def.columns.length, class: 'empty' }, 'Aucun enregistrement trouvé.')));
      return;
    }
    tbody.replaceChildren(
      ...rows.map((r) =>
        h(
          'tr',
          { onclick: () => (location.hash = `#/r/${def.name}/${encodeURIComponent(r[def.pk])}`) },
          def.columns.map((c) => h('td', { class: isNumericCol(c) ? 'num' : '' }, renderCell(c, r)))
        )
      )
    );
  }

  async function charger() {
    try {
      state.rows = await api.list(def.name, params());
      countEl.textContent = `${fmt.int(state.rows.length)} enregistrement(s)`;
      const qs = new URLSearchParams({ ...params(), format: 'csv' });
      csvLink.href = `/api/${def.name}?${qs}`;
      lignes();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  container.replaceChildren(
    h(
      'div',
      { class: 'page-head' },
      h('div', {}, h('h1', {}, def.label), h('p', {}, sousTitre(def))),
      h(
        'div',
        { class: 'actions' },
        csvLink,
        def.canWrite
          ? h('a', { class: 'btn btn-primary', href: `#/r/${def.name}/new` }, icon('plus'), 'Nouveau')
          : null
      )
    ),
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), search), filtres, countEl),
      h('div', { class: 'table-wrap' }, h('table', { class: 'grid' }, thead, tbody))
    )
  );
  entetes();
  await charger();
}

function sousTitre(def) {
  const textes = {
    lots: 'Lots fabriqués par ligne, avec les ouvriers ayant travaillé dessus.',
    incidents: "Incidents survenus sur les lots et temps d'arrêt associés.",
    interventions: 'Maintenance des machines : intervenants, durée et pièces consommées.',
    pieces: 'Pièces de rechange, stock, nomenclature et fournisseurs.',
    achats: "Historique des achats : prix et dates d'achat par fournisseur.",
    machines: 'Parc machines rattaché aux lignes de fabrication.',
  };
  return textes[def.name] || (def.canWrite ? 'Consultation et mise à jour.' : 'Consultation (lecture seule).');
}
