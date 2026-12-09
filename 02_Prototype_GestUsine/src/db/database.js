'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Ouvre (ou crée) la base SQLite et applique le schéma.
 * On utilise le module natif node:sqlite (Node >= 22.5) pour éviter
 * toute dépendance externe à compiler sous Windows.
 */
function openDatabase(file) {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);
  return db;
}

/**
 * Exécute fn dans une transaction. En cas d'erreur on annule tout,
 * ce qui garantit par exemple qu'un stock n'est pas décrémenté
 * si l'enregistrement de l'intervention échoue.
 */
function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// node:sqlite refuse undefined et les booléens : on normalise les valeurs
function clean(value) {
  if (value === undefined || value === '') return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

module.exports = { openDatabase, transaction, clean };
