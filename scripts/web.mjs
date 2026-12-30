// Only package static, browser-only builds. Keep the private build unchanged.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
const hub = JSON.parse(readFileSync('dist/hub-manifest.json'))
delete hub.health
writeFileSync('dist/hub-manifest.json', JSON.stringify(hub))
unlinkSync('dist/folio-sync.js')
writeFileSync('dist/_headers', `/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
  Content-Security-Policy: default-src 'self'; connect-src 'self' blob: data:; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'
`)
writeFileSync('dist/_redirects', `https://folio.delulu.dpdns.org/* https://stochasthetic.com/folio/ 302
https://stochasthetic-folio.pages.dev/* https://folio.stochasthetic.com/:splat 302
`)
writeFileSync('dist/robots.txt', 'User-agent: *\nAllow: /\n')
writeFileSync('dist/llms.txt', '# Folio\n\n> Personal finance in your browser. Records stay on this device.\n\n- [Product tour](https://stochasthetic.com/folio/)\n- [Source and setup](https://github.com/stochasthetic/folio)\n')
