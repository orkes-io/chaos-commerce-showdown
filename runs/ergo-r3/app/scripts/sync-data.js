'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../backend/lib/config');

const targetDir = path.join(config.frontendDir, 'data');
fs.mkdirSync(targetDir, { recursive: true });

for (const name of ['products.json', 'reviews.json']) {
  const source = path.join(config.dataDir, name);
  const target = path.join(targetDir, name);
  fs.copyFileSync(source, target);
  console.log(`Synced ${name} -> frontend/data/${name}`);
}

console.log('Static catalog data is ready for the storefront.');