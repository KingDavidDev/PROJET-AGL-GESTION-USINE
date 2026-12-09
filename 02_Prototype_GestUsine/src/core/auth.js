'use strict';

const crypto = require('node:crypto');
const config = require('../config');
const { HttpError } = require('./http');

const ROLES = {
  ADMIN: 'Administrateur',
  RESP_PROD: 'Responsable de production',
  RESP_MAINT: 'Responsable maintenance',
  OPERATEUR: 'Opérateur',
  MAGASINIER: 'Magasinier',
};

// --- Mots de passe : scrypt + sel aléatoire (jamais stockés en clair) ---

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(plain, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate);
}

// --- Sessions en mémoire (suffisant pour le prototype) ---

const sessions = new Map();

function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    userId: user.id,
    expires: Date.now() + config.sessionDureeMinutes * 60 * 1000,
  });
  return token;
}

function destroySession(token) {
  sessions.delete(token);
}

function getSessionUser(db, token) {
  if (!token) return null;
  const s = sessions.get(token);
  if (!s) return null;
  if (s.expires < Date.now()) {
    sessions.delete(token);
    return null;
  }
  const user = db
    .prepare('SELECT id, login, nom_complet, role, matricule, actif FROM utilisateur WHERE id = ?')
    .get(s.userId);
  if (!user || !user.actif) return null;
  return user;
}

// --- Limitation des tentatives de connexion (anti force brute basique) ---

const attempts = new Map();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

function checkLoginThrottle(login) {
  const key = String(login).toLowerCase();
  const a = attempts.get(key);
  if (a && a.count >= MAX_ATTEMPTS && Date.now() - a.first < WINDOW_MS) {
    throw new HttpError(429, 'Trop de tentatives. Réessayez dans quelques minutes.');
  }
}

function registerFailedLogin(login) {
  const key = String(login).toLowerCase();
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW_MS) attempts.set(key, { count: 1, first: Date.now() });
  else a.count++;
}

function resetLoginThrottle(login) {
  attempts.delete(String(login).toLowerCase());
}

// --- Contrôle d'accès par rôle ---

function requireAuth(ctx) {
  if (!ctx.user) throw new HttpError(401, 'Authentification requise');
}

function requireRole(...roles) {
  return (ctx) => {
    requireAuth(ctx);
    if (ctx.user.role !== 'ADMIN' && !roles.includes(ctx.user.role)) {
      throw new HttpError(403, "Vous n'avez pas les droits pour cette action");
    }
  };
}

function hasRole(user, roles) {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  return roles === '*' || roles.includes(user.role);
}

module.exports = {
  ROLES,
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  getSessionUser,
  checkLoginThrottle,
  registerFailedLogin,
  resetLoginThrottle,
  requireAuth,
  requireRole,
  hasRole,
};
