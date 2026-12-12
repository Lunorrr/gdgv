import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeGatewayPath,
  encodeGatewayPath,
  resolveGatewayTarget,
  rewriteCssUrls,
  rewriteHtmlForGateway,
  rewriteJsForGateway,
  rewriteLocationHeader,
  rewriteSetCookieHeader,
  rewriteSrcset,
} from './gatewayRewriter';

test('encodeGatewayPath and decodeGatewayPath round-trip http and https URLs cleanly', () => {
  const urls = [
    'https://discord.com/app',
    'https://www.google.com/search?q=obsidian&igu=1',
    'http://example.com:8080/path/page.html?a=1#sec',
  ];
  for (const url of urls) {
    const encoded = encodeGatewayPath(url);
    assert.ok(encoded.startsWith('/gw/'));
    assert.equal(decodeGatewayPath(encoded), url);
  }
  assert.equal(encodeGatewayPath('javascript:alert(1)'), '');
  assert.equal(decodeGatewayPath('/gw/ftp/example.com/file'), null);
});

test('resolveGatewayTarget handles relative, protocol-relative, and skipped schemes', () => {
  const base = 'https://discord.com/channels/@me';
  assert.equal(
    resolveGatewayTarget('/assets/app.js', base),
    '/gw/https/discord.com/assets/app.js',
  );
  assert.equal(
    resolveGatewayTarget('//cdn.discordapp.com/icons/1.png', base),
    '/gw/https/cdn.discordapp.com/icons/1.png',
  );
  assert.equal(resolveGatewayTarget('data:image/png;base64,abc', base), null);
  assert.equal(resolveGatewayTarget('#anchor', base), null);
  assert.equal(resolveGatewayTarget('/gw/https/discord.com/app', base), null);
});

test('rewriteHtmlForGateway strips CSP/base/SRI, rewrites links/assets/inline scripts, and injects runtime shim', () => {
  const raw = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'self'"><base href="https://discord.com/"><script defer src="/assets/boot.js" integrity="sha384-xyz" nonce="abc"></script><script>if(window.top!==window.self&&window.location.pathname==="/app"){}</script><style>.hero { background: url('/img/bg.png'); }</style></head><body><a href="https://support.discord.com/hc" target="_top">Help</a><img src="/logo.png" srcset="/logo-1x.png 1x, https://cdn.discordapp.com/logo-2x.png 2x"></body></html>`;
  const out = rewriteHtmlForGateway(raw, 'https://discord.com/app');

  assert.ok(!out.includes('Content-Security-Policy'));
  assert.ok(!out.includes('<base '));
  assert.ok(!out.includes('integrity='));
  assert.ok(!out.includes('nonce='));
  assert.ok(out.includes('src="/gw/https/discord.com/assets/boot.js"'));
  assert.ok(out.includes('href="/gw/https/support.discord.com/hc" target="_self"'));
  assert.ok(out.includes("url('/gw/https/discord.com/img/bg.png')"));
  assert.ok(out.includes('/gw/https/discord.com/logo-1x.png 1x'));
  assert.ok(out.includes('/gw/https/cdn.discordapp.com/logo-2x.png 2x'));
  assert.ok(out.includes('data-lux-gw="1"'));
  assert.ok(out.includes('window.WebSocket'));
  assert.ok(out.includes('window.__luxLocation.pathname'));
  assert.ok(out.includes('window.__lux_top!==window.self'));
  assert.ok(out.includes('lux-proxy-dom-ready'));
});

test('rewriteJsForGateway rewrites explicit global location, minified aliases, and origin reads without breaking named objects or assignments', () => {
  const snippet = `
    const path = window.location.pathname;
    const apiBase = location.origin + '/node-webapp/api/importmap';
    const docBase = document.baseURI;
    const local = router.location.pathname;
    const rrPath = e.location.pathname;
    const rrDestructured = n || e.location;
    const optOrigin = window.origin;
    e.location = '/stay-assignment';
    const hookPath = location.pathname;
    if (self.top !== globalThis.parent) { document.location = '/explore'; }
  `;
  const rewritten = rewriteJsForGateway(snippet);
  assert.ok(rewritten.includes('window.__luxLocation.pathname'));
  assert.ok(rewritten.includes('window.__luxLocation.origin'));
  assert.ok(rewritten.includes('window.__luxLocation.href'));
  assert.ok(rewritten.includes('router.location.pathname'));
  assert.ok(rewritten.includes('window.__luxLoc(e).pathname'));
  assert.ok(rewritten.includes('n || window.__luxLoc(e)'));
  assert.ok(rewritten.includes("e.location = '/stay-assignment'"));
  assert.ok(rewritten.includes('const optOrigin = window.__luxLocation.origin;'));
  assert.ok(rewritten.includes('const hookPath = window.__luxLocation.pathname;'));
  assert.ok(rewritten.includes('self.__lux_top !== globalThis.__lux_parent'));
  assert.ok(rewritten.includes('document.__luxLocation = '));
});

test('rewriteCssUrls, rewriteSrcset, rewriteLocationHeader, and rewriteSetCookieHeader transform cleanly', () => {
  const css = `@import "/fonts.css"; body { bg: url('https://cdn.example.com/a.woff2'); }`;
  const rewrittenCss = rewriteCssUrls(css, 'https://example.com/styles/main.css');
  assert.ok(rewrittenCss.includes('@import "/gw/https/example.com/fonts.css"'));
  assert.ok(rewrittenCss.includes('url(\'/gw/https/cdn.example.com/a.woff2\')'));

  assert.equal(
    rewriteSrcset('/a.png 1x, //cdn.example.com/b.png 2x', 'https://example.com/'),
    '/gw/https/example.com/a.png 1x, /gw/https/cdn.example.com/b.png 2x',
  );

  assert.equal(
    rewriteLocationHeader('/login?next=/app', 'https://discord.com/'),
    '/gw/https/discord.com/login?next=/app',
  );

  const cookie = rewriteSetCookieHeader('__cf_bm=abc123; Path=/; Domain=.discord.com; HttpOnly; Secure; SameSite=None');
  assert.ok(!cookie.includes('Domain='));
  assert.ok(!cookie.includes('Secure'));
  assert.ok(cookie.includes('Path=/gw/'));
  assert.ok(cookie.includes('SameSite=Lax'));
});
