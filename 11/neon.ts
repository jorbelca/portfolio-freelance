import { defineConfig } from '@neon/config/v1';

export default defineConfig({
  functions: {
    empleomcp: {
      name: 'MCP de empleo',
      source: './deploy/empleo-mcp-entry.js',
      env: {
        DATABASE_URL: { value: process.env.EMPLEO_MCP_DATABASE_URL, required: true },
        DATABASE_URL_UNPOOLED: { value: process.env.EMPLEO_MCP_DATABASE_URL, required: true },
        EMPLEO_MCP_BRANCH_ID: { value: process.env.EMPLEO_MCP_BRANCH_ID, required: true },
        EMPLEO_MCP_OWNER_SUB: { value: process.env.EMPLEO_MCP_OWNER_SUB, required: true },
        EMPLEO_MCP_ENABLE_WRITES: { value: process.env.EMPLEO_MCP_ENABLE_WRITES ?? '0' }
      }
    }
  }
});
