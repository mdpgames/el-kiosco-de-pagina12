'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { captureSnapshot, createRuntime, plain } = require('../scripts/level-audit-runtime.cjs');
const campaign = require('../src/campaign.js');


for (const n of [1, 10, 11, 31, 58, 79, 80]) test('preparado ' + n + ' coincide con el catálogo sin usar Worker', async t => {
  const runtime = createRuntime(captureSnapshot());
  t.after(() => runtime.close());
  const level = campaign.get(n), snapshot = plain(await runtime.make(n,campaign.version));
  assert.deepEqual(snapshot, {...level,baseSeconds:level.seconds});
  assert.equal(runtime.requests.length,0);
  level.shelves.length=0;
  assert.ok(campaign.get(n).shelves.length>0);
  const route=campaign.solution(n);
  route[0][0]=-1;assert.notEqual(campaign.solution(n)[0][0],-1);
  await assert.rejects(runtime.make(n,4),/campaign-level-unavailable/);
});
