import { start } from './start.js';

const { server, client } = await start();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => client.close()));
}
