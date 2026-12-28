'use strict';

// Run inside the prober pod; normal end-to-end checks continue independently.
const mode = process.argv[2] || 'normal';
const seconds = Number(process.argv[3] || 60);
if (!['normal', 'slow', 'error'].includes(mode) || !Number.isFinite(seconds) || seconds <= 0) {
  throw new Error('Usage: node traffic.cjs normal|slow|error duration_seconds');
}
const url = new URL('http://frontend:3000/api/words?search=камень&limit=1&page=1');
if (mode !== 'normal') url.searchParams.set('sli_demo', mode);

(async () => {
  const deadline = Date.now() + seconds * 1000;
  const results = {};
  while (Date.now() < deadline) {
    const started = performance.now();
    let result;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      await response.arrayBuffer();
      result = String(response.status);
    } catch {
      result = 'network_error';
    }
    results[result] = (results[result] || 0) + 1;
    console.log(JSON.stringify({ mode, result, durationMs: Math.round(performance.now() - started) }));
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  console.log(JSON.stringify({ mode, results }));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
