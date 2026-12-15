import http from 'node:http';

// Explicit infrastructure bootstrap mode establishes the HTTPS endpoint before
// Neon/OAuth setup. It never loads the application or acknowledges webhooks.
if (process.env.AUTOLOGX_SETUP_MODE === 'true') {
  const server = http.createServer((req, res) => {
    const health = req.method === 'GET' && req.url === '/health';
    res.writeHead(health ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ service: 'autologx', status: 'setup_pending', ready: false }));
  });
  server.listen(Number(process.env.PORT || 8080), () => console.log('Autologx infrastructure endpoint ready; application setup pending'));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
} else {
  await import('./server.js');
}
