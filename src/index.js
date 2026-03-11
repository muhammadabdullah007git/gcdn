import frontend from './frontend.html';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Serve Frontend (Always cached by browser)
    if (path === '/' || path === '/index.html') {
      let html = frontend
        .replace(/{{SITE_NAME}}/g, env.SITE_NAME || 'GCDN')
        .replace(/{{FOOTER_TEXT}}/g, env.FOOTER_TEXT || 'Made with ⚡ by')
        .replace(/{{DEV_NAME}}/g, env.DEV_NAME || 'Gemini CLI')
        .replace(/{{DEV_LINK}}/g, env.DEV_LINK || 'https://github.com/google-gemini/gemini-cli');

      return new Response(html, {
        headers: { 
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=600'
        },
      });
    }

    // 2. Authorization Check
    const accessKey = url.searchParams.get('key') || request.headers.get('Authorization');
    if (env.ACCESS_KEY && accessKey !== env.ACCESS_KEY) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    // 3. API: List files with Edge Caching
    if (path === '/api/list') {
      const folderId = url.searchParams.get('folderId') || 'root';
      
      // Use a hash of the config to ensure cache invalidation on settings change
      const configId = btoa(env.ROOT_FOLDER_ID || '').substring(0, 16);
      const cache = caches.default;
      const cacheKey = new Request(`${url.origin}${path}?folderId=${folderId}&cid=${configId}`, request);
      let response = await cache.match(cacheKey);

      if (!response) {
        response = await handleList(folderId, env);
        if (response.status === 200) {
          const cachedResponse = new Response(response.body, response);
          cachedResponse.headers.set('Cache-Control', `public, max-age=${env.CACHE_TTL || 3600}`);
          ctx.waitUntil(cache.put(cacheKey, cachedResponse.clone()));
          return cachedResponse;
        }
      }
      return response;
    }

    // 4. API: Direct link / Raw file with Content Caching
    if (path.startsWith('/api/raw/')) {
      const parts = path.split('/');
      const fileId = parts[3];
      const filename = parts[4] ? decodeURIComponent(parts[4]) : 'file';
      
      // We don't use the Cache API for raw files to avoid memory limits,
      // instead we use Cache-Control headers to let Cloudflare handle it.
      return await handleRaw(fileId, filename, request, env);
    }

    return new Response('Not Found', { status: 404 });
  },
};

async function getAccessToken(env) {
  if (env.SERVICE_ACCOUNT_EMAIL && env.SERVICE_ACCOUNT_KEY) {
    return await getServiceAccountToken(env.SERVICE_ACCOUNT_EMAIL, env.SERVICE_ACCOUNT_KEY);
  }
  try {
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.CLIENT_ID,
        client_secret: env.CLIENT_SECRET,
        refresh_token: env.REFRESH_TOKEN,
        grant_type: 'refresh_token',
      }),
    });
    const data = await resp.json();
    return { token: data.access_token, error: data.error };
  } catch (err) { return { error: err.message }; }
}

async function getServiceAccountToken(email, key) {
  try {
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + 3600;
    const header = { alg: 'RS256', typ: 'JWT' };
    const claim = {
      iss: email,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      exp: exp,
      iat: iat,
    };
    const encodedHeader = btoa(JSON.stringify(header)).replace(/=/g, '');
    const encodedClaim = btoa(JSON.stringify(claim)).replace(/=/g, '');
    const stringToSign = `${encodedHeader}.${encodedClaim}`;
    const pemContents = key.replace(/\\n/g, '\n').replace('-----BEGIN PRIVATE KEY-----', '').replace('-----END PRIVATE KEY-----', '').replace(/\s/g, '');
    const binaryKey = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey('pkcs8', binaryKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, new TextEncoder().encode(stringToSign));
    const encodedSignature = btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    const jwt = `${stringToSign}.${encodedSignature}`;
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
    });
    const data = await resp.json();
    return { token: data.access_token, error: data.error };
  } catch (err) { return { error: `Service Account Auth Failed: ${err.message}` }; }
}

async function handleList(folderId, env) {
  const auth = await getAccessToken(env);
  if (auth.error) return new Response(JSON.stringify({ error: auth.error }), { status: 500 });

  const rootConfig = env.ROOT_FOLDER_ID || 'root';
  const isMultiRoot = rootConfig.includes(',') || rootConfig.includes(':');

  if (folderId === 'root' && isMultiRoot) {
    const roots = rootConfig.split(',').map(r => {
      const parts = r.trim().split(':');
      if (parts.length > 1) {
        return { id: parts[0].trim(), name: parts[1].trim(), mimeType: 'application/vnd.google-apps.folder', size: '0', modifiedTime: new Date().toISOString() };
      }
      return { id: parts[0].trim(), name: 'Folder', mimeType: 'application/vnd.google-apps.folder', size: '0', modifiedTime: new Date().toISOString() };
    });
    return new Response(JSON.stringify({ files: roots, path: [], stats: { totalFiles: 0, totalSize: 0 } }), { headers: { 'Content-Type': 'application/json' } });
  }

  const targetId = (folderId === 'root') ? rootConfig : folderId;
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${targetId}' in parents and trashed = false`)}&fields=files(id,name,mimeType,size,modifiedTime)&orderBy=folder,name&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const listResp = await fetch(listUrl, { headers: { Authorization: `Bearer ${auth.token}` } });
  const listData = await listResp.json();

  if (listData.error) {
    return new Response(JSON.stringify({ error: listData.error.message || 'Drive API Error' }), { 
      status: listResp.status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let totalFiles = 0, totalSize = 0;
  if (listData.files) {
    listData.files.forEach(f => { if (f.mimeType !== 'application/vnd.google-apps.folder') { totalFiles++; totalSize += parseInt(f.size || 0); } });
  }

  const path = [];
  try {
    const metaUrl = `https://www.googleapis.com/drive/v3/files/${targetId}?fields=id,name&supportsAllDrives=true`;
    const metaResp = await fetch(metaUrl, { headers: { Authorization: `Bearer ${auth.token}` } });
    const metaData = await metaResp.json();
    if (metaData.name) path.push({ id: metaData.id, name: metaData.name });
  } catch (e) {}

  return new Response(JSON.stringify({ files: listData.files || [], path, stats: { totalFiles, totalSize } }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleRaw(fileId, filename, request, env) {
  const auth = await getAccessToken(env);
  if (auth.error) return new Response(auth.error, { status: 500 });

  const range = request.headers.get('Range');
  const driveUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`;
  
  const driveResp = await fetch(driveUrl, {
    headers: { 
      'Authorization': `Bearer ${auth.token}`,
      'Range': range || 'bytes=0-'
    }
  });

  const responseHeaders = new Headers();
  const copyHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
  copyHeaders.forEach(h => {
    const val = driveResp.headers.get(h);
    if (val) responseHeaders.set(h, val);
  });

  responseHeaders.set('Access-Control-Allow-Origin', '*');
  responseHeaders.set('Content-Disposition', `inline; filename="${filename}"`);
  
  // EDGE CACHING FOR FILES
  // Cache files for 1 year, but allow revalidation.
  // We use CDN-Cache-Control to specifically target Cloudflare Edge nodes.
  responseHeaders.set('Cache-Control', 'public, max-age=31536000, stale-while-revalidate=86400');
  responseHeaders.set('CDN-Cache-Control', 'public, max-age=31536000');

  if (filename.toLowerCase().endsWith('.mkv')) responseHeaders.set('Content-Type', 'video/webm');

  return new Response(driveResp.body, {
    status: driveResp.status,
    statusText: driveResp.statusText,
    headers: responseHeaders,
  });
}
