// Local preview of the four pages with sample content. Not part of the Google app; do not paste it into Apps Script.
// Run:  node preview/server.js
//   http://localhost:3000/               the region website
//   http://localhost:3000/?page=news     the published newsletters
//   http://localhost:3000/?page=portal   the member portal (any email, code 123456)
//   http://localhost:3000/?page=admin    the admin panel (password "demo")
const http = require('http'), fs = require('fs'), path = require('path');
const app = path.join(__dirname, '..', 'apps-script');

const pages = {
  '': { file: 'Site.html', data: { key: 'DEMO_SITE', value: 'site' } },
  news: { file: 'Home.html', data: { key: 'DEMO_ISSUES', value: 'issues' } },
  portal: { file: 'Portal.html', data: { key: 'DEMO_PORTAL', value: 'portal' } },
  admin: { file: 'Index.html', data: { key: 'DEMO_ISSUES', value: 'issues' } }
};

const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample.json'), 'utf8'));
const platform = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-platform.json'), 'utf8'));
const payload = { issues: sample, site: platform.site, portal: platform.portal };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://preview');
  if (url.pathname !== '/') { res.statusCode = 404; res.end('Not found'); return; }
  const page = pages[url.searchParams.get('page') || ''] || pages[''];
  const injected = JSON.stringify(payload[page.data.value]).replace(/</g, '\\u003c');
  const html = fs.readFileSync(path.join(app, page.file), 'utf8')
    .replace('<head>', () => '<head>\n<script>window.' + page.data.key + ' = ' + injected + ';</script>');
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(html);
}).listen(3000, '0.0.0.0', () => console.log('Preview on port 3000'));
