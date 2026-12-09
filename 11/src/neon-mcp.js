import { Hono } from 'hono';
import { html } from 'hono/html';
import { bodyLimit } from 'hono/body-limit';
import { createMcpAuth } from '@neon/oauth/mcp';
import { honoMcp } from '@neon/oauth/mcp/hono';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createMcpServer } from './mcp.js';
import { trackingRoute } from './tracking-routes.js';

async function requestTracking(path, method = 'GET', value) {
  try {
    return await trackingRoute({
      url: new URL(`/api/${path}`, 'https://empleo.invalid'),
      method,
      body: async () => value,
      requireRejectionReason: true,
      send(status, result) {
        if (status >= 400) {
          throw Object.assign(new Error(result.error), { status, target_id: result.target_id });
        }
        return result;
      }
    });
  } catch (error) {
    if (error.status) throw error;
    if (error.code === '23505') {
      throw Object.assign(new Error('Ya existe un registro con ese identificador.'), { status: 409 });
    }
    const message = error.code ? 'No se pudo confirmar la operación en Neon.' : 'No se pudo completar la operación.';
    throw Object.assign(new Error(message), { status: 503 });
  }
}

export function createApp({ issuer, resource, owner, readOnly = true, browserScript }) {
  const endpoint = new URL(resource);
  if (!owner || endpoint.protocol !== 'https:' || endpoint.pathname !== '/mcp' || endpoint.href !== endpoint.origin + '/mcp') {
    throw new Error('Configura el propietario y la URL HTTPS exacta de /mcp.');
  }

  const app = new Hono();
  app.use('*', async (context, next) => {
    await next();
    context.header('Cache-Control', 'no-store');
    context.header('X-Content-Type-Options', 'nosniff');
  });
  if (browserScript) {
    app.get('/auth/client.js', context => context.body(browserScript, 200, {
      'Content-Type': 'text/javascript; charset=utf-8'
    }));
    app.get('/auth/:view{sign-in|consent}', context => {
      const consent = context.req.param('view') === 'consent';
      const title = consent ? 'Autorizar el MCP de empleo' : 'Iniciar sesión en empleo';
      context.header('Content-Security-Policy', `default-src 'none'; script-src 'self'; connect-src ${new URL(issuer).origin}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
      context.header('Referrer-Policy', 'no-referrer');
      return context.html(html`<!doctype html>
        <html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
        <title>${title}</title><body data-issuer="${issuer}">
        <main><h1>${title}</h1><p role="status"></p><form hidden>
        ${consent ? html`
          <p>Cliente <strong id="client"></strong></p><p>Destino <code id="redirect"></code></p>
          <p>Recurso <code id="resource"></code></p><p>Permisos solicitados <code id="scope"></code></p>
          <p id="loopback" hidden>El cliente recibirá la autorización en este dispositivo.</p>
          <p>El cliente podrá consultar tu seguimiento${readOnly ? '.' : ' y realizar cambios.'}</p>
          <button type="submit" value="allow">Autorizar</button>
          <button type="submit" value="deny">Rechazar</button>` : html`
          <p><label>Correo <input type="email" name="email" autocomplete="username" required></label></p>
          <p><label>Contraseña <input type="password" name="password" autocomplete="current-password" required></label></p>
          <button type="submit">Iniciar sesión</button>`}
        </form></main><script type="module" src="/auth/client.js"></script></body></html>`);
    });
  }
  app.use('/mcp', async (context, next) => {
    const origin = context.req.header('Origin');
    if (origin && origin !== endpoint.origin) return context.json({ error: 'Origen no permitido.' }, 403);
    await next();
  });
  app.use(honoMcp(createMcpAuth({ baseUrl: issuer, resource }), { path: '/mcp' }));
  app.on(['GET', 'DELETE'], '/mcp', context => context.json({
    jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Usa POST.' }
  }, 405, { Allow: 'POST' }));
  app.post('/mcp', async (context, next) => {
    const auth = context.get('auth');
    if (!Number.isFinite(auth?.expiresAt) || auth.sub !== owner) return context.json({ error: 'Cuenta no autorizada.' }, 403);
    await next();
  }, bodyLimit({ maxSize: 300000 }), async context => {
    const server = createMcpServer({ request: requestTracking, readOnly,
      guide: 'Consulta los catálogos y la versión actual antes de escribir. Ante un conflicto, relee el registro. Si se pierde una respuesta, comprueba el estado antes de repetir una escritura. Las herramientas solo gestionan el seguimiento de tus postulaciones.' });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(context.req.raw, { authInfo: context.get('authInfo') });
    } finally {
      await server.close();
    }
  });
  return app;
}
