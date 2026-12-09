import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { pool } from '../src/db.js';
import { createApp } from '../src/neon-mcp.js';

test('el MCP exige un token válido para el recurso y el propietario', async t => {
  const resource = 'https://empleo.example/mcp';
  const issuer = 'https://auth.example/database/auth';
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test' };
  const jwks = issuer + '/.well-known/jwks.json';
  t.mock.method(globalThis, 'fetch', async url => new URL(url).pathname.endsWith('/jwks.json')
    ? Response.json({ keys: [jwk] })
    : Response.json({ issuer, jwks_uri: jwks }));
  const token = (claims = {}) => {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const payload = encode({ sub: 'owner', aud: resource, iss: issuer, exp: Math.floor(Date.now() / 1000) + 60, ...claims });
    const input = encode({ alg: 'EdDSA', kid: 'test' }) + '.' + payload;
    return input + '.' + sign(null, Buffer.from(input), privateKey).toString('base64url');
  };

  let app = createApp({ issuer, resource, owner: 'owner', browserScript: 'export {};' });
  const call = (credential, method = 'tools/list', params, headers = {}) => app.request(resource, {
    method: 'POST',
    headers: {
      ...(credential ? { Authorization: 'Bearer ' + credential } : {}),
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      ...headers
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });

  const login = await app.request('https://empleo.example/auth/sign-in');
  assert.equal(login.status, 200);
  assert.match(login.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await login.text(), /autocomplete="current-password"/);
  const consent = await app.request('https://empleo.example/auth/consent');
  assert.match(await consent.text(), /Autorizar/);

  const anonymous = await call();
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get('www-authenticate'), /resource_metadata/);
  const discovery = await app.request('https://empleo.example/.well-known/oauth-protected-resource/mcp');
  assert.equal(discovery.status, 200);
  assert.deepEqual((await discovery.json()).authorization_servers, [issuer]);
  assert.equal((await call(token({ sub: 'another-user' }))).status, 403);
  assert.equal((await call(token({ aud: 'https://other.example/mcp' }))).status, 401);
  assert.equal((await call(token({ iss: 'https://other.example/auth' }))).status, 401);
  assert.equal((await call(token({ exp: 1 }))).status, 401);
  assert.equal((await call(token({ exp: undefined }))).status, 403);
  assert.equal((await call(token(), 'tools/list', undefined, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await app.request('https://empleo.example/api/offers')).status, 404);

  const response = await call(token());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const tools = (await response.json()).result.tools;
  assert.ok(tools.some(tool => tool.name === 'list_offers'));
  assert.ok(tools.every(tool => tool.annotations.readOnlyHint));

  const catalog = await call(token(), 'tools/call', { name: 'get_catalogs', arguments: {} });
  assert.equal((await catalog.json()).result.structuredContent.ok, true);

  const connection = new URL(process.env.DATABASE_URL || 'postgresql://missing');
  if (connection.username === 'empleo_mcp' && connection.searchParams.get('host')?.startsWith('/tmp/empleo-mcp.')) {
    t.after(() => pool.end());
    app = createApp({ issuer, resource, owner: 'owner', readOnly: false });
    const run = async (name, args) => (await (await call(token(), 'tools/call', { name, arguments: args })).json()).result.structuredContent;
    const created = await run('create_offer', { offer: {
      company: 'Empresa de prueba', title: 'Puesto de prueba', url: 'https://example.test/empleo-mcp/' + randomUUID(),
      availability: 'abierta', review_state: 'nueva', application_state: 'sin_candidatura'
    } });
    assert.equal(created.ok, true, JSON.stringify(created));
    const { id } = created.data;
    const read = await run('get_offer', { id });
    assert.equal(read.data.title, 'Puesto de prueba');
    const edit = { id, expected_version: read.data.version, patch: { notes: 'Actualizada por OAuth' } };
    const updated = await run('patch_offer', edit);
    assert.equal(updated.ok, true, JSON.stringify(updated));
    assert.equal((await run('patch_offer', edit)).error.code, 'CONFLICT');
    assert.equal((await run('get_offer', { id })).data.notes, 'Actualizada por OAuth');
    await assert.rejects(pool.query('SELECT * FROM search_settings'), { code: '42501' });
  }
});
