'use strict';

const { HttpError } = require('./http');
const { transaction, clean } = require('../db/database');

/**
 * Moteur CRUD générique : à partir de la définition d'une ressource
 * (voir resources.js), il sait lister, lire, créer, modifier et supprimer
 * des enregistrements, y compris leurs relations n-n ("multi") et leurs
 * lignes de détail ("lines").
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

function today() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function toParam(v) {
  // "3" -> 3 pour que les comparaisons SQLite sur des entiers fonctionnent
  if (typeof v === 'string' && /^-?\d+$/.test(v) && v.length < 15) return Number(v);
  return v;
}

// ------------------------------------------------------------------ lecture

function list(db, def, query = {}) {
  const where = [];
  const params = [];

  if (query.q && def.search && def.search.length) {
    where.push('(' + def.search.map((c) => `${c} LIKE ?`).join(' OR ') + ')');
    def.search.forEach(() => params.push(`%${query.q}%`));
  }
  for (const f of def.filters || []) {
    const v = query[f.name];
    if (v !== undefined && v !== '') {
      where.push(f.sql);
      params.push(toParam(v));
    }
  }
  let sql = def.select;
  if (where.length) sql = wrapWhere(def.select, where);
  sql += ` ORDER BY ${def.orderBy || 't.' + def.pk}`;
  const limit = Math.min(Number(query.limit) || 500, 2000);
  sql += ` LIMIT ${limit}`;
  return db.prepare(sql).all(...params);
}

// Ajoute les conditions WHERE à la requête de base (qui n'a pas de WHERE)
function wrapWhere(select, where) {
  return `${select} WHERE ${where.join(' AND ')}`;
}

function getRaw(db, def, id) {
  const row = db
    .prepare(`${def.select} WHERE t.${def.pk} = ?`)
    .get(toParam(id));
  return row || null;
}

function loadRelations(db, def, row) {
  for (const rel of def.relations || []) {
    if (rel.type === 'multi') {
      const ids = db
        .prepare(`SELECT ${rel.otherFk} AS v FROM ${rel.table} WHERE ${rel.fk} = ? ORDER BY ${rel.otherFk}`)
        .all(row[def.pk])
        .map((r) => r.v);
      const labelStmt = db.prepare(rel.labelSql);
      row[rel.name] = ids.map((v) => {
        const l = labelStmt.get(v);
        return { value: v, label: l ? Object.values(l)[0] : String(v) };
      });
    } else if (rel.type === 'lines') {
      const cols = rel.columns.map((c) => c.name).join(', ');
      const lines = db.prepare(`SELECT ${cols} FROM ${rel.table} WHERE ${rel.fk} = ?`).all(row[def.pk]);
      for (const line of lines) {
        for (const c of rel.columns) {
          if (c.type === 'ref' && c.labelSql) {
            const l = db.prepare(c.labelSql).get(line[c.name]);
            line[c.name + '__label'] = l ? Object.values(l)[0] : line[c.name];
          }
        }
      }
      row[rel.name] = lines;
    }
  }
  return row;
}

function get(db, def, id) {
  const row = getRaw(db, def, id);
  if (!row) return null;
  return loadRelations(db, def, { ...row });
}

function options(db, def) {
  const from = def.optionFrom || `${def.table} t`;
  return db
    .prepare(`SELECT t.${def.pk} AS value, ${def.optionLabel} AS label FROM ${from} ORDER BY label`)
    .all();
}

// --------------------------------------------------------------- validation

function validate(db, def, input, isCreate) {
  const errors = {};
  const data = {};

  for (const f of def.fields) {
    if (f.auto) continue;
    if (!isCreate && f.readonlyOnEdit) continue;
    // en modification, seuls les champs transmis sont mis à jour
    if (!isCreate && !(f.name in input)) continue;
    let v = input[f.name];
    if (typeof v === 'string') v = v.trim();
    const empty = v === undefined || v === null || v === '';

    if (f.type === 'password') {
      if (empty) {
        if (isCreate && f.requiredOnCreate) errors[f.name] = 'Champ obligatoire';
        continue;
      }
      if (f.min && String(v).length < f.min) errors[f.name] = `${f.min} caractères minimum`;
      data[f.name] = String(v);
      continue;
    }

    if (empty) {
      if (isCreate && f.default !== undefined) {
        v = f.default === 'today' ? today() : f.default === 'now' ? today() + 'T08:00' : f.default;
      } else if (f.required) {
        errors[f.name] = 'Champ obligatoire';
        continue;
      } else {
        data[f.name] = f.type === 'bool' ? 0 : null;
        continue;
      }
    }

    switch (f.type) {
      case 'int': {
        const n = Number(v);
        if (!Number.isInteger(n)) { errors[f.name] = 'Nombre entier attendu'; continue; }
        if (f.min !== undefined && n < f.min) { errors[f.name] = `Valeur minimale : ${f.min}`; continue; }
        v = n;
        break;
      }
      case 'money': {
        const n = Number(String(v).replace(',', '.'));
        if (!Number.isFinite(n)) { errors[f.name] = 'Montant invalide'; continue; }
        if (f.min !== undefined && n < f.min) { errors[f.name] = 'Le montant ne peut pas être négatif'; continue; }
        v = Math.round(n * 100) / 100;
        break;
      }
      case 'date':
        if (!DATE_RE.test(v)) { errors[f.name] = 'Date invalide (AAAA-MM-JJ)'; continue; }
        if (f.notFuture && v > today()) { errors[f.name] = 'La date ne peut pas être dans le futur'; continue; }
        break;
      case 'datetime':
        if (!DATETIME_RE.test(v)) { errors[f.name] = 'Date/heure invalide'; continue; }
        v = String(v).slice(0, 16);
        break;
      case 'select':
        if (!f.options.some((o) => o.value === v)) { errors[f.name] = 'Valeur non autorisée'; continue; }
        break;
      case 'bool':
        v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
        break;
      case 'ref': {
        const target = require('../resources').byName[f.ref];
        const exists = db.prepare(`SELECT 1 FROM ${target.table} WHERE ${target.pk} = ?`).get(toParam(v));
        if (!exists) { errors[f.name] = 'Élément introuvable'; continue; }
        v = toParam(v);
        break;
      }
      default: {
        v = String(v);
        if (f.max && v.length > f.max) { errors[f.name] = `${f.max} caractères maximum`; continue; }
        if (f.pattern && !new RegExp(f.pattern).test(v)) { errors[f.name] = 'Format invalide'; continue; }
      }
    }
    data[f.name] = v;
  }

  // relations
  const rels = {};
  for (const rel of def.relations || []) {
    const raw = input[rel.name];
    if (raw === undefined && !isCreate) continue;
    if (rel.type === 'multi') {
      const values = [...new Set((raw || []).map((x) => (typeof x === 'object' ? x.value : x)))];
      if (rel.required && !values.length) {
        errors[rel.name] = 'Sélectionnez au moins un élément';
        continue;
      }
      const target = require('../resources').byName[rel.ref];
      const stmt = db.prepare(`SELECT 1 FROM ${target.table} WHERE ${target.pk} = ?`);
      if (values.some((v) => !stmt.get(v))) { errors[rel.name] = 'Élément introuvable'; continue; }
      rels[rel.name] = values;
    } else if (rel.type === 'lines') {
      const lines = [];
      const seen = new Set();
      for (const [i, line] of (raw || []).entries()) {
        const out = {};
        for (const c of rel.columns) {
          let v = line[c.name];
          if (v === undefined || v === null || v === '') {
            if (c.required) errors[`${rel.name}.${i}.${c.name}`] = 'Obligatoire';
            continue;
          }
          if (c.type === 'int') {
            v = Number(v);
            if (!Number.isInteger(v) || (c.min !== undefined && v < c.min)) {
              errors[`${rel.name}.${i}.${c.name}`] = `Entier >= ${c.min ?? 0}`;
              continue;
            }
          }
          out[c.name] = v;
        }
        const key = out[rel.columns[0].name];
        if (seen.has(key)) {
          errors[rel.name] = 'Une même pièce ne peut apparaître qu\'une fois';
        }
        seen.add(key);
        lines.push(out);
      }
      rels[rel.name] = lines;
    }
  }

  return { data, rels, errors };
}

// ----------------------------------------------------------------- écriture

function writeRelations(db, def, id, rels) {
  for (const rel of def.relations || []) {
    if (!(rel.name in rels)) continue;
    db.prepare(`DELETE FROM ${rel.table} WHERE ${rel.fk} = ?`).run(id);
    if (rel.type === 'multi') {
      const stmt = db.prepare(`INSERT INTO ${rel.table} (${rel.fk}, ${rel.otherFk}) VALUES (?, ?)`);
      for (const v of rels[rel.name]) stmt.run(id, v);
    } else {
      const cols = rel.columns.map((c) => c.name);
      const stmt = db.prepare(
        `INSERT INTO ${rel.table} (${rel.fk}, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`
      );
      for (const line of rels[rel.name]) stmt.run(id, ...cols.map((c) => clean(line[c])));
    }
  }
}

function translateSqlError(err) {
  const msg = String(err.message || err);
  if (msg.includes('UNIQUE constraint failed') || msg.includes('PRIMARY KEY')) {
    return new HttpError(409, 'Un enregistrement avec cet identifiant existe déjà');
  }
  if (msg.includes('FOREIGN KEY constraint failed')) {
    return new HttpError(409, 'Opération impossible : cet élément est utilisé par d\'autres données');
  }
  if (msg.includes('CHECK constraint failed')) {
    return new HttpError(422, 'Une règle de gestion n\'est pas respectée (' + msg.split(':').pop().trim() + ')');
  }
  return err;
}

function create(db, def, input, ctx = {}) {
  const { data, rels, errors } = validate(db, def, input, true);
  if (def.hooks?.validate) def.hooks.validate({ db, data, rels, errors, isCreate: true, input, ctx });
  if (Object.keys(errors).length) throw new HttpError(422, 'Certains champs sont invalides', errors);

  try {
    return transaction(db, () => {
      if (def.hooks?.beforeWrite) def.hooks.beforeWrite({ db, op: 'create', data, rels, ctx });
      const cols = Object.keys(data);
      const sql = cols.length
        ? `INSERT INTO ${def.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
        : `INSERT INTO ${def.table} DEFAULT VALUES`;
      const info = db.prepare(sql).run(...cols.map((c) => clean(data[c])));
      const id = def.autoPk ? Number(info.lastInsertRowid) : data[def.pk];
      writeRelations(db, def, id, rels);
      const after = get(db, def, id);
      if (def.hooks?.afterWrite) def.hooks.afterWrite({ db, op: 'create', before: null, after, ctx });
      return get(db, def, id);
    });
  } catch (err) {
    throw translateSqlError(err);
  }
}

function update(db, def, id, input, ctx = {}) {
  const before = get(db, def, id);
  if (!before) throw new HttpError(404, `${def.singular} introuvable`);
  const { data, rels, errors } = validate(db, def, input, false);
  if (def.hooks?.validate) def.hooks.validate({ db, data, rels, errors, isCreate: false, before, input, ctx });
  if (Object.keys(errors).length) throw new HttpError(422, 'Certains champs sont invalides', errors);

  try {
    return transaction(db, () => {
      if (def.hooks?.beforeWrite) def.hooks.beforeWrite({ db, op: 'update', data, rels, before, ctx });
      const cols = Object.keys(data);
      if (cols.length) {
        db.prepare(`UPDATE ${def.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${def.pk} = ?`).run(
          ...cols.map((c) => clean(data[c])),
          before[def.pk]
        );
      }
      writeRelations(db, def, before[def.pk], rels);
      const after = get(db, def, before[def.pk]);
      if (def.hooks?.afterWrite) def.hooks.afterWrite({ db, op: 'update', before, after, ctx });
      return get(db, def, before[def.pk]);
    });
  } catch (err) {
    throw translateSqlError(err);
  }
}

function remove(db, def, id, ctx = {}) {
  const before = get(db, def, id);
  if (!before) throw new HttpError(404, `${def.singular} introuvable`);
  try {
    transaction(db, () => {
      if (def.hooks?.beforeDelete) def.hooks.beforeDelete({ db, before, ctx });
      db.prepare(`DELETE FROM ${def.table} WHERE ${def.pk} = ?`).run(before[def.pk]);
      if (def.hooks?.afterWrite) def.hooks.afterWrite({ db, op: 'delete', before, after: null, ctx });
    });
  } catch (err) {
    throw translateSqlError(err);
  }
  return { ok: true };
}

module.exports = { list, get, options, create, update, remove, validate, today, toParam };
