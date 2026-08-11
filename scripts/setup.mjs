import { existsSync } from 'node:fs';
import path from 'node:path';
import { appDir, checkNode, npm } from './lib.mjs';

checkNode();

// The server, e2e tests and runner scripts have no packages to install.
for (const name of ['portal', 'member-app']) {
  const dir = appDir(name);
  console.log(`Installing packages for apps/${name} ...`);
  const command = existsSync(path.join(dir, 'package-lock.json')) ? 'ci' : 'install';
  if (!npm([command, '--no-audit', '--no-fund'], dir)) {
    console.error(`Installing packages for apps/${name} failed. Check your internet connection and run "npm run setup" again.`);
    process.exit(1);
  }
}
console.log('\nSetup finished. Start everything with: npm start');
