import { createAuthClient } from '@neon/auth';

const auth = createAuthClient(document.body.dataset.issuer);
const form = document.querySelector('form');
const status = document.querySelector('[role="status"]');
const query = new URLSearchParams(location.search);
const consent = location.pathname === '/auth/consent';

function showError(message) {
  status.textContent = message;
  form.hidden = true;
}

async function start() {
  const { data: session, error } = await auth.getSession();
  if (error) return showError('No se pudo comprobar la sesión. Vuelve a iniciar la conexión desde tu cliente MCP.');
  if (consent) {
    if (!session?.user) return showError('La sesión ha caducado. Vuelve a iniciar la conexión desde tu cliente MCP.');
    const { data: client, error: clientError } = await auth.oauth2.publicClient({
      query: { client_id: query.get('client_id') ?? '' }
    });
    if (clientError || !client) return showError('No se pudo identificar al cliente MCP.');
    document.querySelector('#client').textContent = client.client_name || query.get('client_id');
    const redirect = new URL(query.get('redirect_uri'));
    document.querySelector('#redirect').textContent = redirect.href;
    document.querySelector('#scope').textContent = query.get('scope') || '';
    document.querySelector('#resource').textContent = query.get('resource') || '';
    document.querySelector('#loopback').hidden = !['localhost', '127.0.0.1', '[::1]'].includes(redirect.hostname);
    form.hidden = false;
  } else if (session?.user && !query.get('prompt')?.split(' ').some(item => ['login', 'create'].includes(item))) {
    const { error: continueError } = await auth.oauth2.continue({ selected: true });
    if (continueError) showError('La solicitud ha caducado. Vuelve a iniciar la conexión desde tu cliente MCP.');
  } else {
    form.hidden = false;
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const values = new FormData(form);
  form.querySelectorAll('button').forEach(button => { button.disabled = true; });
  try {
    const result = consent
      ? await auth.oauth2.consent({ accept: event.submitter?.value === 'allow' })
      : await auth.signIn.email({ email: values.get('email'), password: values.get('password') });
    if (!consent && !result.error && !result.data?.redirect) {
      const resumed = await auth.oauth2.continue({ selected: true });
      if (resumed.error) showError('La solicitud ha caducado. Vuelve a iniciar la conexión desde tu cliente MCP.');
    }
    if (result.error) {
      status.textContent = consent ? 'No se pudo registrar tu decisión.' : 'No se pudo iniciar sesión.';
    }
  } catch {
    status.textContent = 'No se pudo contactar con Neon Auth.';
  } finally {
    form.querySelectorAll('button').forEach(button => { button.disabled = false; });
  }
});
start().catch(() => showError('No se pudo contactar con Neon Auth.'));
