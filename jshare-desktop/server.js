const express = require('express');
const WebSocket = require('ws');
const QRCode = require('qrcode');
const path = require('path');

const app = express();
const START_PORT = 3002;
const MAX_PORT = 3010;

const publicPath = path.join(__dirname, 'public');
app.use(express.static(publicPath));
app.use(express.json({ limit: '10mb' }));

let clients = [];
let currentPort = null;

app.get('/api/qr', (req, res) => {
  const host = req.headers.host.split(':')[0];
  const wsUrl = `ws://${host}:${currentPort}`;
  QRCode.toDataURL(wsUrl, (err, url) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ qr: url, wsUrl });
  });
});

app.post('/api/send', (req, res) => {
  const { type, content, filename } = req.body;
  const mobiles = clients.filter(c => c.type === 'mobile');
  if (mobiles.length === 0) {
    return res.status(404).json({ error: 'No mobile device connected' });
  }
  const message = JSON.stringify({ type, content, filename, from: 'pc' });
  mobiles.forEach(m => m.ws.send(message));
  res.json({ success: true, deliveredTo: mobiles.length });
});

function startServer(port) {
  const server = app.listen(port, () => {
    currentPort = server.address().port;
    console.log(`JShare server running at http://localhost:${currentPort}`);
    
    const wss = new WebSocket.Server({ server });
    wss.on('connection', (ws, req) => {
      let clientType = null;
      const clientId = Date.now() + '-' + Math.random().toString(36);
      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data);
          if (msg.type === 'register') {
            clientType = msg.clientType;
            clients.push({ ws, type: clientType, id: clientId });
            ws.send(JSON.stringify({ type: 'registered' }));
            return;
          }
          if (clientType === 'mobile' && (msg.type === 'text' || msg.type === 'link' || msg.type === 'file')) {
            const webClients = clients.filter(c => c.type === 'web');
            const payload = JSON.stringify({ type: msg.type, content: msg.content, filename: msg.filename, from: 'mobile' });
            webClients.forEach(w => w.ws.send(payload));
          }
        } catch (err) { console.error(err); }
      });
      ws.on('close', () => {
        clients = clients.filter(c => c.ws !== ws);
      });
    });
  }).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is busy, trying ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });
}

function initServer() {
  startServer(START_PORT);
}

module.exports = { startServer: initServer };