// Puts the demo page and the built library into _site, for GitHub Pages.
import { cp, rm } from 'node:fs/promises';

const site = new URL('../_site/', import.meta.url);
await rm(site, { recursive: true, force: true });
await cp(new URL('../dist/index.js', import.meta.url), new URL('index.js', site));
await cp(new URL('demo.html', import.meta.url), new URL('index.html', site));
