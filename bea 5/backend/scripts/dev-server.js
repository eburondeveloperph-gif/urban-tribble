import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import health from '../api/health.js';
import imageGenerate from '../api/image/generate.js';
import tools from '../api/tools.js';
import toolCall from '../api/tools/call.js';
import videoGenerate from '../api/video/generate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnv() {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;

    const index = trimmed.indexOf('=');
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function routeFor(pathname) {
  if (pathname === '/api/health') return health;
  if (pathname === '/api/tools') return tools;
  if (pathname === '/api/tools/call') return toolCall;
  if (pathname === '/api/image/generate') return imageGenerate;
  if (pathname === '/api/video/generate') return videoGenerate;
  return null;
}

loadEnv();

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3101);
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const handler = routeFor(url.pathname);

  if (!handler) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: `No route for ${url.pathname}` } }));
    return;
  }

  try {
    await handler(req, res);
  } catch (error) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(
      JSON.stringify({
        error: {
          code: 'UNHANDLED_ROUTE_ERROR',
          message: error.message || 'Unhandled route error.'
        }
      })
    );
  }
});

server.listen(port, host, () => {
  console.log(`Bea backend API gateway listening on http://${host}:${port}`);
});
