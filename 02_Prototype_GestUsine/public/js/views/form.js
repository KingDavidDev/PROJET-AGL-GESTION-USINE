// Vue "fiche" générique : création / modification d'un enregistrement
import { api } from '../api.js';
import { h, icon, toast, confirmDialog, todayIso, nowIso, fmt } from '../ui.js';

const FEMININ = ['interventions', 'machines', 'pieces', 'lignes', 'equipes'];

function titre(def, r) {
  if (r.libelle) return r.libelle;
  if (r.designation) return (r.code ? r.code + ' - ' : '') + r.designation;
  if (r.raison_sociale) return r.raison_sociale;
  if (r.nom_complet) return r.nom_complet;
  if (r.nom && r.prenom) return `${r.prenom} ${r.nom}`;
  const prefixes = { interventions: 'INT-', incidents: 'INC-', achats: 'ACH-' };
  return `${def.singular} ${prefixes[def.name] || ''}${r[def.pk]}`;
}

function valeurParDefaut(f) {
  if (f.default === 'today') return todayIso();
  if (f.default === 'now') return nowIso();
  return f.default ?? '';
}

export async function formView(container, def, id, { embedded = false } = {}) {
  const nouveau = !id;
  const lectureSeule = !def.canWrite;
  let record = {};

  try {
    if (!nouveau) record = await api.one(def.name, id);
  } catch (e) {
    container.replaceChildren(h('div', { class: 'card empty' }, e.message));
    return;
  }

  // ---- chargement des listes de choix nécessaires au formulaire
  const refs = new Set(def.fields.filter((f) => f.type === 'ref').map((f) => f.ref));
  for (const rel of def.relations) {
    if (rel.type === 'multi') refs.add(rel.ref);
    else rel.columns.filter((c) => c.type === 'ref').forEach((c) => refs.add(c.ref));
  }
  const options = {};
  await Promise.all([...refs].map(async (r) => (options[r] = await api.options(r).catch(() => []))));

  // informations complémentaires (stock disponible, opérateurs nécessaires)
  let stocks = null;
  if (def.relations.some((r) => r.type === 'lines' && r.columns.some((c) => c.ref === 'pieces'))) {
    const pieces = await api.list('pieces').catch(() => []);
    stocks = new Map(pieces.map((p) => [p.reference, p.quantite_stock]));
  }
  let besoinsLignes = null;
  if (def.name === 'lots') {
    const lignes = await api.list('lignes').catch(() => []);
    besoinsLignes = new Map(lignes.map((l) => [String(l.num_ligne), l.nb_operateurs_necessaires]));
  }

  const inputs = {};
  const erreurs = {};
  const widgets = {};
  const champs = {};

  // ---- construction d'un contrôle de saisie selon le type du champ
  function controle(f) {
    const v = nouveau ? valeurParDefaut(f) : record[f.name];
    const disabled = lectureSeule || f.auto || (!nouveau && f.readonlyOnEdit);
    let el;
    switch (f.type) {
      case 'textarea':
        el = h('textarea', { disabled, maxlength: f.max });
        el.value = v ?? '';
        break;
      case 'select':
      case 'ref': {
        const opts = f.type === 'ref' ? options[f.ref] || [] : f.options;
        el = h(
          'select',
          { disabled },
          h('option', { value: '' }, '— Choisir —'),
          opts.map((o) => h('option', { value: o.value }, o.label))
        );
        el.value = v ?? '';
        break;
      }
      case 'bool':
        el = h('input', { type: 'checkbox', disabled });
        el.checked = !!Number(v);
        break;
      case 'date':
        el = h('input', { type: 'date', disabled, value: v ?? '' });
        break;
      case 'datetime':
        el = h('input', { type: 'datetime-local', disabled, value: v ? String(v).slice(0, 16) : '' });
        break;
      case 'int':
        el = h('input', { type: 'number', step: 1, min: f.min, disabled, value: v ?? '' });
        break;
      case 'money':
        el = h('input', { type: 'number', step: 'any', min: f.min, disabled, value: v ?? '' });
        break;
      case 'password':
        el = h('input', { type: 'password', disabled, autocomplete: 'new-password', placeholder: nouveau ? '' : '••••••••' });
        break;
      default:
        el = h('input', { type: 'text', disabled, maxlength: f.max, value: v ?? '', placeholder: f.placeholder });
    }
    inputs[f.name] = el;
    return el;
  }

  function blocChamp(f) {
    if (f.auto && nouveau) return null;
    const err = h('div', { class: 'err' });
    erreurs[f.name] = err;
    const ctrl = controle(f);
    const requis = f.required || (nouveau && f.requiredOnCreate);
    const label = h('label', {}, f.label, requis && !lectureSeule ? h('span', { class: 'req' }, '*') : null);
    const help = f.help && (!nouveau || f.type !== 'password') ? h('div', { class: 'help' }, f.help) : null;
    const wrap =
      f.type === 'bool'
        ? h('div', { class: 'field' }, h('label', {}, ' '), h('label', { class: 'checkbox' }, ctrl, f.label), err)
        : h('div', { class: `field ${f.type === 'textarea' ? 'full' : ''}` }, label, ctrl, help, err);
    champs[f.name] = wrap;
    return wrap;
  }

  // ---- sélection multiple (ouvriers d'un lot, intervenants...)
  function multiWidget(rel) {
    const sel = new Map((record[rel.name] || []).map((s) => [s.value, s.label]));
    const chips = h('div', { class: 'chips' });
    const liste = h('div', { class: 'opts' });
    const filtre = h('input', { class: 'filter', placeholder: 'Filtrer par nom ou matricule…', oninput: () => rendreOptions() });
    const info = h('div', { class: 'help' });

    function rendreChips() {
      chips.replaceChildren(
        ...(sel.size
          ? [...sel].map(([v, l]) =>
              h(
                'span',
                { class: 'chip' },
                l,
                lectureSeule
                  ? null
                  : h('button', { type: 'button', title: 'Retirer', onclick: () => { sel.delete(v); rendreChips(); rendreOptions(); } }, '×')
              )
            )
          : [h('span', { class: 'text-muted' }, 'Aucune sélection')])
      );
      majInfo();
    }
    function rendreOptions() {
      const q = filtre.value.toLowerCase();
      liste.replaceChildren(
        ...(options[rel.ref] || [])
          .filter((o) => o.label.toLowerCase().includes(q))
          .map((o) =>
            h(
              'label',
              {},
              h('input', {
                type: 'checkbox',
                checked: sel.has(o.value),
                onchange: (e) => {
                  if (e.target.checked) sel.set(o.value, o.label);
                  else sel.delete(o.value);
                  rendreChips();
                },
              }),
              o.label
            )
          )
      );
    }
    function majInfo() {
      if (!besoinsLignes) return;
      const besoin = besoinsLignes.get(String(inputs.num_ligne?.value || ''));
      if (!besoin) return info.replaceChildren();
      const ok = sel.size >= besoin;
      info.replaceChildren(
        h('span', { class: ok ? '' : 'text-danger' }, `${sel.size} ouvrier(s) sélectionné(s) — la ligne en nécessite ${besoin}.`)
      );
    }
    rendreChips();
    rendreOptions();
    return {
      el: h('div', {}, h('div', { class: 'multi' }, chips, lectureSeule ? null : filtre, lectureSeule ? null : liste), info),
      valeur: () => [...sel.keys()],
      majInfo,
    };
  }

  // ---- lignes de détail (pièces consommées)
  function linesWidget(rel) {
    const origine = new Map((record[rel.name] || []).map((l) => [l.ref_piece, l.quantite]));
    const tbody = h('tbody');
    const lignes = [];

    function ajouter(line = {}) {
      const ctrls = {};
      const dispo = h('span', { class: 'text-muted' });
      const tds = rel.columns.map((c) => {
        let el;
        if (c.type === 'ref') {
          el = h(
            'select',
            { disabled: lectureSeule, onchange: () => majDispo() },
            h('option', { value: '' }, '— Choisir une pièce —'),
            (options[c.ref] || []).map((o) => h('option', { value: o.value }, o.label))
          );
          el.value = line[c.name] ?? '';
        } else {
          el = h('input', { type: 'number', min: c.min, step: 1, disabled: lectureSeule, value: line[c.name] ?? 1 });
        }
        ctrls[c.name] = el;
        return h('td', { class: c.type === 'int' ? 'qty' : '' }, el);
      });
      function majDispo() {
        if (!stocks) return;
        const ref = ctrls.ref_piece?.value;
        if (!ref) return dispo.replaceChildren();
        const n = (stocks.get(ref) ?? 0) + (origine.get(ref) || 0);
        dispo.textContent = `Disponible : ${fmt.int(n)}`;
        dispo.className = n > 0 ? 'text-muted' : 'text-danger';
      }
      const tr = h(
        'tr',
        {},
        tds,
        h('td', {}, dispo),
        h(
          'td',
          { class: 'del' },
          lectureSeule ? null : h('button', { type: 'button', class: 'btn btn-link', title: 'Supprimer la ligne', onclick: () => tr.remove() }, icon('trash'))
        )
      );
      lignes.push({ tr, ctrls });
      tbody.append(tr);
      majDispo();
    }

    (record[rel.name] || []).forEach(ajouter);

    const table = h(
      'table',
      { class: 'lines' },
      h('thead', {}, h('tr', {}, rel.columns.map((c) => h('th', {}, c.label)), h('th', {}, 'Stock'), h('th', {}))),
      tbody
    );
    return {
      el: h(
        'div',
        {},
        table,
        lectureSeule ? null : h('button', { type: 'button', class: 'btn btn-link', onclick: () => ajouter() }, icon('plus'), 'Ajouter une pièce')
      ),
      valeur: () =>
        lignes
          .filter((l) => l.tr.isConnected)
          .map((l) => Object.fromEntries(Object.entries(l.ctrls).map(([k, el]) => [k, el.value])))
          .filter((l) => l.ref_piece),
    };
  }

  // ---- barre de statut (interventions)
  const champStatut = def.fields.find((f) => f.name === 'statut' && f.options);
  const barre = champStatut ? h('div', { class: 'statusbar' }) : null;
  function majBarre() {
    if (!barre) return;
    const v = inputs.statut?.value;
    barre.replaceChildren(...champStatut.options.map((o) => h('span', { class: o.value === v ? 'on' : '' }, o.label)));
  }

  // ---- assemblage
  const grille = h('div', { class: 'form-grid' }, def.fields.map(blocChamp));
  const sections = def.relations.map((rel) => {
    const w = rel.type === 'multi' ? multiWidget(rel) : linesWidget(rel);
    widgets[rel.name] = w;
    const err = h('div', { class: 'err' });
    erreurs[rel.name] = err;
    return h('div', {}, h('div', { class: 'section-title' }, rel.label, rel.required ? h('span', { class: 'req' }, ' *') : null), w.el, err);
  });

  if (inputs.statut) inputs.statut.addEventListener('change', majBarre);
  if (inputs.num_ligne && widgets.operateurs?.majInfo) {
    inputs.num_ligne.addEventListener('change', widgets.operateurs.majInfo);
    widgets.operateurs.majInfo();
  }
  majBarre();

  function collecter() {
    const data = {};
    for (const f of def.fields) {
      if (f.auto || (!nouveau && f.readonlyOnEdit)) continue;
      const el = inputs[f.name];
      if (!el) continue;
      if (f.type === 'password' && !el.value) continue;
      data[f.name] = f.type === 'bool' ? el.checked : el.value;
    }
    for (const rel of def.relations) data[rel.name] = widgets[rel.name].valeur();
    return data;
  }

  function afficherErreurs(details = {}) {
    for (const [k, el] of Object.entries(erreurs)) {
      el.textContent = '';
      champs[k]?.classList.remove('has-error');
    }
    for (const [k, msg] of Object.entries(details)) {
      const base = k.split('.')[0];
      const el = erreurs[k] || erreurs[base];
      if (el) el.textContent = msg;
      champs[k]?.classList.add('has-error');
    }
  }

  const btnSave = h('button', { class: 'btn btn-primary', type: 'submit' }, icon('save'), 'Enregistrer');

  async function enregistrer(e) {
    e.preventDefault();
    btnSave.disabled = true;
    try {
      const data = collecter();
      const res = nouveau ? await api.create(def.name, data) : await api.update(def.name, id, data);
      afficherErreurs();
      toast(nouveau ? `${def.singular} créé(e) avec succès` : 'Modifications enregistrées');
      if (nouveau) location.hash = `#/r/${def.name}/${encodeURIComponent(res[def.pk])}`;
      else formView(container, def, id, { embedded });
    } catch (ex) {
      afficherErreurs(ex.details);
      toast(ex.message, 'err');
    } finally {
      btnSave.disabled = false;
    }
  }

  async function supprimer() {
    const ok = await confirmDialog(
      'Confirmer la suppression',
      `Voulez-vous vraiment supprimer « ${titre(def, record)} » ? Cette action est définitive.`,
      'Supprimer'
    );
    if (!ok) return;
    try {
      await api.remove(def.name, id);
      toast('Suppression effectuée');
      location.hash = `#/r/${def.name}`;
    } catch (ex) {
      toast(ex.message, 'err');
    }
  }

  const titreTxt = nouveau ? `${FEMININ.includes(def.name) ? 'Nouvelle' : 'Nouveau'} ${def.singular.toLowerCase()}` : titre(def, record);

  const form = h(
    'form',
    { onsubmit: enregistrer, novalidate: true },
    h(
      'div',
      { class: 'card' },
      embedded
        ? null
        : h(
            'div',
            { class: 'sheet-title' },
            h('div', {}, h('div', { class: 'sub' }, def.singular), h('h2', {}, titreTxt)),
            barre
          ),
      lectureSeule ? h('div', { class: 'alert alert-info' }, 'Lecture seule : votre profil ne permet pas de modifier cet élément.') : null,
      grille,
      sections,
      h(
        'div',
        { class: 'form-actions' },
        lectureSeule ? null : btnSave,
        h('a', { class: 'btn', href: `#/r/${def.name}` }, icon('back'), 'Retour à la liste'),
        h('span', { class: 'spacer' }),
        !nouveau && !lectureSeule ? h('button', { type: 'button', class: 'btn btn-danger', onclick: supprimer }, icon('trash'), 'Supprimer') : null
      )
    )
  );

  container.replaceChildren(embedded ? form : h('div', { class: 'sheet' }, form));
}
