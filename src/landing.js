import { escapeXml } from './render.js';

/** Small usage page with a live snippet generator. */
export function landingPage(origin) {
  const o = escapeXml(origin);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>contrib-pulse: a contributions card for your GitHub profile README</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 680px; margin: 40px auto; padding: 0 16px; color: #24292f; }
  input, select { font: inherit; padding: 6px 8px; margin-right: 6px; }
  pre { background: #f6f8fa; padding: 12px; border-radius: 6px; white-space: pre-wrap; word-break: break-all; }
  #preview { margin-top: 16px; min-height: 120px; }
</style>
</head>
<body>
<h1>contrib-pulse</h1>
<p>A compact card for your GitHub profile README: your GitHub contribution stats, or only your contributions to CNCF projects. Type your username, then copy the Markdown.</p>
<form id="f">
  <input id="u" placeholder="github username" required>
  <select id="t"><option>light</option><option>dark</option><option>dim</option><option>transparent</option><option>high-contrast</option></select>
  <select id="e"><option value="github">GitHub stats</option><option value="cncf">CNCF only</option></select>
  <select id="y"><option value="1">last 12 months</option><option value="2">2 years</option><option value="3">3 years</option><option value="5">5 years</option></select>
  <button>Generate</button>
</form>
<pre id="md">![GitHub contributions](${o}/YOUR_USERNAME)</pre>
<div id="preview"></div>
<h2>Options</h2>
<ul>
  <li><code>ecosystem</code>: github (default, all your public contributions) or cncf (CNCF projects only)</li>
  <li><code>theme</code>: light (default), dark, dim, transparent, high-contrast</li>
  <li><code>years</code>: 1 to 5 (default 1)</li>
  <li><code>layout</code>: horizontal (default, 830×150 strip) or vertical (tall card)</li>
  <li><code>identity=true</code>: add avatar and name to the horizontal strip (for use outside your profile)</li>
  <li><code>limit</code>: projects listed in the vertical layout, 1 to 10 (default 5)</li>
  <li><code>accent</code>: hex without #, tints the glow and avatar ring</li>
  <li><code>hide_border=true</code></li>
</ul>
<script>
  document.getElementById('f').addEventListener('submit', (e) => {
    e.preventDefault();
    const u = encodeURIComponent(document.getElementById('u').value.trim());
    const t = document.getElementById('t').value;
    const y = document.getElementById('y').value;
    const eco = document.getElementById('e').value;
    const qs = [t !== 'light' ? 'theme=' + t : '', eco !== 'github' ? 'ecosystem=' + eco : '', y !== '1' ? 'years=' + y : ''].filter(Boolean).join('&');
    const src = '${o}/' + u + (qs ? '?' + qs : '');
    document.getElementById('md').textContent = '![' + (eco === 'cncf' ? 'CNCF' : 'GitHub') + ' contributions](' + src + ')';
    const img = new Image();
    img.src = src;
    img.alt = 'preview';
    document.getElementById('preview').replaceChildren(img);
  });
</script>
<p style="margin-top:32px;font-size:12px;color:#656d76">contrib-pulse is an independent project, not affiliated with or endorsed by GitHub, the CNCF or the Linux Foundation.</p>
</body>
</html>`;
}
