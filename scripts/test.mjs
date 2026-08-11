import { appDir, checkNode, npm } from './lib.mjs';

checkNode();

let failed = false;
for (const name of ['server', 'portal', 'member-app', 'e2e']) {
  console.log(`\n== apps/${name}`);
  if (!npm(['test'], appDir(name))) failed = true;
}
process.exit(failed ? 1 : 0);
