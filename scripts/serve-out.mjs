// Minimal static file server for the exported build (used by Playwright's
// webServer in playwright.config.ts). Usage: node scripts/serve-out.mjs [port]
import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'out');
const port = Number(process.argv[2] ?? 3100);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    let file = normalize(join(root, urlPath));
    if (!file.startsWith(root)) throw new Error('traversal');
    let info = await stat(file).catch(() => null);
    if (info?.isDirectory()) file = join(file, 'index.html');
    else if (!info) {
      // Client-navigation segment requests arrive dot-joined, e.g.
      // /verifications/__next.!KGFwcCk.verifications.__PAGE__.txt, while the
      // export nests them as
      // verifications/__next.!KGFwcCk/verifications/verifications.__PAGE__.txt.
      // Resolve by searching the route directory for the expected basename
      // (the part after "__next.<segment>.").
      const parts = urlPath.split('/').filter(Boolean);
      const last = parts[parts.length - 1] ?? '';
      if (last.startsWith('__next.')) {
        const firstDot = last.indexOf('.', '__next.'.length);
        const suffix = firstDot > 0 ? last.slice(firstDot + 1) : last;
        // Deterministic layout: __next.<seg>/<subSeg>/<rest>.txt on disk,
        // e.g. __next.!KGFwcCk/verifications/__PAGE__.txt.
        if (firstDot > 0) {
          const seg = last.slice('__next.'.length, firstDot);
          const tailDot = suffix.indexOf('.');
          if (tailDot > 0) {
            const candidate = join(
              root,
              ...parts.slice(0, -1),
              `__next.${seg}`,
              suffix.slice(0, tailDot),
              suffix.slice(tailDot + 1),
            );
            const candidateInfo = await stat(candidate).catch(() => null);
            if (candidateInfo?.isFile()) {
              file = candidate;
              info = candidateInfo;
            }
          }
        }
        // Fallback: search the route directory by progressively shorter suffixes.
        const wanted = new Set([suffix, last]);
        let remaining = suffix;
        while (remaining.includes('.')) {
          remaining = remaining.slice(remaining.indexOf('.') + 1);
          wanted.add(remaining);
        }
        const baseDir = parts.length > 1 ? join(root, parts[0]) : root;
        const stack = [baseDir];
        while (stack.length > 0 && !info) {
          const dir = stack.pop();
          const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
          for (const entry of entries) {
            const full = join(dir, entry.name);
            if (entry.isDirectory()) stack.push(full);
            else if (wanted.has(entry.name)) {
              file = full;
              info = await stat(full).catch(() => null);
              break;
            }
          }
        }
      }
    }
    if (!info) {
      const html = `${file.endsWith('/') ? file.slice(0, -1) : file}.html`;
      const htmlInfo = await stat(html).catch(() => null);
      if (htmlInfo) file = html;
      else file = join(root, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Serving out/ on http://127.0.0.1:${port}`));
