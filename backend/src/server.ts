import { createApp } from './app.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const server = createApp();
server.on('error', (error) => {
  console.error('Unable to start health API:', error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`Health API: http://${host}:${port}/api/health`);
});

function shutdown() {
  console.log('Stopping health API...');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
