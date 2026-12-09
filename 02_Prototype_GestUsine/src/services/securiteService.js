'use strict';

const auth = require('../core/auth');
const { HttpError } = require('../core/http');

function authentifier(db, login, motDePasse) {
  if (!login || !motDePasse) throw new HttpError(400, 'Identifiant et mot de passe obligatoires');
  auth.checkLoginThrottle(login);
  const user = db.prepare('SELECT * FROM utilisateur WHERE login = ?').get(String(login).trim());
  if (!user || !auth.verifyPassword(String(motDePasse), user.mot_de_passe)) {
    auth.registerFailedLogin(login);
    // message volontairement vague : on ne dit pas si c'est le login ou le mot de passe
    throw new HttpError(401, 'Identifiant ou mot de passe incorrect');
  }
  if (!user.actif) throw new HttpError(403, 'Ce compte est désactivé. Contactez l\'administrateur.');
  auth.resetLoginThrottle(login);
  db.prepare("UPDATE utilisateur SET derniere_connexion = strftime('%Y-%m-%dT%H:%M', 'now', 'localtime') WHERE id = ?").run(user.id);
  const { mot_de_passe, ...publicUser } = user;
  return publicUser;
}

function changerMotDePasse(db, userId, ancien, nouveau) {
  const user = db.prepare('SELECT mot_de_passe FROM utilisateur WHERE id = ?').get(userId);
  if (!user || !auth.verifyPassword(String(ancien || ''), user.mot_de_passe)) {
    throw new HttpError(422, 'Mot de passe actuel incorrect', { ancien: 'Incorrect' });
  }
  if (!nouveau || String(nouveau).length < 8) {
    throw new HttpError(422, 'Le nouveau mot de passe doit contenir au moins 8 caractères', { nouveau: '8 caractères minimum' });
  }
  db.prepare('UPDATE utilisateur SET mot_de_passe = ? WHERE id = ?').run(auth.hashPassword(String(nouveau)), userId);
  return { ok: true };
}

const utilisateurHooks = {
  validate({ db, data, isCreate, before, errors, ctx }) {
    if (data.mot_de_passe) data.mot_de_passe = auth.hashPassword(data.mot_de_passe);
    if (!isCreate && ctx.user && before.id === ctx.user.id) {
      if (data.actif === 0) errors.actif = 'Vous ne pouvez pas désactiver votre propre compte';
      if (data.role && data.role !== 'ADMIN') errors.role = 'Vous ne pouvez pas retirer vos propres droits';
    }
    if (data.login) {
      const dup = db.prepare('SELECT id FROM utilisateur WHERE login = ?').get(data.login);
      if (dup && (isCreate || dup.id !== before.id)) errors.login = 'Cet identifiant est déjà utilisé';
    }
  },
  beforeDelete({ db, before, ctx }) {
    if (ctx.user && before.id === ctx.user.id) throw new HttpError(422, 'Vous ne pouvez pas supprimer votre propre compte');
    if (before.role === 'ADMIN') {
      const n = db.prepare("SELECT COUNT(*) AS n FROM utilisateur WHERE role = 'ADMIN' AND actif = 1").get().n;
      if (n <= 1) throw new HttpError(422, 'Il doit rester au moins un administrateur actif');
    }
  },
};

module.exports = { authentifier, changerMotDePasse, utilisateurHooks };
