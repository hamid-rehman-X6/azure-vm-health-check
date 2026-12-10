import './style.css';

type HealthResponse = {
  status: 'healthy';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  responseTimeMs: number;
};

const pulseIcon = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12h5l3-8 4 16 3-8h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="Azure Health Check home"><span class="brand-icon">${pulseIcon}</span>Azure<span class="brand-light">Health</span></a>
      <span class="project-label">SERVICE MONITOR</span>
    </header>
    <main>
      <div class="eyebrow"><span></span> A QUICK PULSE CHECK</div>
      <h1>Is your API<br /><span>feeling healthy?</span></h1>
      <p class="intro">One click to check your backend's status<br class="desktop-break" /> and see how quickly it responds.</p>
      <section class="monitor" aria-labelledby="monitor-title">
        <div class="monitor-header">
          <div><span class="small-label">BACKEND SERVICE</span><h2 id="monitor-title">Health overview</h2></div>
          <span id="badge" class="badge" data-state="idle"><span></span><span id="badge-text">Not checked</span></span>
        </div>
        <div class="metrics" aria-live="polite" aria-atomic="true">
          <div class="metric"><span class="metric-label">Service status</span><strong id="status">Awaiting check</strong><span id="status-note" class="metric-note">Ready when you are</span></div>
          <div class="metric"><span class="metric-label">Response time</span><strong id="latency">— <small>ms</small></strong><span class="metric-note">Browser round trip</span></div>
          <div class="metric"><span class="metric-label">Server uptime</span><strong id="uptime">—</strong><span class="metric-note">Since last restart</span></div>
        </div>
        <div class="action-row"><p id="message" role="status">Run a check to see the latest status.</p><button id="check" type="button">${pulseIcon}<span>Check health</span></button></div>
        <div class="last-check"><span>Last checked</span><span id="checked-at">No checks yet</span></div>
      </section>
      <details class="response-details"><summary>View API response <span>JSON</span></summary><pre id="response">Your API response will appear here.</pre></details>
      <p class="footnote">A small check. A clearer picture.</p>
    </main>
    <footer><span>Azure VM learning project</span><span>Vite + Node.js + TypeScript</span></footer>
  </div>
`;

const button = document.querySelector<HTMLButtonElement>('#check')!;
const badge = document.querySelector<HTMLSpanElement>('#badge')!;
const text = (id: string, value: string) => { document.getElementById(id)!.textContent = value; };

function isHealthResponse(value: unknown): value is HealthResponse {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  return data.status === 'healthy' && typeof data.service === 'string'
    && typeof data.timestamp === 'string' && Number.isFinite(Date.parse(data.timestamp))
    && typeof data.uptimeSeconds === 'number' && Number.isFinite(data.uptimeSeconds) && data.uptimeSeconds >= 0
    && typeof data.responseTimeMs === 'number' && Number.isFinite(data.responseTimeMs) && data.responseTimeMs >= 0;
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;
  return `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h`;
}

button.addEventListener('click', async () => {
  if (button.disabled) return;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.querySelector('span')!.textContent = 'Checking…';
  badge.dataset.state = 'loading';
  text('badge-text', 'Checking');
  text('status', 'Checking…');
  text('status-note', 'Contacting your backend');
  text('latency', '—');
  text('uptime', '—');
  text('message', 'Sending a health request…');
  text('response', 'Waiting for the API response…');

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  const started = performance.now();

  try {
    const response = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
    const rawBody = await response.text();
    text('latency', `${(performance.now() - started).toFixed(1)} ms`);
    text('response', rawBody || '(Empty response)');
    if (!response.ok) throw new Error(`Backend returned HTTP ${response.status}.`);
    let data: unknown;
    try { data = JSON.parse(rawBody); } catch { throw new Error('Backend returned an invalid JSON response.'); }
    if (!isHealthResponse(data)) throw new Error('Backend returned an unexpected health response.');
    badge.dataset.state = 'healthy';
    text('badge-text', 'Healthy');
    text('status', 'Operational');
    text('status-note', `HTTP ${response.status} · All good`);
    text('uptime', formatUptime(data.uptimeSeconds));
    text('message', 'Your backend is up and responding.');
    text('response', JSON.stringify(data, null, 2));
  } catch (error) {
    badge.dataset.state = 'error';
    text('badge-text', 'Check failed');
    text('status', 'Unavailable');
    text('status-note', 'Could not confirm health');
    const message = controller.signal.aborted
      ? 'Request timed out after 10 seconds. Try again.'
      : error instanceof TypeError
        ? 'Cannot reach the backend. Check that it is running and try again.'
        : error instanceof Error ? error.message : 'Something went wrong. Try again.';
    if (document.getElementById('latency')!.textContent === '—') text('response', message);
    text('message', message);
  } finally {
    window.clearTimeout(timeout);
    text('checked-at', new Date().toLocaleString());
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.querySelector('span')!.textContent = 'Check again';
  }
});
