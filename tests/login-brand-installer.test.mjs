import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const access = readFileSync(new URL('../public/access.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/access.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const builder = JSON.parse(readFileSync(new URL('../electron-builder.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('login presents horizontal SIFER360 logo, username/email, password and submit only', () => {
  assert.match(access, /sa-brand-logo"><img src="\.\/logo-horizontal-oscuro\.png"/);
  assert.match(access, /<label for="sa-user">Usuario<\/label>/);
  assert.match(access, /id="sa-code" type="password"/);
  assert.match(access, /<span>Iniciar Sesión<\/span>/);
  assert.match(css, /#133960/);
  assert.match(css, /#F47E1D/);
  assert.match(css, /\.sa-field:nth-of-type\(3\) \{ display:none/);
  assert.match(css, /\.sa-remember \{ display:none/);
  assert.match(html, /logo-horizontal-oscuro\.png/);
});

test('Windows distribution includes installable NSIS setup with desktop shortcut and portable EXE', () => {
  const targets = builder.win.target.map(x => x.target);
  assert.ok(targets.includes('portable'));
  assert.ok(targets.includes('nsis'));
  assert.equal(builder.nsis.createDesktopShortcut, true);
  assert.equal(builder.nsis.createStartMenuShortcut, true);
  assert.equal(builder.win.icon, 'public/favicon.ico');
  assert.equal(builder.nsis.installerIcon, 'public/favicon.ico');
  assert.equal(builder.nsis.uninstallerIcon, 'public/favicon.ico');
  assert.equal(builder.nsis.installerHeaderIcon, 'public/favicon.ico');
  assert.match(pkg.scripts['build:exe'], /electron-builder --win nsis portable --config/);
});
