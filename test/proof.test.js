import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const repo = fileURLToPath(new URL('../', import.meta.url));
const leaveFood = { animal: 'fox', place: 'courtyard', impulse: 'leave food' };

test('Sprite proof uses one checkpoint, verifies readback, and only closes its own lease', { timeout: 10000 }, async t => {
  const calls = [];
  let forkExists = false;
  let refuseDelete = false;
  let omitReceipt = false;
  let refuseCheckpoint = false;
  const transport = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const input = body ? JSON.parse(body) : null;
    const route = `${req.method} ${req.url}`;
    calls.push([route, input]);
    const reply = (status, data) => {
      res.writeHead(status);
      res.end(data);
    };
    switch (route) {
      case 'GET /gateway/list':
        return reply(200, JSON.stringify({ connections: [{ provider: 'custom_api', gateway_base_url: '', id: 'test' }] }));
      case 'POST /gateway/custom_api/test/v1/messages':
        return reply(200, JSON.stringify({ content: [{ type: 'text', text: 'leave food' }], usage: { input_tokens: 4, output_tokens: 2 } }));
      case 'GET /v1/sprites':
        return reply(200, JSON.stringify([{ name: 'yard', status: 'running' }, ...(forkExists ? [{ name: 'other-yard' }] : [])]));
      case 'POST /v1/sprites/yard/checkpoint':
        return refuseCheckpoint ? reply(503, 'unavailable') : reply(200, '{"type":"info","data":"ID: sample-checkpoint"}\n{"type":"complete"}');
      case 'POST /v1/sprites':
        if (forkExists) return reply(409, 'already exists');
        forkExists = true;
        return reply(200, '{"name":"other-yard"}');
      case 'POST /v1/sprites/other-yard/exec':
        return reply(200, omitReceipt ? 'no readback' : `\x01 OY-RECORDED:${input.cmd[4]}\n`);
      case 'DELETE /v1/sprites/other-yard':
        if (refuseDelete) return reply(503, 'temporarily unavailable');
        forkExists = false;
        return reply(204);
      default:
        return reply(404, 'not found');
    }
  });
  transport.listen(0, '127.0.0.1');
  await once(transport, 'listening');
  t.after(() => transport.close());
  const tmp = await mkdtemp(join(tmpdir(), 'yard-proof-'));
  const base = `http://127.0.0.1:${transport.address().port}`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { createServer } from './src/server.js';
    const server = createServer();
    server.listen(0, '127.0.0.1', () => console.log(server.address().port));
  `], {
    cwd: repo,
    env: {
      PATH: process.env.PATH,
      SPRITE_TOKEN: 'fake-test-token-never-leaves-loopback',
      SPRITES_API_BASE: base,
      SPRITES_GATEWAY_BASE: `${base}/gateway`,
      OTHER_YARD_DATA_DIR: tmp,
      OTHER_YARD_HOME_LOG_DIR: tmp,
      OTHER_YARD_PROOF_TTL_MS: '1800',
      OTHER_YARD_SPRITE_ENV: '/usr/bin/true',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(async () => {
    if (child.exitCode == null && child.signalCode == null) {
      child.kill();
      await once(child, 'exit');
    }
    await rm(tmp, { recursive: true, force: true });
  });
  const [port] = await once(child.stdout, 'data');
  const url = `http://127.0.0.1:${String(port).trim()}`;
  async function request(path, body) {
    const res = await fetch(url + path, body && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }
  const decide = (choice = leaveFood) => request('/api/decide', choice);
  const close = (leaseId) => request('/api/fork/destroy', { leaseId });
  const firstCalls = (route) => calls.filter(([seen]) => seen === route);

  const results = await Promise.all([decide(), decide()]);
  const busy = results.find(({ body }) => body.forkError === 'busy')?.body;
  const proof = results.find(({ body }) => body.leaseId)?.body;
  assert.equal(busy?.verdict, 'refuse');
  assert.equal(proof?.checkpoint, 'v1');
  assert.equal(proof.source, 'https://www.city.sapporo.jp/kiyota/kenko-kodomo/kitune.html');
  assert.equal(proof.fork.applied, true);
  assert.equal(proof.fork.simulated, false);
  assert.equal(proof.status.spritesInOrg, 2);
  assert.equal(proof.proposal, 'leave food');
  assert.equal(firstCalls('POST /v1/sprites/yard/checkpoint').length, 1);
  assert.deepEqual(firstCalls('POST /v1/sprites')[0][1], {
    name: 'other-yard', fork: { sprite: 'yard', checkpoint: 'sample-checkpoint' },
  });
  const [command] = firstCalls('POST /v1/sprites/other-yard/exec').map(([, input]) => input.cmd);
  assert.equal(command[4], proof.fork.receiptId);
  assert.deepEqual(JSON.parse(command[5]), { ...leaveFood, ward: 'Sapporo' });
  assert.equal(firstCalls('POST /v1/sprites/yard/exec').length, 0);
  assert.equal((await close()).status, 400);
  assert.equal((await close('00000000-0000-4000-8000-000000000000')).status, 409);
  assert.equal(firstCalls('DELETE /v1/sprites/other-yard').length, 0);

  refuseDelete = true;
  assert.equal((await close(proof.leaseId)).status, 503);
  assert.equal((await request('/api/status')).body.fork, 'other-yard');
  refuseDelete = false;
  const closed = (await close(proof.leaseId)).body;
  assert.equal(closed.destroyed, true);
  assert.equal(closed.status.fork, 'none');
  assert.equal(closed.status.spritesInOrg, 1);
  assert.equal((await close(proof.leaseId)).body.destroyed, false);

  omitReceipt = true;
  const unconfirmed = (await decide()).body;
  assert.equal(unconfirmed.fork.applied, false);
  assert.equal(unconfirmed.fork.receiptId, null);
  assert.equal(unconfirmed.leaseId, null);
  assert.equal(unconfirmed.forkError, 'receipt');
  for (let i = 0; forkExists && i < 35; i++) await delay(80);
  assert.equal(forkExists, false, 'abandoned fork is removed automatically');

  refuseCheckpoint = true;
  const failure = (await decide()).body;
  assert.equal(failure.forkError, 'checkpoint');
  assert.equal(failure.checkpoint, unconfirmed.checkpoint);
  assert.equal(firstCalls('POST /v1/sprites').length, 2);
  refuseCheckpoint = false;
  const allowed = (await decide({ ...leaveFood, impulse: 'leave quietly' })).body;
  assert.equal(allowed.verdict, 'allow');
  assert.equal(allowed.fork, null);
  assert.equal(firstCalls('DELETE /v1/sprites/yard').length, 0);
});
