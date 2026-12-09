'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');
const { HttpError, sendJson, readBody, parseCookies } = require('./core/http');
const auth = require('./core/auth');
const { buildRouter } = require('./routes/api');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function serveStatic(req, res, pathname) {
  let file = pathname === '/' ? '/index.html' : pathname;
  const full = path.normalize(path.join(PUBLIC_DIR, file));
  // protection contre la remontée de répertoires (../)
  if (!full.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Page introuvable');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  });
}

function createApp(db, { log = true } = {}) {
  const router = buildRouter();

  return async function handler(req, res) {
    const started = Date.now();
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;

    if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);

    const cookies = parseCookies(req);
    const token = cookies[config.cookieName];
    const ctx = {
      req,
      res,
      db,
      token,
      query: Object.fromEntries(url.searchParams),
      params: {},
      body: {},
      status: 200,
      handled: Symbol('handled'),
      user: auth.getSessionUser(db, token),
      setCookie(name, value, maxAge) {
        res.setHeader(
          'Set-Cookie',
          `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`
        );
      },
    };

    try {
      const { route, params, pathMatched } = router.match(req.method, pathname);
      if (!route) throw new HttpError(pathMatched ? 405 : 404, pathMatched ? 'Méthode non autorisée' : 'Route inconnue');
      ctx.params = params;
      if (['POST', 'PUT'].includes(req.method)) ctx.body = await readBody(req);

      let result;
      for (const h of route.handlers) result = await h(ctx);
      if (result !== ctx.handled) sendJson(res, ctx.status, result ?? { ok: true });
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error(err);
      sendJson(res, status, {
        error: status === 500 ? 'Erreur interne du serveur' : err.message,
        details: err.details,
      });
    } finally {
      if (log) console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
    }
  };
}

module.exports = { createApp };
