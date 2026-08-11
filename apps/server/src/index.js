import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dbFile = process.env.TOOLSHED_DB || path.join(here, '..', 'data', 'toolshed.db');
const port = Number(process.env.TOOLSHED_SERVER_PORT || 4000);

const { server } = await createApp({ dbFile });

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Stop the other program, or set TOOLSHED_SERVER_PORT to a free port.`);
  } else {
    console.error(err.message);
  }
  process.exit(1);
});

server.listen(port, () => console.log(`Toolshed server listening on http://localhost:${port}`));
