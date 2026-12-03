import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function normalizeGoogleSheetsCsvUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Nieprawidłowy format adresu URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Dozwolone są wyłącznie adresy HTTP/HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  const isGoogleSheets =
    host === 'docs.google.com' ||
    host.endsWith('.googleusercontent.com');

  if (!isGoogleSheets) {
    throw new Error('Dozwolone są wyłącznie linki do Google Sheets (docs.google.com).');
  }

  // Handle "Publish to web" URLs: .../spreadsheets/d/e/2PACX-.../pubhtml or /pub
  if (parsed.pathname.includes('/spreadsheets/d/e/')) {
    const pubPath = parsed.pathname.replace(/\/pubhtml$/, '/pub');
    const outUrl = new URL(`${parsed.origin}${pubPath}`);
    parsed.searchParams.forEach((value, key) => {
      outUrl.searchParams.set(key, value);
    });
    outUrl.searchParams.set('output', 'csv');
    return outUrl.toString();
  }

  // Handle standard spreadsheet URLs: .../spreadsheets/d/{ID}/edit?gid=123#gid=123
  const idMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (idMatch && idMatch[1] && idMatch[1] !== 'e') {
    const sheetId = idMatch[1];
    let gid = parsed.searchParams.get('gid');
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=([0-9]+)/);
      if (hashMatch && hashMatch[1]) {
        gid = hashMatch[1];
      }
    }

    // If user pasted an already-valid /export?format=csv or /pub?output=csv, normalize cleanly
    if (parsed.pathname.endsWith('/pub')) {
      const outUrl = new URL(`${parsed.origin}${parsed.pathname}`);
      parsed.searchParams.forEach((value, key) => outUrl.searchParams.set(key, value));
      outUrl.searchParams.set('output', 'csv');
      if (gid) outUrl.searchParams.set('gid', gid);
      return outUrl.toString();
    }

    const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
    exportUrl.searchParams.set('format', 'csv');
    if (gid) {
      exportUrl.searchParams.set('gid', gid);
    }
    return exportUrl.toString();
  }

  return parsed.toString();
}

async function startServer() {
  const app = express();

  app.get('/api/csv', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Brak parametru url.' });
      return;
    }

    let targetUrl: string;
    try {
      targetUrl = normalizeGoogleSheetsCsvUrl(rawUrl);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nieprawidłowy link do arkusza.';
      res.status(400).json({ error: message });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const upstreamUrl = new URL(targetUrl);
      upstreamUrl.searchParams.set('_cb', String(Date.now()));

      const response = await fetch(upstreamUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Accept': 'text/csv,text/plain;q=0.9,*/*;q=0.8',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
        },
      });
      clearTimeout(timeout);

      if (!response.ok) {
        res.status(response.status).json({
          error: `Google Sheets zwrócił błąd HTTP ${response.status}. Upewnij się, że arkusz jest udostępniony do odczytu lub opublikowany jako CSV.`,
        });
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      const text = await response.text();

      // Detect Google sign-in HTML page when spreadsheet is private
      if (
        contentType.includes('text/html') &&
        (text.includes('accounts.google.com') || text.includes('<html'))
      ) {
        res.status(403).json({
          error: 'Arkusz wymaga logowania lub nie jest opublikowany publicznie w formacie CSV.',
        });
        return;
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.status(200).send(text);
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Przekroczono limit czasu pobierania z Google Sheets.'
          : 'Błąd połączenia z serwerem Google Sheets.';
      res.status(502).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Production Schedule server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
