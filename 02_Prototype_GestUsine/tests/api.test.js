'use strict';

// Tests d'intégration de l'API REST (serveur lancé sur un port libre, base en mémoire)
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { openDatabase } = require('../src/db/database');
const { seed, MOT_DE_PASSE_DEMO } = require('../src/db/seed');
const { createApp } = require('../src/app');

let server;
let base;

before(async () => {
  const log = console.log;
  console.log = () => {};
  const db = openDatabase(':memory:');
  seed(db);
  console.log = log;
  server = http.createServer(createApp(db, { log: false }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

async function call(method, path, { body, cookie } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

async function connexion(login) {
  const r = await call('POST', '/api/auth/login', { body: { login, mot_de_passe: MOT_DE_PASSE_DEMO } });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}

describe('API GestUsine', () => {
  test('accès refusé sans authentification (401)', async () => {
    const r = await call('GET', '/api/lots');
    assert.equal(r.status, 401);
  });

  test('mauvais mot de passe (401) avec message générique', async () => {
    const r = await call('POST', '/api/auth/login', { body: { login: 'admin', mot_de_passe: 'xxx' } });
    assert.equal(r.status, 401);
    assert.equal(r.data.error, 'Identifiant ou mot de passe incorrect');
  });

  test('cookie de session HttpOnly', async () => {
    const r = await call('POST', '/api/auth/login', { body: { login: 'resp.prod', mot_de_passe: MOT_DE_PASSE_DEMO } });
    assert.match(r.headers.get('set-cookie'), /HttpOnly/);
    assert.match(r.headers.get('set-cookie'), /SameSite=Strict/);
  });

  test("l'opérateur peut déclarer un incident mais pas gérer les utilisateurs ni les pièces", async () => {
    const c = await connexion('operateur');
    assert.equal((await call('GET', '/api/utilisateurs', { cookie: c })).status, 403);
    assert.equal((await call('POST', '/api/pieces', { cookie: c, body: { reference: 'X1', libelle: 'x', prix_unitaire_ht: 1 } })).status, 403);
    const lots = await call('GET', '/api/lots', { cookie: c });
    const inc = await call('POST', '/api/incidents', {
      cookie: c,
      body: { date_incident: '2026-12-08T10:15', num_lot: lots.data[0].num_lot, code_type: 'MEC', temps_arret: 25, description: 'Test API' },
    });
    assert.equal(inc.status, 201);
    assert.equal(inc.data.temps_arret, 25);
  });

  test('le menu (meta) dépend du rôle', async () => {
    const admin = await call('GET', '/api/meta', { cookie: await connexion('admin') });
    const mag = await call('GET', '/api/meta', { cookie: await connexion('magasinier') });
    assert.ok(admin.data.resources.some((r) => r.name === 'utilisateurs'));
    assert.ok(!mag.data.resources.some((r) => r.name === 'utilisateurs'));
    assert.ok(mag.data.resources.find((r) => r.name === 'pieces').canWrite);
    assert.ok(!mag.data.resources.find((r) => r.name === 'lots').canWrite);
  });

  test('tableau de bord', async () => {
    const r = await call('GET', '/api/dashboard', { cookie: await connexion('resp.maint') });
    assert.equal(r.status, 200);
    assert.equal(r.data.productionParJour.length, 14);
    assert.ok(r.data.kpi.nb_lots > 0);
  });

  test('export CSV des opérateurs', async () => {
    const res = await fetch(base + '/api/operateurs?format=csv', { headers: { Cookie: await connexion('resp.prod') } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/csv/);
    const txt = await res.text();
    assert.match(txt, /Matricule;Nom/);
  });

  test('erreurs 404 et 422 au format JSON', async () => {
    const c = await connexion('admin');
    assert.equal((await call('GET', '/api/inconnu', { cookie: c })).status, 404);
    const r = await call('POST', '/api/produits', { cookie: c, body: { reference: 'P-TEST' } });
    assert.equal(r.status, 422);
    assert.ok(r.data.details.designation);
  });

  test("changement de mot de passe par l'utilisateur", async () => {
    const c = await connexion('magasinier');
    const ko = await call('POST', '/api/auth/mot-de-passe', { cookie: c, body: { ancien: 'faux', nouveau: 'nouveauMdp1' } });
    assert.equal(ko.status, 422);
    const ok = await call('POST', '/api/auth/mot-de-passe', { cookie: c, body: { ancien: MOT_DE_PASSE_DEMO, nouveau: 'nouveauMdp1' } });
    assert.equal(ok.status, 200);
    const relog = await call('POST', '/api/auth/login', { body: { login: 'magasinier', mot_de_passe: 'nouveauMdp1' } });
    assert.equal(relog.status, 200);
  });

  test('protection contre la remontée de répertoires', async () => {
    const res = await fetch(base + '/..%2f..%2fpackage.json');
    assert.notEqual(res.status, 200);
  });
});
