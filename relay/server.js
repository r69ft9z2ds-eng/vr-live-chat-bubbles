// Relay: TikTok LIVE chat -> WebSocket JSON for the VR app.
// Client connects to  wss://HOST/ws?user=USERNAME[&token=SECRET]
// and receives  {"nickname":"...","comment":"..."}  for every chat message.
const http = require('http');
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, WebcastEvent } = require('tiktok-live-connector');

const PORT = process.env.PORT || 8080;
const TOKEN = process.env.RELAY_TOKEN || '';      // optional shared secret
const EULER_KEY = process.env.EULER_API_KEY || ''; // optional, fewer rate limits

const rooms = new Map(); // username -> { conn, clients:Set, retry }
const HEARTBEAT_MS = 30000;

function openRoom(user) {
  const room = { conn: null, clients: new Set(), retry: null, closed: false };
  const connect = () => {
    if (room.closed) return;
    const conn = new TikTokLiveConnection(user, EULER_KEY ? { signApiKey: EULER_KEY } : {});
    room.conn = conn;
    const send = (o) => { const m = JSON.stringify(o); for (const c of room.clients) if (c.readyState === 1) c.send(m); };
    const who = (d) => (d.user && (d.user.nickname || d.user.uniqueId)) || 'viewer';
    conn.on(WebcastEvent.CHAT, (d) => send({ nickname: who(d), comment: d.comment || '' }));
    conn.on(WebcastEvent.FOLLOW, (d) => send({ type: 'follow', nickname: who(d) }));
    conn.on(WebcastEvent.SHARE, (d) => send({ type: 'share', nickname: who(d) }));
    conn.on(WebcastEvent.GIFT, (d) => {
      if (d.giftType === 1 && !d.repeatEnd) return; // wait for the end of a gift streak
      send({ type: 'gift', nickname: who(d), gift: d.giftName || (d.giftDetails && d.giftDetails.giftName) || 'a gift', count: d.repeatCount || 1 });
    });
    const again = () => { if (!room.closed) room.retry = setTimeout(connect, 15000); };
    conn.on('disconnected', again);
    conn.on('error', () => {});
    conn.connect().catch((e) => {
      const text = JSON.stringify({ nickname: 'relay', comment: 'TikTok: ' + (e && e.message || 'cannot connect (is the user live?)') });
      for (const c of room.clients) if (c.readyState === 1) c.send(text);
      again();
    });
  };
  connect();
  return room;
}

function closeRoomIfEmpty(user) {
  const room = rooms.get(user);
  if (!room || room.clients.size) return;
  room.closed = true;
  clearTimeout(room.retry);
  try { room.conn && room.conn.disconnect(); } catch (e) {}
  rooms.delete(user);
}

const server = http.createServer((req, res) => { res.writeHead(200); res.end('relay ok'); });
const wss = new WebSocketServer({ noServer: true });

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) { client.terminate(); continue; }
    client.isAlive = false;
    client.ping();
  }
}, HEARTBEAT_MS);

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://x');
  const user = (url.searchParams.get('user') || '').replace(/^@/, '').trim().toLowerCase();
  if (url.pathname !== '/ws' || !/^[a-z0-9._]{1,40}$/.test(user) ||
      (TOKEN && url.searchParams.get('token') !== TOKEN)) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    let room = rooms.get(user);
    if (!room) { room = openRoom(user); rooms.set(user, room); }
    room.clients.add(ws);
    ws.on('close', () => { room.clients.delete(ws); setTimeout(() => closeRoomIfEmpty(user), 30000); });
  });
});

function shutdown() {
  clearInterval(heartbeat);
  for (const [user, room] of rooms) {
    room.closed = true;
    clearTimeout(room.retry);
    try { room.conn && room.conn.disconnect(); } catch (e) {}
    for (const client of room.clients) client.close(1001, 'relay shutting down');
    rooms.delete(user);
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

server.listen(PORT, () => console.log('relay listening on ' + PORT));
