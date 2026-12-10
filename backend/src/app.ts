import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';

export function createApp() {
  return createServer((request, response) => {
    const started = performance.now();
    const pathname = (request.url ?? '/').split('?')[0];
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');

    if (pathname !== '/api/health') {
      response.writeHead(404).end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.setHeader('Allow', 'GET, HEAD');
      response.writeHead(405).end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    const payload = {
      status: 'healthy',
      service: 'azure-health-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      responseTimeMs: Number((performance.now() - started).toFixed(3)),
    };

    response.writeHead(200);
    response.end(request.method === 'HEAD' ? undefined : JSON.stringify(payload));
  });
}
