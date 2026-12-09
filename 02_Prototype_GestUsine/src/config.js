'use strict';

const path = require('node:path');

// Paramètres de l'application (surchargeables par variables d'environnement)
module.exports = {
  port: Number(process.env.PORT) || 3000,
  dbFile: process.env.GESTUSINE_DB || path.join(__dirname, '..', 'data', 'gestusine.db'),
  sessionDureeMinutes: 8 * 60, // une journée de travail
  cookieName: 'gu_session',
  maxBodySize: 1024 * 1024,
};
