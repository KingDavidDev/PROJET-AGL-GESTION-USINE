'use strict';

/**
 * GestUsine - point d'entrée du serveur.
 *   npm start          -> lance l'application sur http://localhost:3000
 *   npm run seed       -> (ré)initialise la base avec les données de démonstration
 */

const http = require('node:http');
const fs = require('node:fs');
const config = require('./src/config');
const { openDatabase } = require('./src/db/database');
const { createApp } = require('./src/app');
const { seed } = require('./src/db/seed');

const premiereFois = !fs.existsSync(config.dbFile);
const db = openDatabase(config.dbFile);

if (premiereFois) {
  console.log('Base inexistante : chargement des données de démonstration...');
  seed(db);
}

http.createServer(createApp(db)).listen(config.port, () => {
  console.log('-------------------------------------------------');
  console.log(` GestUsine démarré sur http://localhost:${config.port}`);
  console.log(' Comptes de démonstration : voir README.md');
  console.log('-------------------------------------------------');
});
