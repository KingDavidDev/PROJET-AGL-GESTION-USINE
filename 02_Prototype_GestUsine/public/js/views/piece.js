// Fiche pièce : informations, nomenclature (composition) et fournisseurs / historique des prix
import { api } from '../api.js';
import { h, icon, fmt, toast } from '../ui.js';
import { formView } from './form.js';

export async function pieceView(container, def, ref) {
  let piece;
  try {
    piece = await api.one('pieces', ref);
  } catch (e) {
    container.replaceChildren(h('div', { class: 'card empty' }, e.message));
    return;
  }

  const zone = h('div');
  const onglets = [
    ['infos', 'Informations'],
    ['nomenclature', 'Nomenclature'],
    ['fournisseurs', "Fournisseurs et prix d'achat"],
  ];
  const tabs = h('div', { class: 'tabs' });
  let courant = 'infos';

  function rendreOnglets() {
    tabs.replaceChildren(
      ...onglets.map(([k, l]) => h('button', { type: 'button', class: k === courant ? 'on' : '', onclick: () => ouvrir(k) }, l))
    );
  }

  async function ouvrir(k) {
    courant = k;
    rendreOnglets();
    zone.replaceChildren(h('p', { class: 'text-muted' }, 'Chargement…'));
    if (k === 'infos') return formView(zone, def, ref, { embedded: true });
    if (k === 'nomenclature') return nomenclature(zone, def, ref);
    return fournisseurs(zone, def, ref);
  }

  const alerte = piece.quantite_stock <= piece.seuil_alerte;
  container.replaceChildren(
    h(
      'div',
      { class: 'sheet' },
      h(
        'div',
        { class: 'sheet-title' },
        h('div', {}, h('div', { class: 'sub' }, `Pièce ${piece.reference}`), h('h2', {}, piece.libelle)),
        h(
          'div',
          { class: 'actions' },
          h('span', { class: `badge ${alerte ? 'b-warning' : 'b-success'}` }, `Stock : ${fmt.int(piece.quantite_stock)}`),
          h('span', { class: 'badge b-info' }, `PU HT : ${fmt.money(piece.prix_unitaire_ht)}`)
        )
      ),
      tabs,
      zone
    )
  );
  ouvrir('infos');
}

