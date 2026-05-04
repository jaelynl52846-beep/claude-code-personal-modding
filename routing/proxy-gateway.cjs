const http = require('http');

const LISTEN = 3458;
const PRIMARY = { host: '127.0.0.1', port: 15721 };
const FALLBACK = { host: '127.0.0.1', port: 3457 };
const TIMEOUT = 2000;
const RETRY_INTERVAL = 30000;

let useFallback = false;

function forward(body, method, path, headers, target, timeout) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: target.host, port: target.port,
      path, method, headers, timeout: timeout || 0,
    };
    const p = http.request(opts, resolve);
    p.on('error', reject);
    p.on('timeout', () => { p.destroy(); reject(new Error('timeout')); });
    p.end(body);
  });
}

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  if (!useFallback) {
    try {
      const up = await forward(body, req.method, req.url, req.headers, PRIMARY, TIMEOUT);
      res.writeHead(up.statusCode, up.headers);
      up.pipe(res);
      return;
    } catch {
      useFallback = true;
      console.log(`[gateway] CC-Switch down → fallback CCR :${FALLBACK.port}`);
      setTimeout(() => { useFallback = false; }, RETRY_INTERVAL);
    }
  }

  try {
    const up = await forward(body, req.method, req.url, req.headers, FALLBACK, 0);
    res.writeHead(up.statusCode, up.headers);
    up.pipe(res);
  } catch (e) {
    res.writeHead(502);
    res.end(JSON.stringify({ error: 'both upstream down', detail: e.message }));
  }
}).listen(LISTEN, '127.0.0.1', () => {
  console.log(`[gateway] :${LISTEN} | primary: CC-Switch(:${PRIMARY.port}) | fallback: CCR(:${FALLBACK.port})`);
});
