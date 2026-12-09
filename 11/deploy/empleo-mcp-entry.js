import { attachDatabasePool } from '@neon/functions';
import { createApp } from '../src/neon-mcp.js';
import { pool } from '../src/db.js';
import browserScript from './oauth-browser.generated.js';

const {
  DATABASE_URL, DATABASE_URL_UNPOOLED, NEON_AUTH_BASE_URL, NEON_BRANCH_ID, NEON_FUNCTION_HOST_SUFFIX,
  EMPLEO_MCP_BRANCH_ID, EMPLEO_MCP_OWNER_SUB, EMPLEO_MCP_ENABLE_WRITES
} = process.env;
const connection = new URL(DATABASE_URL || 'postgresql://missing');
if (!pool || connection.protocol !== 'postgresql:' || connection.username !== 'empleo_mcp'
    || !connection.password || connection.search !== '?sslmode=verify-full'
    || DATABASE_URL_UNPOOLED !== DATABASE_URL) {
  throw new Error('Configura la conexión TLS del rol empleo_mcp para ambas URLs de base de datos.');
}
if (!NEON_BRANCH_ID || NEON_BRANCH_ID !== EMPLEO_MCP_BRANCH_ID || !NEON_FUNCTION_HOST_SUFFIX) {
  throw new Error('La rama activa no coincide con la rama autorizada para este despliegue.');
}
attachDatabasePool(pool);

export default createApp({
  issuer: NEON_AUTH_BASE_URL,
  resource: `https://${NEON_BRANCH_ID}-empleomcp${NEON_FUNCTION_HOST_SUFFIX}/mcp`,
  owner: EMPLEO_MCP_OWNER_SUB,
  readOnly: EMPLEO_MCP_ENABLE_WRITES !== '1',
  browserScript
});