async function nomenclature(zone, def, ref) {
  const n = await api.get(`/api/pieces/${encodeURIComponent(ref)}/nomenclature`);
  const options = (await api.options('pieces')).filter((o) => o.value !== ref);

  const selComp = h('select', {}, h('option', { value: '' }, '— Pièce composant —'), options.map((o) => h('option', { value: o.value }, o.label)));
  const qte = h('input', { type: 'number', min: 1, step: 1, value: 1 });

  async function ajouter(e) {
    e.preventDefault();
    try {
      await api.post(`/api/pieces/${encodeURIComponent(ref)}/nomenclature`, { ref_composant: selComp.value, quantite: qte.value });
      toast('Composant ajouté à la nomenclature');
      nomenclature(zone, def, ref);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  }
  async function retirer(comp) {
    try {
      await api.del(`/api/pieces/${encodeURIComponent(ref)}/nomenclature/${encodeURIComponent(comp)}`);
      toast('Composant retiré');
      nomenclature(zone, def, ref);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  }

  const lien = (r, l) => h('a', { href: `#/r/pieces/${encodeURIComponent(r)}` }, `${r} - ${l}`);

  zone.replaceChildren(
    h(
      'div',
      { class: 'card', style: 'padding:18px 22px' },
      h('div', { class: 'section-title', style: 'margin-top:0' }, 'Composition de la pièce'),
      n.composants.length
        ? h(
            'table',
            { class: 'grid static' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Composant'), h('th', { class: 'num' }, 'Quantité'), h('th', { class: 'num' }, 'Stock'), h('th', {}))),
            h(
              'tbody',
              {},
              n.composants.map((c) =>
                h(
                  'tr',
                  {},
                  h('td', {}, lien(c.reference, c.libelle)),
                  h('td', { class: 'num' }, c.quantite),
                  h('td', { class: 'num' }, fmt.int(c.quantite_stock)),
                  h('td', { class: 'num' }, def.canWrite ? h('button', { class: 'btn btn-link', title: 'Retirer', onclick: () => retirer(c.reference) }, icon('trash')) : null)
                )
              )
            )
          )
        : h('p', { class: 'text-muted' }, "Cette pièce n'est composée d'aucune autre pièce (pièce élémentaire)."),
      def.canWrite
        ? h(
            'form',
            { class: 'inline-form', onsubmit: ajouter },
            h('div', { class: 'field', style: 'flex:1' }, h('label', {}, 'Ajouter un composant'), selComp),
            h('div', { class: 'field', style: 'max-width:120px' }, h('label', {}, 'Quantité'), qte),
            h('button', { class: 'btn btn-primary', type: 'submit' }, icon('plus'), 'Ajouter')
          )
        : null,
      n.explosion.length > n.composants.length
        ? [
            h('div', { class: 'section-title' }, 'Besoins totaux en pièces (nomenclature éclatée)'),
            h(
              'table',
              { class: 'grid static' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Pièce'), h('th', { class: 'num' }, 'Niveau'), h('th', { class: 'num' }, 'Quantité totale'))),
              h('tbody', {}, n.explosion.map((x) => h('tr', {}, h('td', {}, lien(x.reference, x.libelle)), h('td', { class: 'num' }, x.niveau), h('td', { class: 'num' }, x.quantite_totale))))
            ),
          ]
        : null,
      h('div', { class: 'section-title' }, 'Entre dans la composition de'),
      n.utiliseeDans.length
        ? h('ul', { class: 'mini-list' }, n.utiliseeDans.map((u) => h('li', {}, lien(u.reference, u.libelle), h('span', { class: 'meta' }, `${u.quantite} exemplaire(s)`))))
        : h('p', { class: 'text-muted' }, "Cette pièce n'entre dans la composition d'aucune autre pièce.")
    )
  );
}

async function fournisseurs(zone, def, ref) {
  const data = await api.get(`/api/pieces/${encodeURIComponent(ref)}/fournisseurs`);
  const tous = await api.options('fournisseurs');
  const dispo = tous.filter((f) => !data.fournisseurs.some((x) => x.code_fournisseur === f.value));
  const sel = h('select', {}, h('option', { value: '' }, '— Fournisseur —'), dispo.map((o) => h('option', { value: o.value }, o.label)));

  async function lier(e) {
    e.preventDefault();
    try {
      await api.post(`/api/pieces/${encodeURIComponent(ref)}/fournisseurs`, { code_fournisseur: sel.value });
      toast('Fournisseur associé à la pièce');
      fournisseurs(zone, def, ref);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  }
  async function delier(code) {
    try {
      await api.del(`/api/pieces/${encodeURIComponent(ref)}/fournisseurs/${encodeURIComponent(code)}`);
      fournisseurs(zone, def, ref);
    } catch (ex) {
      toast(ex.message, 'err');
    }
  }

  // petite courbe d'évolution du prix d'achat
  const hist = [...data.historique].reverse();
  let courbe = null;
  if (hist.length > 1) {
    const W = 520, H = 120, m = 24;
    const min = Math.min(...hist.map((a) => a.prix_achat));
    const max = Math.max(...hist.map((a) => a.prix_achat));
    const pts = hist.map((a, i) => {
      const x = m + (i * (W - 2 * m)) / (hist.length - 1);
      const y = H - m - ((a.prix_achat - min) / (max - min || 1)) * (H - 2 * m);
      return [x, y, a];
    });
    courbe = h('div', {
      html: `<svg viewBox="0 0 ${W} ${H}" class="chart" style="max-width:560px">
        <polyline fill="none" stroke="#1d4e89" stroke-width="2" points="${pts.map((p) => p[0] + ',' + p[1]).join(' ')}"/>
        ${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#f08a24"><title>${fmt.date(p[2].date_achat)} : ${fmt.money(p[2].prix_achat)}</title></circle>`).join('')}
        <text x="${m}" y="12" font-size="11" fill="#6b7280">max ${fmt.money(max)}</text>
        <text x="${m}" y="${H - 4}" font-size="11" fill="#6b7280">min ${fmt.money(min)}</text></svg>`,
    });
  }

  zone.replaceChildren(
    h(
      'div',
      { class: 'card', style: 'padding:18px 22px' },
      h('div', { class: 'section-title', style: 'margin-top:0' }, 'Fournisseurs de la pièce'),
      h(
        'table',
        { class: 'grid static' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Fournisseur'), h('th', {}, 'Téléphone'), h('th', { class: 'num' }, 'Achats'), h('th', { class: 'num' }, 'Prix mini'), h('th', { class: 'num' }, 'Dernier prix'), h('th', {}))),
        h(
          'tbody',
          {},
          data.fournisseurs.map((f) =>
            h(
              'tr',
              {},
              h('td', {}, h('a', { href: `#/r/fournisseurs/${f.code_fournisseur}` }, f.raison_sociale)),
              h('td', {}, f.telephone || ''),
              h('td', { class: 'num' }, f.nb_achats),
              h('td', { class: 'num' }, fmt.money(f.prix_min)),
              h('td', { class: 'num' }, fmt.money(f.dernier_prix)),
              h('td', { class: 'num' }, def.canWrite ? h('button', { class: 'btn btn-link', title: 'Dissocier', onclick: () => delier(f.code_fournisseur) }, icon('x')) : null)
            )
          )
        )
      ),
      def.canWrite
        ? h(
            'form',
            { class: 'inline-form', onsubmit: lier },
            h('div', { class: 'field', style: 'flex:1;max-width:380px' }, h('label', {}, 'Associer un fournisseur'), sel),
            h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Associer')
          )
        : null,
      h('div', { class: 'section-title' }, "Historique des prix et dates d'achat"),
      courbe,
      data.historique.length
        ? h(
            'table',
            { class: 'grid static' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Fournisseur'), h('th', { class: 'num' }, 'Quantité'), h('th', { class: 'num' }, 'Prix unitaire HT'))),
            h('tbody', {}, data.historique.map((a) => h('tr', {}, h('td', {}, fmt.date(a.date_achat)), h('td', {}, a.raison_sociale), h('td', { class: 'num' }, a.quantite), h('td', { class: 'num' }, fmt.money(a.prix_achat)))))
          )
        : h('p', { class: 'text-muted' }, 'Aucun achat enregistré.'),
      h('div', { style: 'margin-top:14px' }, h('a', { class: 'btn', href: `#/r/achats/new` }, icon('cart'), 'Enregistrer un achat'))
    )
  );
}
