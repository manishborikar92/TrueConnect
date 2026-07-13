const net = require('net');

const LOCAL_PORT = 8081;
const TARGET_PORT = 8081;
const TARGET_HOST = '::1'; // IPv6 loopback where Metro listens

const server = net.createServer((socket) => {
  const target = net.connect(TARGET_PORT, TARGET_HOST);
  
  socket.pipe(target).pipe(socket);
  
  socket.on('error', (err) => {
    // Suppress socket errors to avoid console clutter
  });
  
  target.on('error', (err) => {
    // Suppress target errors
  });
});

server.on('error', (err) => {
  console.error('Proxy Error:', err.message);
});

server.listen(LOCAL_PORT, '127.0.0.1', () => {
  console.log(`Port Bridge Active: 127.0.0.1:${LOCAL_PORT} -> [${TARGET_HOST}]:${TARGET_PORT}`);
});
