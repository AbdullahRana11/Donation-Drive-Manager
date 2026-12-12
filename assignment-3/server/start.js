import { createApp } from './app.js';
import { connect } from './db.js';

export async function start() {
  const { client, db } = await connect();
  try {
    const app = await createApp({
      client, db, secret: process.env.SESSION_SECRET,
      secureCookies: process.env.SECURE_COOKIES === 'true',
      trustProxy: process.env.TRUST_PROXY === 'true',
    });
    const host = process.env.HOST || '127.0.0.1';
    const port = Number(process.env.PORT || 3100);
    const server = await new Promise((resolve, reject) => {
      const listener = app.listen(port, host, error => error ? reject(error) : resolve(listener));
    });
    console.log('AMANAT listening on http://' + host + ':' + server.address().port);
    return { server, client };
  } catch (error) {
    await client.close();
    throw error;
  }
}
