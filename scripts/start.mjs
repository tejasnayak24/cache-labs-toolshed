import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { appDir, checkNode, portIsFree, runNode } from './lib.mjs';

checkNode();

const ports = {
  server: Number(process.env.TOOLSHED_SERVER_PORT || 4000),
  portal: Number(process.env.PORTAL_PORT || 5173),
  app: Number(process.env.APP_PORT || 8081),
};
const settings = { server: 'TOOLSHED_SERVER_PORT', portal: 'PORTAL_PORT', app: 'APP_PORT' };

for (const name of ['portal', 'member-app']) {
  if (!existsSync(path.join(appDir(name), 'node_modules'))) {
    console.error(`Packages for apps/${name} are not installed yet. Run "npm run setup" first.`);
    process.exit(1);
  }
}
for (const [name, port] of Object.entries(ports)) {
  if (!(await portIsFree(port))) {
    console.error(`Port ${port} is already in use (needed for the ${name}). Stop the other program, or set ${settings[name]} to a free port and run again.`);
    process.exit(1);
  }
}

const apiUrl = `http://localhost:${ports.server}`;
// Finds the command file of an installed package from its package.json.
function binPath(app, pkg, name) {
  const manifest = createRequire(path.join(appDir(app), 'package.json')).resolve(`${pkg}/package.json`);
  const info = JSON.parse(readFileSync(manifest, 'utf8'));
  const file = typeof info.bin === 'string' ? info.bin : info.bin[name];
  return path.join(path.dirname(manifest), file);
}
const viteBin = binPath('portal', 'vite', 'vite');
const expoBin = binPath('member-app', 'expo', 'expo');

const children = [
  runNode('server', appDir('server'), ['src/index.js'], { TOOLSHED_SERVER_PORT: String(ports.server) }),
  runNode('portal', appDir('portal'), [viteBin], {
    PORTAL_PORT: String(ports.portal), VITE_API_URL: apiUrl,
  }),
  runNode('app', appDir('member-app'), [expoBin, 'start', '--web', '--port', String(ports.app)], {
    EXPO_PUBLIC_API_URL: apiUrl, EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1', BROWSER: 'none',
  }),
];

console.log(`\nToolshed is starting:\n  Server  ${apiUrl}\n  Portal  http://localhost:${ports.portal}\n  App     http://localhost:${ports.app}\nPress Ctrl+C to stop everything.\n`);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
children.forEach((child, i) => child.on('exit', (code) => {
  if (!stopping) {
    console.error(`The ${['server', 'portal', 'app'][i]} stopped unexpectedly (exit code ${code}). Stopping the rest.`);
    stop(1);
  }
}));
