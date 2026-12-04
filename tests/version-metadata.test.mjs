import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('v1.1.16 package, instalador y artefactos Windows usan una versión coherente', async () => {
  const pkg = JSON.parse(await read('../package.json'));
  const builder = JSON.parse(await read('../electron-builder.json'));
  const [buildExe, desktop, validation, releaseNotes, access, releaseWorkflow] = await Promise.all([
    read('../.github/workflows/build-exe.yml'),
    read('../.github/workflows/desktop-verification.yml'),
    read('../.github/workflows/sifer360-104-google-drive-validation.yml'),
    read('../RELEASE_NOTES_1.1.16.md'),
    read('../public/access.js'),
    read('../.github/workflows/release-v1.1.16.yml')
  ]);

  assert.equal(pkg.version, '1.1.16');
  assert.equal(builder.portable.artifactName, 'SIFER360-${version}-Portable.exe');
  assert.equal(builder.nsis.artifactName, 'SIFER360-${version}-Instalador.exe');
  assert.match(buildExe, /sifer360-windows-v\$\{\{ steps\.version\.outputs\.value \}\}/);
  assert.match(buildExe, /SIFER360_GOOGLE_OAUTH_CLIENT_ID/);
  assert.match(desktop, /SIFER360_GOOGLE_OAUTH_CLIENT_ID/);
  assert.match(validation, /SIFER360_GOOGLE_OAUTH_CLIENT_ID/);
  assert.match(releaseNotes, /# SIFER360 LICORERÍA v1\.1\.16/);
  /* La etiqueta visible del login no puede quedar en una versión anterior. */
  assert.match(access, /Versión 1\.1\.14/);
  assert.match(releaseWorkflow, /SIFER360-1\.1\.16-Instalador\.exe/);
  assert.match(releaseWorkflow, /\.release-trigger-v1\.1\.16/);
  assert.doesNotMatch(access, /Versión 1\.0\./);
});

test('v1.1.16 conserva SQLite como autoridad y permite solo respaldos cifrados opcionales', async () => {
  const main = await read('../electron/main.cjs');
  const preload = await read('../electron/preload.cjs');
  const renderer = await read('../public/main.js');
  const backup = await read('../electron/google-drive-backup.cjs');
  const jsonExport = await read('../electron/sqlite-json-export.cjs');

  assert.match(main, /ipcMain.handle\('app:version', \(\) => app.getVersion\(\)\)/);
  assert.match(preload, /appVersion: \(\) => ipcRenderer.invoke\('app:version'\)/);
  assert.match(renderer, /appVersionLabel='v'/);
  assert.match(renderer, /Versión instalada:/);
  assert.match(renderer, /Perfil fiscal editable por etapas/);
  assert.doesNotMatch(renderer, /Parámetros fiscales incompletos: razón social/);
  assert.match(main, /ipcMain.handle\('app:version', \(\) => app.getVersion\(\)\)/);
  assert.match(preload, /appVersion: \(\) => ipcRenderer.invoke\('app:version'\)/);
  assert.match(renderer, /appVersionLabel='v'/);
  assert.match(renderer, /Versión instalada:/);
  assert.match(renderer, /Perfil fiscal editable por etapas/);
  assert.doesNotMatch(renderer, /Parámetros fiscales incompletos: razón social/);
  assert.match(main, /createGoogleDriveBackup/);
  assert.match(main, /backup:run-now/);
  assert.match(main, /backup:list-files/);
  assert.match(main, /backup:download-file/);
  assert.match(main, /backup:save-before-restore/);
  assert.match(main, /backup:import-recovery-key/);
  assert.match(main, /requireAuthSession\(token, true\)/);
  assert.match(main, /networkConfig\.role === 'client'/);
  assert.match(preload, /backupConnectGoogle/);
  assert.match(preload, /backupDownloadFile/);
  assert.match(preload, /backupSaveBeforeRestore/);
  assert.match(preload, /backupImportRecoveryKey/);
  assert.match(renderer, /Respaldo cifrado automático en Google Drive/);
  assert.match(renderer, /Descargar y descifrar/);
  assert.match(renderer, /window\.confirm/);
  assert.match(backup, /AES-256-GCM/);
  assert.match(backup, /code_verifier/);
  assert.match(backup, /importRecoveryKey/);
  assert.match(backup, /downloadBackup/);
  assert.match(jsonExport, /sqlite_master/);
});
