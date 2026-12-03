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

  if (parsed.pathname.includes('/spreadsheets/d/e/')) {
    const pubPath = parsed.pathname.replace(/\/pubhtml$/, '/pub');
    const outUrl = new URL(`${parsed.origin}${pubPath}`);
    parsed.searchParams.forEach((value, key) => {
      outUrl.searchParams.set(key, value);
    });
    outUrl.searchParams.set('output', 'csv');
    return outUrl.toString();
  }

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

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const rawUrl = reqUrl.searchParams.get('url') || '';

  if (!rawUrl) {
    return Response.json({ error: 'Brak parametru url.' }, { status: 400 });
  }

  let targetUrl: string;
  try {
    targetUrl = normalizeGoogleSheetsCsvUrl(rawUrl);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Nieprawidłowy link do arkusza.';
    return Response.json({ error: message }, { status: 400 });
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
      return Response.json(
        {
          error: `Google Sheets zwrócił błąd HTTP ${response.status}. Upewnij się, że arkusz jest udostępniony do odczytu lub opublikowany jako CSV.`,
        },
        { status: response.status },
      );
    }

    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();

    if (
      contentType.includes('text/html') &&
      (text.includes('accounts.google.com') || text.includes('<html'))
    ) {
      return Response.json(
        {
          error: 'Arkusz wymaga logowania lub nie jest opublikowany publicznie w formacie CSV.',
        },
        { status: 403 },
      );
    }

    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0',
      },
    });
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Przekroczono limit czasu pobierania z Google Sheets.'
        : 'Błąd połączenia z serwerem Google Sheets.';
    return Response.json({ error: message }, { status: 502 });
  }
}
