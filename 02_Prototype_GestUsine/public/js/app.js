// GestUsine - application monopage (SPA) : coque, menu et routage
import { api } from './api.js';
import { h, icon, toast } from './ui.js';
import { loginView } from './views/login.js';
import { dashboardView } from './views/dashboard.js';
import { listView } from './views/list.js';
import { formView } from './views/form.js';
import { pieceView } from './views/piece.js';

export const store = { user: null, meta: null, res: {} };

const GROUPES = ['Production', 'Maintenance', 'Stock & achats', 'Organisation', 'Administration'];

async function chargerSession(user) {
  store.user = user;
  store.meta = await api.meta();
  store.res = Object.fromEntries(store.meta.resources.map((r) => [r.name, r]));
}

export async function onLogin(user) {
  await chargerSession(user);
  if (!location.hash || location.hash === '#/login') location.hash = '#/dashboard';
  else route();
}

async function deconnexion() {
  try {
    await api.logout();
  } finally {
    store.user = null;
    api.clearCache();
    location.hash = '#/login';
    route();
  }
}

function changerMotDePasse() {
  const champ = (label, input) => h('div', { class: 'field', style: 'margin-bottom:12px' }, h('label', {}, label), input);
  const ancien = h('input', { type: 'password', autocomplete: 'current-password' });
  const nouveau = h('input', { type: 'password', autocomplete: 'new-password' });
  const confirmation = h('input', { type: 'password', autocomplete: 'new-password' });
  const err = h('div');
  const fermer = () => fond.remove();
  async function valider(e) {
    e.preventDefault();
    err.replaceChildren();
    if (nouveau.value !== confirmation.value) {
      err.replaceChildren(h('div', { class: 'alert alert-danger' }, 'La confirmation ne correspond pas au nouveau mot de passe.'));
      return;
    }
    try {
      await api.post('/api/auth/mot-de-passe', { ancien: ancien.value, nouveau: nouveau.value });
      toast('Mot de passe modifié');
      fermer();
    } catch (ex) {
      err.replaceChildren(h('div', { class: 'alert alert-danger' }, ex.message));
    }
  }
  const fond = h(
    'div',
    { class: 'modal-back' },
    h(
      'form',
      { class: 'modal', onsubmit: valider },
      h('h3', {}, 'Modifier mon mot de passe'),
      err,
      champ('Mot de passe actuel', ancien),
      champ('Nouveau mot de passe (8 caractères minimum)', nouveau),
      champ('Confirmation', confirmation),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: fermer }, 'Annuler'), h('button', { type: 'submit', class: 'btn btn-primary' }, 'Enregistrer'))
    )
  );
  document.body.append(fond);
  ancien.focus();
}

function initiales(nom) {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function menu(actif) {
  const groupes = GROUPES.map((g) => {
    const items = store.meta.resources.filter((r) => r.group === g);
    if (!items.length) return null;
    return h(
      'div',
      { class: 'nav-group' },
      h('span', {}, g),
      items.map((r) =>
        h('a', { href: `#/r/${r.name}`, class: actif === r.name ? 'active' : '' }, icon(r.icon), r.label)
      )
    );
  });
  return h(
    'aside',
    { class: 'sidebar' },
    h(
      'div',
      { class: 'brand' },
      h('img', { src: 'img/logo.svg', alt: '' }),
      h('div', {}, h('b', {}, 'GestUsine'), h('small', {}, 'Production & maintenance'))
    ),
    h(
      'nav',
      { class: 'nav' },
      h('a', { href: '#/dashboard', class: actif === 'dashboard' ? 'active' : '' }, icon('dashboard'), 'Tableau de bord'),
      groupes
    ),
    h('div', { class: 'sidebar-foot' }, 'GestUsine v1.0 · Prototype TWIN 2')
  );
}

function coque(actif, crumbs) {
  const content = h('main', { class: 'content' });
  const crumbBox = h('div', { class: 'breadcrumb' });
  const setCrumbs = (list) => {
    crumbBox.replaceChildren(
      ...list.flatMap((c, i) => {
        const node = c.href ? h('a', { href: c.href }, c.label) : h('b', {}, c.label);
        return i ? [h('span', {}, '/'), node] : [node];
      })
    );
  };
  setCrumbs(crumbs);
  const u = store.user;
  const shell = h(
    'div',
    { class: 'shell' },
    menu(actif),
    h(
      'div',
      { class: 'main' },
      h(
        'header',
        { class: 'topbar' },
        crumbBox,
        h(
          'div',
          { class: 'user-box' },
          h('div', { class: 'who' }, h('b', {}, u.nom_complet), h('small', {}, u.role_libelle)),
          h('div', { class: 'avatar', title: u.login }, initiales(u.nom_complet)),
          h('button', { class: 'btn btn-sm', onclick: changerMotDePasse, title: 'Modifier mon mot de passe' }, icon('shield'), 'Mot de passe'),
          h('button', { class: 'btn btn-sm', onclick: deconnexion, title: 'Se déconnecter' }, icon('logout'), 'Déconnexion')
        )
      ),
      content
    )
  );
  return { shell, content, setCrumbs };
}

function pageIntrouvable(content, message = "Cette page n'existe pas ou vous n'y avez pas accès.") {
  content.replaceChildren(
    h('div', { class: 'card empty' }, h('p', {}, message), h('a', { class: 'btn', href: '#/dashboard' }, 'Retour au tableau de bord'))
  );
}

export async function route() {
  const app = document.getElementById('app');
  if (!store.user) {
    app.replaceChildren(loginView());
    return;
  }
  const [section, resName, id] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);

  if (!section || section === 'dashboard' || section === 'login') {
    const { shell, content } = coque('dashboard', [{ label: 'Tableau de bord' }]);
    app.replaceChildren(shell);
    return dashboardView(content);
  }

  const def = store.res[resName];
  const { shell, content, setCrumbs } = coque(resName, [{ label: def ? def.group : 'Erreur' }]);
  app.replaceChildren(shell);
  if (section !== 'r' || !def) return pageIntrouvable(content);

  const base = [{ label: def.group }, { label: def.label, href: `#/r/${def.name}` }];
  if (!id) {
    setCrumbs([{ label: def.group }, { label: def.label }]);
    return listView(content, def);
  }
  setCrumbs([...base, { label: id === 'new' ? 'Nouveau' : id }]);
  if (def.detailView === 'piece' && id !== 'new') return pieceView(content, def, id);
  return formView(content, def, id === 'new' ? null : id);
}

async function boot() {
  window.addEventListener('hashchange', route);
  window.addEventListener('session-expiree', () => {
    if (store.user) {
      store.user = null;
      route();
    }
  });
  try {
    const { user } = await api.me();
    await chargerSession(user);
  } catch {
    store.user = null;
  }
  route();
}

boot();
