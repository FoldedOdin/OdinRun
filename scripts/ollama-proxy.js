import http from 'node:http';

const TARGET_PORT = 11434;
const TARGET_HOST = '127.0.0.1';
const LISTEN_PORT = 11434;
const LISTEN_HOST = '0.0.0.0';

// We bind to a different port if 11434 is already bound on 127.0.0.1 by Ollama
// But wait, can we bind to 172.17.0.1:11434 if 127.0.0.1:11434 is bound?
// Yes! 127.0.0.1 and 172.17.0.1 are distinct IP addresses!

const server = http.createServer((req, res) => {
  const options = {
    hostname: TARGET_HOST,
    port: TARGET_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `127.0.0.1:${TARGET_PORT}` }
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    console.error('Proxy error:', err);
    res.writeHead(502);
    res.end('Bad Gateway');
  });

  req.pipe(proxyReq, { end: true });
});

// Try binding to 172.17.0.1:11434 first, or 0.0.0.0:11435 as fallback
server.listen(LISTEN_PORT, '172.17.0.1', () => {
  console.log(`Ollama proxy running on http://172.17.0.1:${LISTEN_PORT} -> http://${TARGET_HOST}:${TARGET_PORT}`);
}).on('error', (err) => {
  console.log('Could not bind to 172.17.0.1:11434, trying 0.0.0.0:11435...');
  server.listen(11435, '0.0.0.0', () => {
    console.log(`Ollama proxy running on http://0.0.0.0:11435 -> http://${TARGET_HOST}:${TARGET_PORT}`);
  });
});
