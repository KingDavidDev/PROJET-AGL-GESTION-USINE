import { api } from '../api.js';
import { h } from '../ui.js';
import { onLogin } from '../app.js';

const PROFILS = [
  ['admin', 'Administrateur'],
  ['resp.prod', 'Resp. production'],
  ['resp.maint', 'Resp. maintenance'],
  ['operateur', 'Opérateur'],
  ['magasinier', 'Magasinier'],
];

export function loginView() {
  const err = h('div');
  const login = h('input', { id: 'login', name: 'login', autocomplete: 'username', required: true, autofocus: true });
  const mdp = h('input', { id: 'mdp', name: 'mdp', type: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Se connecter');

  async function submit(e) {
    e.preventDefault();
    err.replaceChildren();
    btn.disabled = true;
    btn.textContent = 'Connexion…';
    try {
      const { user } = await api.login(login.value, mdp.value);
      await onLogin(user);
    } catch (ex) {
      err.replaceChildren(h('div', { class: 'alert alert-danger' }, ex.message));
      mdp.value = '';
      mdp.focus();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Se connecter';
    }
  }

  return h(
    'div',
    { class: 'login' },
    h(
      'section',
      { class: 'login-art' },
      h(
        'div',
        { class: 'brand' },
        h('img', { src: 'img/logo.svg', alt: '' }),
        h('div', {}, h('b', {}, 'GestUsine'), h('small', {}, 'Production & maintenance'))
      ),
      h(
        'div',
        {},
        h('h1', {}, "Pilotez votre usine, de l'atelier au magasin."),
        h(
          'p',
          {},
          'Suivi des lots de production, déclaration des incidents, interventions de maintenance, ' +
            'stock de pièces de rechange et achats fournisseurs, réunis dans une seule application.'
        ),
        h(
          'ul',
          {},
          h('li', {}, 'Traçabilité des lots et des ouvriers'),
          h('li', {}, "Temps d'arrêt et incidents par type"),
          h('li', {}, 'Maintenance et consommation de pièces'),
          h('li', {}, 'Nomenclature et historique des prix d\'achat')
        )
      ),
      h('footer', {}, 'Projet Atelier Génie Logiciel · TWIN 2 · ESATIC 2026-2027')
    ),
    h(
      'section',
      { class: 'login-form' },
      h(
        'form',
        { onsubmit: submit, novalidate: true },
        h('h2', {}, 'Connexion'),
        h('p', { class: 'sub' }, 'Identifiez-vous pour accéder à votre espace.'),
        err,
        h('div', { class: 'field' }, h('label', { for: 'login' }, 'Identifiant'), login),
        h('div', { class: 'field' }, h('label', { for: 'mdp' }, 'Mot de passe'), mdp),
        btn,
        h(
          'div',
          { class: 'demo-accounts' },
          h('div', {}, 'Profils de démonstration (mot de passe dans le README) :'),
          PROFILS.map(([l, lib]) =>
            h('button', { type: 'button', class: 'btn btn-sm', onclick: () => { login.value = l; mdp.focus(); } }, lib)
          )
        )
      )
    )
  );
}
