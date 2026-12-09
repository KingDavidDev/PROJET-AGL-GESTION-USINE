'use strict';

const { Router } = require('../core/router');
const { HttpError, sendCsv } = require('../core/http');
const auth = require('../core/auth');
const crud = require('../core/crud');
const config = require('../config');
const { resources, byName } = require('../resources');
const securite = require('../services/securiteService');
const stock = require('../services/stockService');
const { getDashboard } = require('../services/dashboardService');

function resourceOr404(name) {
  const def = byName[name];
  if (!def) throw new HttpError(404, 'Ressource inconnue');
  return def;
}

function canRead(user, def) {
  return auth.hasRole(user, def.read);
}

function canWrite(user, def) {
  return auth.hasRole(user, def.write);
}

// Métadonnées envoyées au client (sans le SQL)
function publicMeta(def, user) {
  return {
    name: def.name,
    label: def.label,
    singular: def.singular,
    group: def.group,
    icon: def.icon,
    pk: def.pk,
    autoPk: !!def.autoPk,
    detailView: def.detailView || null,
    canWrite: canWrite(user, def),
    fields: def.fields,
    relations: (def.relations || []).map(({ labelSql, ...r }) => ({
      ...r,
      columns: r.columns?.map(({ labelSql: _l, ...c }) => c),
    })),
    columns: def.columns,
    filters: (def.filters || []).map(({ sql, ...f }) => f),
  };
}

function buildRouter() {
  const r = new Router();

  // ------------------------------------------------------- authentification
  r.post('/api/auth/login', (ctx) => {
    const user = securite.authentifier(ctx.db, ctx.body.login, ctx.body.mot_de_passe);
    const token = auth.createSession(user);
    ctx.setCookie(config.cookieName, token, config.sessionDureeMinutes * 60);
    return { user: { ...user, role_libelle: auth.ROLES[user.role] } };
  });

  r.post('/api/auth/logout', (ctx) => {
    if (ctx.token) auth.destroySession(ctx.token);
    ctx.setCookie(config.cookieName, '', 0);
    return { ok: true };
  });

  r.get('/api/auth/me', auth.requireAuth, (ctx) => ({
    user: { ...ctx.user, role_libelle: auth.ROLES[ctx.user.role] },
  }));

  r.post('/api/auth/mot-de-passe', auth.requireAuth, (ctx) =>
    securite.changerMotDePasse(ctx.db, ctx.user.id, ctx.body.ancien, ctx.body.nouveau)
  );

  r.get('/api/meta', auth.requireAuth, (ctx) => ({
    roles: auth.ROLES,
    resources: resources.filter((d) => canRead(ctx.user, d)).map((d) => publicMeta(d, ctx.user)),
  }));

  r.get('/api/dashboard', auth.requireAuth, (ctx) => getDashboard(ctx.db, { jours: Number(ctx.query.jours) || 30 }));

  // ----------------------------------------- pièces : nomenclature & fournisseurs
  const lecturePieces = auth.requireAuth;
  const ecriturePieces = auth.requireRole('MAGASINIER');

  r.get('/api/pieces/:ref/nomenclature', lecturePieces, (ctx) => stock.getNomenclature(ctx.db, ctx.params.ref));
  r.post('/api/pieces/:ref/nomenclature', ecriturePieces, (ctx) =>
    stock.ajouterComposant(ctx.db, ctx.params.ref, ctx.body)
  );
  r.delete('/api/pieces/:ref/nomenclature/:comp', ecriturePieces, (ctx) =>
    stock.retirerComposant(ctx.db, ctx.params.ref, ctx.params.comp)
  );
  r.get('/api/pieces/:ref/fournisseurs', lecturePieces, (ctx) => stock.getFournisseursPiece(ctx.db, ctx.params.ref));
  r.post('/api/pieces/:ref/fournisseurs', ecriturePieces, (ctx) =>
    stock.lierFournisseur(ctx.db, ctx.params.ref, ctx.body.code_fournisseur)
  );
  r.delete('/api/pieces/:ref/fournisseurs/:code', ecriturePieces, (ctx) =>
    stock.delierFournisseur(ctx.db, ctx.params.ref, ctx.params.code)
  );

  // --------------------------------------------------- CRUD générique
  r.get('/api/:resource', auth.requireAuth, (ctx) => {
    const def = resourceOr404(ctx.params.resource);
    if (ctx.query.options) {
      // listes déroulantes : accessibles à tout utilisateur connecté
      return crud.options(ctx.db, def);
    }
    if (!canRead(ctx.user, def)) throw new HttpError(403, 'Accès refusé');
    const rows = crud.list(ctx.db, def, ctx.query);
    if (ctx.query.format === 'csv') {
      const cols = def.columns.map((c) => ({
        label: c.label,
        name: c.type === 'ref' ? c.name + '__label' : c.name,
      }));
      sendCsv(ctx.res, `${def.name}.csv`, rows, cols);
      return ctx.handled;
    }
    return rows;
  });

  r.get('/api/:resource/:id', auth.requireAuth, (ctx) => {
    const def = resourceOr404(ctx.params.resource);
    if (!canRead(ctx.user, def)) throw new HttpError(403, 'Accès refusé');
    const row = crud.get(ctx.db, def, ctx.params.id);
    if (!row) throw new HttpError(404, `${def.singular} introuvable`);
    return row;
  });

  r.post('/api/:resource', auth.requireAuth, (ctx) => {
    const def = resourceOr404(ctx.params.resource);
    if (!canWrite(ctx.user, def)) throw new HttpError(403, "Vous n'avez pas les droits pour cette action");
    ctx.status = 201;
    return crud.create(ctx.db, def, ctx.body, ctx);
  });

  r.put('/api/:resource/:id', auth.requireAuth, (ctx) => {
    const def = resourceOr404(ctx.params.resource);
    if (!canWrite(ctx.user, def)) throw new HttpError(403, "Vous n'avez pas les droits pour cette action");
    return crud.update(ctx.db, def, ctx.params.id, ctx.body, ctx);
  });

  r.delete('/api/:resource/:id', auth.requireAuth, (ctx) => {
    const def = resourceOr404(ctx.params.resource);
    if (!canWrite(ctx.user, def)) throw new HttpError(403, "Vous n'avez pas les droits pour cette action");
    return crud.remove(ctx.db, def, ctx.params.id, ctx);
  });

  return r;
}

module.exports = { buildRouter };
