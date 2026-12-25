const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');

function crc(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}
function icon(n) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  const oval = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n;
    let color = [22, 18, 40];
    if (oval(x, y, .5, .5, .3, .36)) color = [110, 230, 90];
    if (oval(x, y, .38, .48, .09, .13) || oval(x, y, .62, .48, .09, .13)) color = [10, 10, 10];
    raw.set(color, j * (n * 3 + 1) + 1 + i * 3);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(n, 0);
  head.writeUInt32BE(n, 4);
  head[8] = 8;
  head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const manifest = JSON.stringify({
  name: 'Witty Alien Chess', short_name: 'Alien Chess', start_url: '/', scope: '/',
  display: 'standalone', background_color: '#161228', theme_color: '#161228',
  icons: [192, 512].map(n => ({ src: '/icon-' + n + '.png', sizes: n + 'x' + n, type: 'image/png' }))
});
const extra = {
  '/manifest.json': ['application/manifest+json', manifest],
  '/icon-192.png': ['image/png', icon(192)],
  '/icon-512.png': ['image/png', icon(512)],
  '/sw.js': ['text/javascript', "self.addEventListener('fetch', () => {});"]
};
const tags = '<link rel="manifest" href="/manifest.json"><script>navigator.serviceWorker&&navigator.serviceWorker.register("/sw.js")</script>';

const original = http.createServer;
http.createServer = function (...args) {
  const handler = args.pop();
  return original.call(http, ...args, (req, res) => {
    const url = req.url.split('?')[0];
    if (extra[url]) {
      res.writeHead(200, { 'Content-Type': extra[url][0] });
      return res.end(extra[url][1]);
    }
    if (url === '/' || url === '/arena.html') {
      let page = fs.readFileSync(path.join(__dirname, 'arena.html'), 'utf8');
      page = /<title/i.test(page) ? page.replace(/<title/i, m => tags + m) : page + tags;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(page);
    }
    handler(req, res);
  });
};
