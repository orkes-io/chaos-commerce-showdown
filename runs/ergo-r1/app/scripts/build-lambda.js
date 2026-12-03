'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const staging = path.join(dist, 'lambda');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(staging, { recursive: true });

for (const file of ['lambda.js', 'app.js', 'conductor.js', 'catalog.js', 'config.js']) {
  fs.copyFileSync(path.join(root, 'backend', file), path.join(staging, file));
}

const localConfig = path.join(root, 'config', 'config.json');
const exampleConfig = path.join(root, 'config', 'config.example.json');
fs.copyFileSync(fs.existsSync(localConfig) ? localConfig : exampleConfig, path.join(staging, 'config.json'));

fs.writeFileSync(
  path.join(staging, 'package.json'),
  JSON.stringify(
    {
      name: 'chaos-commerce-lambda',
      version: '1.0.0',
      private: true,
      main: 'lambda.js',
      engines: { node: '>=18' }
    },
    null,
    2
  )
);

fs.writeFileSync(
  path.join(staging, 'DEPLOY.md'),
  `# Chaos Commerce Lambda bundle\n\nHandler: lambda.handler\nRuntime: nodejs22.x (nodejs18.x also works)\n\nSet CONDUCTOR_URL to a Conductor server reachable from AWS (not localhost).\n\nExample:\n\n  aws lambda create-function \\\n    --function-name chaos-commerce \\\n    --runtime nodejs22.x \\\n    --handler lambda.handler \\\n    --role [REDACTED:aws-arn] \\\n    --zip-file fileb://chaos-commerce-lambda.zip \\\n    --environment Variables={CONDUCTOR_URL=https://conductor.example.com/api}\n\nThen create a Function URL or API Gateway HTTP API and set its URL as\nCHAOS_API_BASE when running npm run build:pages.\n`
);

const zipPath = path.join(dist, 'chaos-commerce-lambda.zip');
const zip = spawnSync('zip', ['-r', '-q', zipPath, '.'], { cwd: staging, encoding: 'utf8' });

if (zip.status === 0) {
  console.log(`Lambda bundle: ${zipPath}`);
} else {
  console.log(`Lambda files staged in ${staging}`);
  console.log('The `zip` command was not available; zip the directory contents manually.');
}
console.log('Handler: lambda.handler | Runtime: nodejs22.x | Env: CONDUCTOR_URL');