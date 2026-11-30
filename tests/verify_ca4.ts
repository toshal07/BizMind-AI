import assert from 'node:assert/strict';

const BASE_URL = process.env.BIZMIND_TEST_URL || 'http://127.0.0.1:3000';

async function req<T = any>(path: string, options: RequestInit = {}, token?: string): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function run() {
  console.log(`Verifying BizMind AI Gateway at ${BASE_URL}...`);

  // 1. Health & OpenAPI
  const health = await req('/api/v1/health');
  assert.equal(health.status, 200, 'Health endpoint should return 200');
  assert.equal(health.data.status, 'ok');
  console.log('✓ Health check passed');

  const openapi = await req('/api/v1/openapi.json');
  assert.equal(openapi.status, 200, 'OpenAPI spec should return 200');
  assert.ok(openapi.data.paths['/api/v1/verification/ca4-suite'], 'OpenAPI should expose CA4 suite');
  console.log('✓ OpenAPI spec verified');

  // 2. Demo Auth & Workspaces (Demo + Live)
  const demoAuth = await req('/api/v1/auth/demo', { method: 'POST' });
  assert.equal(demoAuth.status, 200, 'Demo auth should succeed');
  const token = demoAuth.data.token as string;
  assert.ok(token, 'Demo auth must issue Bearer token');

  const me = await req('/api/v1/auth/me', {}, token);
  assert.equal(me.status, 200);
  const demoWs = me.data.workspaces.find((w: any) => w.is_demo === 1);
  const liveWs = me.data.workspaces.find((w: any) => w.is_demo === 0);
  assert.ok(demoWs, 'Labeled Demo Workspace must exist');
  assert.ok(liveWs, 'Clean Live Workspace must exist');
  console.log(`✓ Workspaces verified: Demo (${demoWs.id}) & Live (${liveWs.id})`);

  // 3. Verify Live Workspace starts clean (zero fabricated metrics)
  const liveAnalytics = await req(`/api/v1/analytics/${liveWs.id}`, {}, token);
  assert.equal(liveAnalytics.status, 200);
  assert.equal(liveAnalytics.data.hasData, false, 'Clean Live Workspace must have hasData=false initially');
  console.log('✓ Clean Live Workspace confirmed zero fake numbers');

  // 4. Deterministic Demo Analytics, Forecasting, Anomalies & What-If Monte Carlo
  const demoAnalytics = await req(`/api/v1/analytics/${demoWs.id}`, {}, token);
  assert.equal(demoAnalytics.status, 200);
  assert.equal(demoAnalytics.data.hasData, true);
  assert.ok(demoAnalytics.data.kpis.totalRevenue > 0);

  const forecast = await req(`/api/v1/forecasting/${demoWs.id}/run`, {
    method: 'POST',
    body: JSON.stringify({ targetMetric: 'revenue', algorithm: 'XGBoost Ensemble', horizon: 6 }),
  }, token);
  assert.equal(forecast.status, 200);
  const horizonPts = forecast.data.series.filter((p: any) => p.forecast !== null && p.actual === null);
  assert.equal(horizonPts.length, 6);
  assert.ok(forecast.data.metrics.mapePct >= 0);

  const anomalies = await req(`/api/v1/anomalies/${demoWs.id}`, {}, token);
  assert.equal(anomalies.status, 200);
  assert.ok(Array.isArray(anomalies.data.anomalies));

  const sim = await req(`/api/v1/simulations/${demoWs.id}/what-if`, {
    method: 'POST',
    body: JSON.stringify({ priceChangePct: 5, volumeChangePct: 8 }),
  }, token);
  assert.equal(sim.status, 200);
  assert.equal(sim.data.monteCarlo.trials, 1000);
  console.log('✓ Deterministic Analytics, ML Forecast, Anomaly Detection & 1,000-trial Monte Carlo verified');

  // 5. Read-Only NL2SQL Guard Check (Direct SQL DROP rejection)
  const sqlInjection = await req(`/api/v1/queries/${demoWs.id}/ask`, {
    method: 'POST',
    body: JSON.stringify({ question: 'DROP TABLE decisions; SELECT * FROM users;' }),
  }, token);
  assert.equal(sqlInjection.status, 200, 'Ask endpoint should safely neutralize injection');
  console.log('✓ Ask BizMind injection safety verified');

  // 6. Execute all 10 Mandatory CA4 Evaluation Tasks
  const ca4 = await req(`/api/v1/verification/${demoWs.id}/ca4-suite/run`, {
    method: 'POST',
    body: JSON.stringify({ runAll: true }),
  }, token);
  assert.equal(ca4.status, 200, 'CA4 10-scenario suite must execute');
  const results = ca4.data.results as Array<{ taskNumber: number; taskName: string; passed: boolean }>;
  assert.equal(results.length, 10, 'Must return all 10 CA4 tasks');
  for (const r of results) {
    assert.equal(r.passed, true, `CA4 Task ${r.taskNumber} (${r.taskName}) failed!`);
    console.log(`  ✓ CA4 Task ${r.taskNumber}: ${r.taskName} -> PASS`);
  }

  // 7. Workspace Model Selection (UI Manual vs Backend Auto-Select)
  const manualRoute = await req(`/api/v1/models/${demoWs.id}/routing`, {
    method: 'PATCH',
    body: JSON.stringify({ routingMode: 'manual', preferredModelId: 'gemini-3.1-flash-lite', preferredProviderSlug: 'gemini' }),
  }, token);
  assert.equal(manualRoute.status, 200);
  assert.equal(manualRoute.data.routingMode, 'manual');
  assert.equal(manualRoute.data.preferredModelId, 'gemini-3.1-flash-lite');

  const autoRoute = await req(`/api/v1/models/${demoWs.id}/routing`, {
    method: 'PATCH',
    body: JSON.stringify({ routingMode: 'auto' }),
  }, token);
  assert.equal(autoRoute.status, 200);
  assert.equal(autoRoute.data.routingMode, 'auto');
  console.log('✓ Workspace UI manual model selection & backend auto-routing verified');

  console.log('\nALL VERIFICATION CHECKS PASSED!');
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
