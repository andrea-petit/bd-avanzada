import './helpers/testEnv.js';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

const { default: app } = await import('../app.js');

it('GET /api/health responde 200 con status ok', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, data: { status: 'ok' } });
});
