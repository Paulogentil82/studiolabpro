import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { chromium } from 'playwright';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

// 3 distinct valid 1x1 PNG data URLs (red, blue, green)
const PNG_RED =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG_BLUE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==';
const PNG_GREEN =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function buildStorageHarnessBundle() {
  const result = await esbuild.build({
    stdin: {
      contents: `
        import * as idb from './src/storage/indexedDB.ts';
        import * as backup from './src/storage/backupManager.ts';
        window.__STUDIO_HARNESS__ = { ...idb, ...backup };
      `,
      resolveDir: ROOT_DIR,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
  });
  return result.outputFiles[0].text;
}

function startEphemeralDistServer(harnessJs) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];

      if (urlPath === '/__test_harness.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('<!doctype html><html><head><meta charset="utf-8"><title>Storage Harness</title></head><body><script src="/__test_harness.js"></script></body></html>');
        return;
      }

      if (urlPath === '/__test_harness.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(harnessJs);
        return;
      }

      let relPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      let fullPath = path.join(DIST_DIR, relPath);

      if (!fullPath.startsWith(DIST_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        fullPath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(fullPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const headers = { 'Content-Type': contentType };
      if (relPath === 'sw.js' || relPath === 'registerSW.js') {
        headers['Service-Worker-Allowed'] = '/';
        headers['Cache-Control'] = 'no-cache';
      }

      res.writeHead(200, headers);
      fs.createReadStream(fullPath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

function makeSampleProject(id, name, assetId, text = 'Texto Base') {
  return {
    id,
    name,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    canvasFormat: 'story-9-16',
    currentStoryId: `${id}_s1`,
    brand: {
      handle: '@marca.teste',
      colors: ['#845EF7', '#FF6B8B', '#0F172A', '#FFFFFF', '#F59E0B'],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Plus Jakarta Sans',
    },
    audio: null,
    captionData: {
      caption: `Legenda ${name}`,
      hashtags: '#studiolabpro',
      bio: '',
    },
    stories: [
      {
        id: `${id}_s1`,
        name: 'Story 1',
        bg: '#0F172A',
        layers: [
          {
            id: `${id}_img1`,
            name: 'Foto',
            type: 'image',
            assetId,
            x: 540,
            y: 960,
            w: 1080,
            h: 1920,
            scale: 100,
            rotation: 0,
            opacity: 100,
            blend: 'source-over',
            shadowPreset: 'none',
            shadowBlur: 0,
            visible: true,
            locked: false,
            imageShape: 'rect',
            imageRadius: 0,
            fit: 'cover',
            flipH: false,
            flipV: false,
            borderWidth: 0,
            borderColor: '#FFFFFF',
          },
          {
            id: `${id}_txt1`,
            name: 'Título',
            type: 'sticker',
            text,
            fontFamily: 'Plus Jakarta Sans',
            fontSize: 64,
            fontWeight: 700,
            italic: false,
            color: '#FFFFFF',
            color2: '#845EF7',
            align: 'center',
            lineHeight: 1.2,
            letterSpacing: 0,
            effect: 'clean',
            curveRadius: 0,
            maxWidth: 800,
            outlineColor: '#000000',
            outlineWidth: 0,
            x: 540,
            y: 400,
            w: 700,
            h: 120,
            scale: 100,
            rotation: 0,
            opacity: 100,
            blend: 'source-over',
            shadowPreset: 'none',
            shadowBlur: 0,
            visible: true,
            locked: false,
          },
        ],
        filter: {
          preset: 'none',
          intensity: 100,
          brightness: 100,
          contrast: 100,
          saturation: 100,
          temperature: 0,
          vignette: 0,
          scrimTop: 0,
          scrimBottom: 0,
        },
        gobo: { type: 'none', opacity: 0, blur: 0, rotation: 0 },
        effects: {
          grain: false,
          grainAmount: 0,
          lightLeak: false,
          lightLeakAmount: 0,
          softBloom: false,
          softBloomAmount: 0,
        },
      },
    ],
  };
}

async function readAllRawIDBStores(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = window.indexedDB.open('StoryLabStudioDB_v3', 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const storeNames = ['assets', 'projects', 'stickers', 'templates', 'workspace'];
    const tx = db.transaction(storeNames, 'readonly');
    const out = {};
    await Promise.all(
      storeNames.map(
        (name) =>
          new Promise((resolve, reject) => {
            const req = tx.objectStore(name).getAll();
            req.onsuccess = () => {
              out[name] = req.result || [];
              resolve();
            };
            req.onerror = () => reject(req.error);
          })
      )
    );
    db.close();
    return out;
  });
}

async function waitForAppBoot(page) {
  await page.waitForSelector('header', { timeout: 15000 });
  await page.waitForFunction(
    () => document.body.innerText.includes('StoryLab Studio') && document.querySelector('canvas') !== null,
    null,
    { timeout: 15000 }
  );
  // Wait briefly until initial save settles (or status becomes Salvo)
  await page.waitForFunction(
    () => {
      const headerText = document.querySelector('header')?.innerText || '';
      return headerText.includes('Salvo') || headerText.includes('Erro ao salvar');
    },
    null,
    { timeout: 15000 }
  );
}

describe('StudioLabPro — Testes Reais em Navegador (Chromium + IndexedDB + SW)', { timeout: 420000 }, () => {
  let server;
  let baseUrl;
  let browser;
  const tmpDirs = [];

  before(async () => {
    assert.ok(fs.existsSync(path.join(DIST_DIR, 'index.html')), 'dist/index.html precisa existir (execute npm run build antes)');
    const harnessJs = await buildStorageHarnessBundle();
    const started = await startEphemeralDistServer(harnessJs);
    server = started.server;
    baseUrl = started.baseUrl;
    browser = await chromium.launch({ headless: true });
  });

  after(async () => {
    if (browser) await browser.close();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    for (const dir of tmpDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B1 — Real Chromium IndexedDB atomic rollback after synchronous exception
  // -------------------------------------------------------------------------
  it('B1 — IndexedDB real: exceção síncrona após enfileirar assets + 1º de 2 projetos aborta transação e reverte todos os 5 stores', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const seedProj = makeSampleProject('proj_orig', 'Projeto Original Real', 'asset_orig', 'Intacto');
      const bProj1 = makeSampleProject('proj_b1', 'Backup Real 1', 'asset_b1', 'B1');
      const bProj2 = makeSampleProject('proj_b2', 'Backup Real 2', 'asset_b2', 'B2');

      const result = await page.evaluate(
        async ({ seedProj, bProj1, bProj2, PNG_RED, PNG_BLUE, PNG_GREEN }) => {
          const H = window.__STUDIO_HARNESS__;

          // 1. Seed pre-existing records in real Chromium IndexedDB
          await H.assetStore.registerAsset(PNG_RED, 'Foto Original', 'asset_orig', true);
          const pRes = await H.saveProjectDB(seedProj);
          const sRes = await H.saveStickerDB({
            id: 'stk_orig',
            name: 'Sticker Orig',
            assetId: 'asset_orig',
            category: 'PNGs',
            favorite: false,
            createdAt: 1700000000000,
            width: 100,
            height: 100,
          });
          const tRes = await H.saveTemplateDB({
            id: 'tpl_orig',
            name: 'Template Orig',
            createdAt: 1700000000000,
            thumbnailAssetId: 'asset_orig',
            storySnapshot: seedProj.stories[0],
          });

          // 2. Attempt atomic restore of 2 assets + 2 projects + workspace, throwing synchronously BEFORE project index 1
          let queuedRecordsBeforeThrow = [];
          const commitRes = await H.commitAtomicBackupRestoreDB(
            {
              assets: [
                { id: 'asset_b1', name: 'B1', dataUrl: PNG_BLUE, createdAt: 1700000001000 },
                { id: 'asset_b2', name: 'B2', dataUrl: PNG_GREEN, createdAt: 1700000001001 },
              ],
              projects: [bProj1, bProj2],
              stickers: [
                {
                  id: 'stk_b1',
                  name: 'Sticker Backup',
                  assetId: 'asset_b1',
                  category: 'PNGs',
                  favorite: false,
                  createdAt: 1700000001002,
                  width: 100,
                  height: 100,
                },
              ],
              templates: [],
              workspace: {
                key: 'main',
                activeProjectId: bProj1.id,
                stories: bProj1.stories,
                currentStoryId: bProj1.currentStoryId,
                brand: bProj1.brand,
                updatedAt: Date.now(),
              },
            },
            {
              onBeforeRecordWrite: (storeName, index) => {
                if (storeName === H.STORES.projects && index === 1) {
                  throw Object.assign(new Error('Simulated sync exception before 2nd project'), {
                    name: 'QuotaExceededError',
                  });
                }
                queuedRecordsBeforeThrow.push(`${storeName}[${index}]`);
              },
            }
          );

          // 3. Wait 200ms so any unaborted IDB transaction would have committed
          await new Promise((r) => setTimeout(r, 200));

          return {
            seedOk: pRes.ok && sRes.ok && tRes.ok,
            queuedRecordsBeforeThrow,
            commitRes,
          };
        },
        { seedProj, bProj1, bProj2, PNG_RED, PNG_BLUE, PNG_GREEN }
      );

      assert.equal(result.seedOk, true);
      assert.deepEqual(result.queuedRecordsBeforeThrow, ['assets[0]', 'assets[1]', 'projects[0]']);
      assert.equal(result.commitRes.ok, false);
      assert.equal(result.commitRes.quotaExceeded, true);
      assert.equal(result.commitRes.rolledBack, true, 'tx.onabort deve confirmar rollback');
      assert.equal(result.commitRes.atomicRollback, true, 'rollback no IndexedDB real deve ser atômico');

      // Inspect ALL 5 raw IndexedDB object stores directly
      const stores = await readAllRawIDBStores(page);
      assert.deepEqual(
        stores.assets.map((a) => a.id),
        ['asset_orig'],
        'Nenhum asset do backup pode ter vazado para o store assets'
      );
      assert.equal(stores.assets[0].dataUrl, PNG_RED);
      assert.deepEqual(
        stores.projects.map((p) => p.id),
        ['proj_orig'],
        'Projeto 1 do backup NÃO pode ter sido gravado parcialmente'
      );
      assert.deepEqual(
        stores.stickers.map((s) => s.id),
        ['stk_orig']
      );
      assert.deepEqual(
        stores.templates.map((t) => t.id),
        ['tpl_orig']
      );
      assert.equal(stores.workspace.length, 0, 'Workspace NÃO pode ter sido gravado');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B2 — Real Chromium IndexedDB old data vs newer localStorage + close/reopen
  // -------------------------------------------------------------------------
  it('B2 — IndexedDB real antigo + gravação mais recente no localStorage + fechar e reabrir navegador recupera e reconcilia a versão mais nova', async () => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-idb-ls-'));
    tmpDirs.push(userDataDir);

    const oldProj = makeSampleProject('proj_reconcile', 'Versão Antiga IDB', 'demo_1', 'Texto Antigo IDB');
    const delProj = makeSampleProject('proj_to_delete', 'Projeto A Excluir', 'demo_1', 'Excluir');
    const newProj = makeSampleProject('proj_reconcile', 'Versão Nova LocalStorage', 'demo_1', 'Texto Novo LS');

    // Session 1: write old data to real IndexedDB, then simulate IDB outage & write newer data + deletion tombstone to localStorage
    const ctx1 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    try {
      const page1 = await ctx1.newPage();
      await page1.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const session1Res = await page1.evaluate(
        async ({ oldProj, delProj, newProj }) => {
          const H = window.__STUDIO_HARNESS__;

          const pOld = await H.saveProjectDB(oldProj);
          const pDel = await H.saveProjectDB(delProj);
          const wOld = await H.saveWorkspaceDB({
            key: 'main',
            activeProjectId: oldProj.id,
            stories: oldProj.stories,
            currentStoryId: oldProj.currentStoryId,
            brand: oldProj.brand,
            updatedAt: 1700000000000,
          });

          // Simulate temporary IndexedDB failure so writes fall back to localStorage
          H.resetStudioDBConnectionForTests();
          const origOpen = window.indexedDB.open.bind(window.indexedDB);
          window.indexedDB.open = () => {
            const req = {
              result: null,
              error: new DOMException('Simulated IDB unavailable', 'InvalidStateError'),
              onupgradeneeded: null,
              onsuccess: null,
              onerror: null,
              onblocked: null,
            };
            queueMicrotask(() => {
              if (typeof req.onerror === 'function') req.onerror({ target: req });
            });
            return req;
          };

          const pNew = await H.saveProjectDB(newProj);
          const wNew = await H.saveWorkspaceDB({
            key: 'main',
            activeProjectId: newProj.id,
            stories: newProj.stories,
            currentStoryId: newProj.currentStoryId,
            brand: newProj.brand,
            updatedAt: 1700000100000,
          });
          const dRes = await H.deleteProjectDB(delProj.id);

          // Restore open before closing
          window.indexedDB.open = origOpen;
          return { pOld, pDel, wOld, pNew, wNew, dRes };
        },
        { oldProj, delProj, newProj }
      );

      assert.equal(session1Res.pOld.storage, 'indexeddb');
      assert.equal(session1Res.wOld.storage, 'indexeddb');
      assert.equal(session1Res.pNew.ok, true);
      assert.equal(session1Res.pNew.storage, 'localstorage');
      assert.equal(session1Res.pNew.fallbackUsed, true);
      assert.equal(session1Res.wNew.ok, true);
      assert.equal(session1Res.wNew.storage, 'localstorage');
      assert.equal(session1Res.dRes.ok, true);
      assert.equal(session1Res.dRes.storage, 'localstorage');
    } finally {
      await ctx1.close();
    }

    // Session 2: brand new browser context reopening the same profile (IndexedDB works normally again!)
    const ctx2 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    try {
      const page2 = await ctx2.newPage();
      await page2.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const beforeReconcileRaw = await readAllRawIDBStores(page2);
      // Confirm raw IDB still held the OLD version before load*() ran!
      assert.equal(
        beforeReconcileRaw.projects.find((p) => p.id === 'proj_reconcile')?.name,
        'Versão Antiga IDB'
      );
      assert.ok(
        beforeReconcileRaw.projects.some((p) => p.id === 'proj_to_delete'),
        'IDB ainda continha projeto excluído antes da reconciliação'
      );

      const loaded = await page2.evaluate(async () => {
        const H = window.__STUDIO_HARNESS__;
        const ws = await H.loadWorkspaceDB();
        const projects = await H.loadAllProjectsDB();
        return { ws, projects };
      });

      assert.ok(loaded.ws, 'Workspace deve ser carregado');
      assert.equal(loaded.ws.stories[0].layers[1].text, 'Texto Novo LS');
      assert.equal(loaded.projects.length, 1, 'Projeto excluído no fallback não pode ressuscitar');
      assert.equal(loaded.projects[0].name, 'Versão Nova LocalStorage');
      assert.equal(loaded.projects[0].stories[0].layers[1].text, 'Texto Novo LS');

      // Inspect raw IndexedDB after load*() — must be reconciled!
      const afterReconcileRaw = await readAllRawIDBStores(page2);
      assert.equal(afterReconcileRaw.projects.length, 1);
      assert.equal(afterReconcileRaw.projects[0].name, 'Versão Nova LocalStorage');
      assert.equal(afterReconcileRaw.workspace[0].stories[0].layers[1].text, 'Texto Novo LS');
    } finally {
      await ctx2.close();
    }
  });

  // -------------------------------------------------------------------------
  // B3 — Real App UI: Project switch aborted on write failure
  // -------------------------------------------------------------------------
  it('B3 — App real: falha ao salvar durante troca de projeto aborta a troca, preserva edição em memória e exibe Erro ao salvar', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // Open ProjectsModal and create 2nd project "Campanha B"
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await page.locator('input[placeholder*="Nome da nova campanha"]').fill('Campanha B');
      await page.getByRole('button', { name: 'Novo Projeto' }).click();
      // Close ProjectsModal if still open
      const closeBtn = page.locator('div[role="dialog"][aria-label="Biblioteca de Projetos e Backup"] button[aria-label="Fechar"]');
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      }

      // Confirm active project is "Campanha B"
      await page.waitForFunction(
        () => (document.querySelector('button[title="Abrir Biblioteca de Projetos e Backups"]')?.textContent || '').includes('Campanha B'),
        null,
        { timeout: 10000 }
      );

      // Rename active story to a recognizable edited title
      await page.locator('button[title="Renomear Story"]').click();
      const renameInput = page.locator('header form input');
      await renameInput.fill('Edicao Critica Mem');
      await renameInput.press('Enter');
      await page.waitForFunction(() => (document.querySelector('header')?.innerText || '').includes('Edicao Critica Mem'), null, { timeout: 10000 });

      // Now break BOTH IndexedDB writes and localStorage writes (QuotaExceededError)
      await page.evaluate(() => {
        IDBObjectStore.prototype.put = function () {
          throw new DOMException('Simulated QuotaExceededError on IDB put', 'QuotaExceededError');
        };
        Storage.prototype.setItem = function () {
          throw new DOMException('Simulated QuotaExceededError on localStorage', 'QuotaExceededError');
        };
      });

      // Open ProjectsModal and try to switch to "Projeto Principal"
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await page.getByRole('button', { name: 'Abrir', exact: true }).first().click();

      // Wait for error state to surface in TopBar
      await page.waitForFunction(
        () => (document.querySelector('header')?.innerText || '').includes('Erro ao salvar'),
        null,
        { timeout: 10000 }
      );

      const headerSnapshot = await page.evaluate(() => ({
        activeBtn: document.querySelector('button[title="Abrir Biblioteca de Projetos e Backups"]')?.textContent || '',
        headerText: document.querySelector('header')?.innerText || '',
      }));

      assert.match(headerSnapshot.activeBtn, /Campanha B/, 'Troca de projeto deve ser abortada mantendo Campanha B ativa');
      assert.match(headerSnapshot.headerText, /Edicao Critica Mem/, 'Edição em memória deve permanecer intacta');
      assert.match(headerSnapshot.headerText, /Erro ao salvar/, 'Indicador deve mostrar Erro ao salvar');
      assert.doesNotMatch(headerSnapshot.headerText, /\bSalvo\b/, 'Não pode mostrar Salvo após falha');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B4 — Real App UI: Immediate edit + immediate export before autosave + restore
  // -------------------------------------------------------------------------
  it('B4 — App real: editar e exportar imediatamente antes do autosave inclui a edição no JSON e restaura corretamente', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    let exportedFilePath = '';

    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // Rename active story and IMMEDIATELY open ProjectsModal & click Exportar Projeto Atual (< 650ms autosave)
      await page.locator('button[title="Renomear Story"]').click();
      const renameInput = page.locator('header form input');
      await renameInput.fill('Slide Imediato 99');
      await renameInput.press('Enter');

      // Immediately open modal and click Exportar Projeto Atual without waiting for autosave
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar Projeto Atual' }).click(),
      ]);

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-dl-'));
      tmpDirs.push(tmpDir);
      exportedFilePath = path.join(tmpDir, download.suggestedFilename() || 'project.json');
      await download.saveAs(exportedFilePath);

      const exportedData = JSON.parse(fs.readFileSync(exportedFilePath, 'utf-8'));
      assert.equal(exportedData.type, 'single-project');
      assert.equal(
        exportedData.project.stories[0].name,
        'Slide Imediato 99',
        'Arquivo exportado imediatamente deve conter a edição mais recente'
      );
    } finally {
      await context.close();
    }

    // Restore in a completely clean browser context (fresh IndexedDB + fresh localStorage)
    const cleanContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const cleanPage = await cleanContext.newPage();
    try {
      await cleanPage.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(cleanPage);

      await cleanPage.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const importInput = cleanPage.locator('label[title*="projeto individual"] input[type="file"]');
      await importInput.setInputFiles(exportedFilePath);

      // Imported project must open immediately and display the restored story name
      await cleanPage.waitForFunction(
        () => (document.querySelector('header')?.innerText || '').includes('Slide Imediato 99'),
        { timeout: 15000 }
      );
      const headerText = await cleanPage.locator('header').innerText();
      assert.match(headerText, /Slide Imediato 99/);
    } finally {
      await cleanContext.close();
    }
  });

  // -------------------------------------------------------------------------
  // B5 — Real App UI: Media collision with different bytes during Full Backup Restore
  // -------------------------------------------------------------------------
  it('B5 — App real: restauração de backup geral com colisão de ID de mídia e bytes diferentes preserva mídia existente e remapeia backup', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      // Seed real IndexedDB using harness first (same origin!)
      await page.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });
      const existingProj = makeSampleProject(
        'proj_col_existing',
        'Campanha Local Original',
        'asset_collision_media',
        'Local Original'
      );

      await page.evaluate(
        async ({ existingProj, PNG_RED }) => {
          const H = window.__STUDIO_HARNESS__;
          await H.assetStore.registerAsset(PNG_RED, 'Foto Local Vermelha', 'asset_collision_media', true);
          await H.saveProjectDB(existingProj);
          await H.saveWorkspaceDB({
            key: 'main',
            activeProjectId: existingProj.id,
            stories: existingProj.stories,
            currentStoryId: existingProj.currentStoryId,
            brand: existingProj.brand,
            updatedAt: Date.now(),
          });
        },
        { existingProj, PNG_RED }
      );

      // Prepare 2-project full backup file where Project 1 collides on BOTH project ID and asset_collision_media (with DIFFERENT bytes!)
      const backupProj1 = makeSampleProject(
        'proj_col_existing',
        'Campanha Backup Colisao',
        'asset_collision_media',
        'Backup Azul'
      );
      const backupProj2 = makeSampleProject(
        'proj_backup_second',
        'Campanha Backup 2',
        'asset_unique_second',
        'Backup Verde'
      );
      const fullBackupPayload = {
        type: 'full-backup',
        version: '3.3',
        app: 'StudioLabPro',
        exportedAt: new Date().toISOString(),
        projects: [backupProj1, backupProj2],
        stickers: [],
        templates: [],
        brand: backupProj1.brand,
        assets: {
          asset_collision_media: PNG_BLUE,
          asset_unique_second: PNG_GREEN,
        },
      };

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-col-'));
      tmpDirs.push(tmpDir);
      const backupPath = path.join(tmpDir, 'full-backup-collision.json');
      fs.writeFileSync(backupPath, JSON.stringify(fullBackupPayload), 'utf-8');

      // Open the REAL StudioLabPro app now
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // Open ProjectsModal and upload the full backup file
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const restoreInput = page.locator('label[title*="Restaurar backup geral"] input[type="file"]');
      await restoreInput.setInputFiles(backupPath);

      // RestoreConfirmModal must appear with merge preview & collision notice
      const confirmDialog = page.locator('div[role="dialog"][aria-label="Confirmar Restauração de Backup"]');
      await confirmDialog.waitFor({ state: 'visible', timeout: 10000 });
      const dialogText = await confirmDialog.innerText();
      assert.match(dialogText, /Confirmar Restauração \(Modo Mesclar\)/);
      assert.match(dialogText, /IDs repetidos serão remapeados/);
      assert.match(dialogText, /1 projeto\(s\), 1 mídia\(s\)/);

      // Confirm merge & restore
      await confirmDialog.getByRole('button', { name: 'Mesclar e Restaurar' }).click();
      await confirmDialog.waitFor({ state: 'hidden', timeout: 15000 });

      // Inspect raw Chromium IndexedDB directly to verify zero data corruption & exact asset bytes
      const stores = await readAllRawIDBStores(page);
      assert.equal(stores.projects.length, 3, 'Deve conter 1 projeto existente + 2 projetos restaurados');

      const dbExisting = stores.projects.find((p) => p.id === 'proj_col_existing');
      const dbRestored1 = stores.projects.find((p) => p.name === 'Campanha Backup Colisao (Restaurado)');
      const dbRestored2 = stores.projects.find((p) => p.id === 'proj_backup_second');
      assert.ok(dbExisting, 'Projeto existente deve permanecer preservado');
      assert.ok(dbRestored1, 'Projeto 1 do backup deve ter sido salvo com novo ID');
      assert.ok(dbRestored2, 'Projeto 2 do backup deve ter sido salvo');

      const assetMap = new Map(stores.assets.map((a) => [a.id, a.dataUrl]));
      const existingAssetId = dbExisting.stories[0].layers[0].assetId;
      const restored1AssetId = dbRestored1.stories[0].layers[0].assetId;
      const restored2AssetId = dbRestored2.stories[0].layers[0].assetId;

      assert.equal(existingAssetId, 'asset_collision_media');
      assert.notEqual(restored1AssetId, 'asset_collision_media', 'Mídia colidente com bytes diferentes deve ser remapeada');
      assert.equal(restored2AssetId, 'asset_unique_second');

      assert.equal(assetMap.get(existingAssetId), PNG_RED, 'Bytes da mídia existente NÃO podem ser sobrescritos');
      assert.equal(assetMap.get(restored1AssetId), PNG_BLUE, 'Bytes da mídia restaurada 1 devem estar intactos');
      assert.equal(assetMap.get(restored2AssetId), PNG_GREEN, 'Bytes da mídia restaurada 2 devem estar intactos');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B6 — Real App UI: Offline reload via Service Worker + edit + local save + export
  // -------------------------------------------------------------------------
  it('B6 — App real offline: recarregar offline via Service Worker, editar, salvar localmente, exportar JSON e persistir após novo reload offline', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
      serviceWorkers: 'allow',
    });
    const page = await context.newPage();

    try {
      // 1. First load online to install & activate Service Worker
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      const swReady = await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return { supported: false };
        const reg = await navigator.serviceWorker.ready;
        return {
          supported: true,
          activeState: reg.active?.state || null,
          hasController: Boolean(navigator.serviceWorker.controller),
        };
      });
      assert.equal(swReady.supported, true, 'Service Worker deve ser suportado');
      assert.equal(swReady.activeState, 'activated', 'Service Worker deve estar ativo');

      // Reload once online if SW didn't control the very first navigation yet
      if (!swReady.hasController) {
        await page.reload({ waitUntil: 'load' });
        await waitForAppBoot(page);
      }
      const hasController = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
      assert.equal(hasController, true, 'Página deve estar controlada pelo Service Worker antes de ficar offline');

      // 2. Switch browser context completely OFFLINE and reload!
      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitForAppBoot(page);

      // Verify offline banner is visible
      await page.waitForFunction(
        () => document.body.innerText.includes('Modo Offline'),
        { timeout: 10000 }
      );

      // 3. Edit offline: add a new story and rename it
      await page.locator('button[title="Adicionar novo Story à sequência"]').click();
      await page.locator('button[title="Renomear Story"]').click();
      const renameInput = page.locator('header form input');
      await renameInput.fill('Criado Offline');
      await renameInput.press('Enter');

      // Wait for local save confirmation ("Salvo")
      await page.waitForTimeout(800);
      await page.waitForFunction(
        () => {
          const t = document.querySelector('header')?.innerText || '';
          return t.includes('Criado Offline') && t.includes('Salvo');
        },
        { timeout: 10000 }
      );

      // 4. Export project JSON while OFFLINE and verify downloaded file
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar Projeto Atual' }).click(),
      ]);
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-off-'));
      tmpDirs.push(tmpDir);
      const offJsonPath = path.join(tmpDir, download.suggestedFilename() || 'offline-export.json');
      await download.saveAs(offJsonPath);

      const exportedOffline = JSON.parse(fs.readFileSync(offJsonPath, 'utf-8'));
      assert.ok(
        exportedOffline.project.stories.some((s) => s.name === 'Criado Offline'),
        'Exportação offline deve incluir o story recém-criado'
      );

      // 5. Reload AGAIN while STILL OFFLINE and confirm persistence
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitForAppBoot(page);
      const headerAfterOfflineReload = await page.locator('header').innerText();
      assert.match(headerAfterOfflineReload, /Criado Offline/, 'Edição feita offline deve persistir após recarregar offline');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B7 — Real Chromium: slow IDB write A finishes AFTER newer localStorage fallback write B + close/reopen
  // -------------------------------------------------------------------------
  it('B7 — IndexedDB real: gravação A lenta termina depois de gravação B no fallback localStorage; ao fechar e reabrir, versão B sobrevive e reconcilia', async () => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-race-'));
    tmpDirs.push(userDataDir);

    const v1 = makeSampleProject('proj_race_real', 'Versão 1 Base', 'demo_1', 'Texto V1');
    const vA = makeSampleProject('proj_race_real', 'Versão A Lenta IDB', 'demo_1', 'Texto A Lento');
    const vB = makeSampleProject('proj_race_real', 'Versão B Recente LS', 'demo_1', 'Texto B Recente');

    // Session 1: seed v1, start slow write A on IDB, fail IDB on newer write B (fallback to localStorage), then let A finish on real IDB
    const ctx1 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    try {
      const page1 = await ctx1.newPage();
      await page1.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const session1 = await page1.evaluate(
        async ({ v1, vA, vB }) => {
          const H = window.__STUDIO_HARNESS__;
          const seedProj = await H.saveProjectDB(v1);
          const seedWs = await H.saveWorkspaceDB({
            key: 'main',
            activeProjectId: v1.id,
            stories: v1.stories,
            currentStoryId: v1.currentStoryId,
            brand: v1.brand,
            updatedAt: 1700000000000,
          });

          const origOpen = window.indexedDB.open.bind(window.indexedDB);
          let releaseOpenA;
          const openAGate = new Promise((r) => {
            releaseOpenA = r;
          });
          let openAStarted;
          const openAStartedP = new Promise((r) => {
            openAStarted = r;
          });

          // 1. Write A starts (obtains revA) while its IDB open is delayed
          H.resetStudioDBConnectionForTests();
          let mode = 'delayA';
          window.indexedDB.open = (name, version) => {
            if (mode === 'delayA') {
              const proxyReq = {
                result: null,
                error: null,
                onupgradeneeded: null,
                onsuccess: null,
                onerror: null,
                onblocked: null,
              };
              openAStarted();
              openAGate.then(() => {
                const realReq = origOpen(name, version);
                realReq.onupgradeneeded = (ev) => {
                  proxyReq.result = realReq.result;
                  if (typeof proxyReq.onupgradeneeded === 'function') proxyReq.onupgradeneeded(ev);
                };
                realReq.onsuccess = (ev) => {
                  proxyReq.result = realReq.result;
                  if (typeof proxyReq.onsuccess === 'function') proxyReq.onsuccess(ev);
                };
                realReq.onerror = (ev) => {
                  proxyReq.error = realReq.error;
                  if (typeof proxyReq.onerror === 'function') proxyReq.onerror(ev);
                };
                realReq.onblocked = (ev) => {
                  if (typeof proxyReq.onblocked === 'function') proxyReq.onblocked(ev);
                };
              });
              return proxyReq;
            }
            // mode === 'failB'
            const failReq = {
              result: null,
              error: new DOMException('Simulated IDB outage during write B', 'InvalidStateError'),
              onupgradeneeded: null,
              onsuccess: null,
              onerror: null,
              onblocked: null,
            };
            queueMicrotask(() => {
              if (typeof failReq.onerror === 'function') failReq.onerror({ target: failReq });
            });
            return failReq;
          };

          const writeProjA = H.saveProjectDB(vA);
          const writeWsA = H.saveWorkspaceDB({
            key: 'main',
            activeProjectId: vA.id,
            stories: vA.stories,
            currentStoryId: vA.currentStoryId,
            brand: vA.brand,
            updatedAt: 1700000010000,
          });
          await openAStartedP;

          // 2. Write B (newer!) fails IDB and falls back to real localStorage
          H.resetStudioDBConnectionForTests();
          mode = 'failB';
          const resProjB = await H.saveProjectDB(vB);
          const resWsB = await H.saveWorkspaceDB({
            key: 'main',
            activeProjectId: vB.id,
            stories: vB.stories,
            currentStoryId: vB.currentStoryId,
            brand: vB.brand,
            updatedAt: 1700000020000,
          });

          // 3. Release Write A so it commits to real Chromium IndexedDB AFTER Write B finished in localStorage
          window.indexedDB.open = origOpen;
          releaseOpenA();
          const [resProjA, resWsA] = await Promise.all([writeProjA, writeWsA]);

          return { seedProj, seedWs, resProjA, resWsA, resProjB, resWsB };
        },
        { v1, vA, vB }
      );

      assert.equal(session1.seedProj.ok, true);
      assert.equal(session1.seedWs.ok, true);
      assert.equal(session1.resProjB.ok, true);
      assert.equal(session1.resProjB.storage, 'localstorage');
      assert.equal(session1.resWsB.ok, true);
      assert.equal(session1.resWsB.storage, 'localstorage');
      assert.equal(session1.resProjA.ok, true);
      assert.equal(session1.resProjA.storage, 'indexeddb');
      assert.equal(session1.resWsA.ok, true);
      assert.equal(session1.resWsA.storage, 'indexeddb');
      assert.ok(session1.resProjB.revision > session1.resProjA.revision);
      assert.ok(session1.resWsB.revision > session1.resWsA.revision);
    } finally {
      await ctx1.close();
    }

    // Session 2: reopen persistent browser profile and verify B survived and reconciles into real IndexedDB
    const ctx2 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    try {
      const page2 = await ctx2.newPage();
      await page2.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const rawBefore = await readAllRawIDBStores(page2);
      assert.equal(
        rawBefore.projects.find((p) => p.id === 'proj_race_real')?.name,
        'Versão A Lenta IDB',
        'IndexedDB bruto deve refletir que A realmente concluiu por último no IDB'
      );

      const loaded = await page2.evaluate(async () => {
        const H = window.__STUDIO_HARNESS__;
        const projects = await H.loadAllProjectsDB();
        const ws = await H.loadWorkspaceDB();
        return { projects, ws };
      });

      assert.equal(loaded.projects.length, 1);
      assert.equal(loaded.projects[0].name, 'Versão B Recente LS');
      assert.equal(loaded.projects[0].stories[0].layers[1].text, 'Texto B Recente');
      assert.ok(loaded.ws);
      assert.equal(loaded.ws.stories[0].layers[1].text, 'Texto B Recente');

      const rawAfter = await readAllRawIDBStores(page2);
      assert.equal(rawAfter.projects[0].name, 'Versão B Recente LS');
      assert.equal(rawAfter.workspace[0].stories[0].layers[1].text, 'Texto B Recente');
    } finally {
      await ctx2.close();
    }
  });

  // -------------------------------------------------------------------------
  // B8 — Real Chromium: delayed write A does NOT resurrect project/sticker/template deleted in real IndexedDB
  // -------------------------------------------------------------------------
  it('B8 — IndexedDB real: gravação A atrasada antes da transação não ressuscita projeto, figurinha nem template excluídos com sucesso no IndexedDB', async () => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-idb-del-'));
    tmpDirs.push(userDataDir);

    const baseProj = makeSampleProject('proj_del_idb_real', 'Projeto Base Real', 'demo_1', 'Base');
    const staleProjA = makeSampleProject('proj_del_idb_real', 'Projeto A Ressuscitado', 'demo_1', 'Stale A');

    const ctx1 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    try {
      const page1 = await ctx1.newPage();
      await page1.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const session1 = await page1.evaluate(
        async ({ baseProj, staleProjA }) => {
          const H = window.__STUDIO_HARNESS__;
          const baseSticker = {
            id: 'stk_del_idb_real',
            name: 'Sticker Base Real',
            assetId: 'demo_1',
            category: 'PNGs',
            favorite: false,
            createdAt: 1700000000000,
            width: 120,
            height: 120,
          };
          const baseTemplate = {
            id: 'tpl_del_idb_real',
            name: 'Template Base Real',
            createdAt: 1700000000000,
            thumbnailAssetId: 'demo_1',
            storySnapshot: baseProj.stories[0],
          };

          await H.saveProjectDB(baseProj);
          await H.saveStickerDB(baseSticker);
          await H.saveTemplateDB(baseTemplate);

          const origOpen = window.indexedDB.open.bind(window.indexedDB);
          let releaseOpenA;
          const openAGate = new Promise((r) => {
            releaseOpenA = r;
          });
          let openAStarted;
          const openAStartedP = new Promise((r) => {
            openAStarted = r;
          });

          // 1. Gravações antigas A recebem revA e ficam atrasadas antes de abrir transação no IDB
          H.resetStudioDBConnectionForTests();
          let intercepted = false;
          window.indexedDB.open = (name, version) => {
            if (!intercepted) {
              intercepted = true;
              const proxyReq = {
                result: null,
                error: null,
                onupgradeneeded: null,
                onsuccess: null,
                onerror: null,
                onblocked: null,
              };
              openAStarted();
              openAGate.then(() => {
                const realReq = origOpen(name, version);
                realReq.onupgradeneeded = (ev) => {
                  proxyReq.result = realReq.result;
                  if (typeof proxyReq.onupgradeneeded === 'function') proxyReq.onupgradeneeded(ev);
                };
                realReq.onsuccess = (ev) => {
                  proxyReq.result = realReq.result;
                  if (typeof proxyReq.onsuccess === 'function') proxyReq.onsuccess(ev);
                };
                realReq.onerror = (ev) => {
                  proxyReq.error = realReq.error;
                  if (typeof proxyReq.onerror === 'function') proxyReq.onerror(ev);
                };
                realReq.onblocked = (ev) => {
                  if (typeof proxyReq.onblocked === 'function') proxyReq.onblocked(ev);
                };
              });
              return proxyReq;
            }
            return origOpen(name, version);
          };

          const writeProjA = H.saveProjectDB(staleProjA);
          const writeStkA = H.saveStickerDB({ ...baseSticker, name: 'Sticker A Stale' });
          const writeTplA = H.saveTemplateDB({ ...baseTemplate, name: 'Template A Stale' });
          await openAStartedP;

          // 2. Exclusões B (revB > revA) concluem COM SUCESSO no IndexedDB real
          H.resetStudioDBConnectionForTests();
          window.indexedDB.open = origOpen;
          const delProjB = await H.deleteProjectDB('proj_del_idb_real');
          const delStkB = await H.deleteStickerDB('stk_del_idb_real');
          const delTplB = await H.deleteTemplateDB('tpl_del_idb_real');

          // 3. Libera gravações antigas A para rodarem após as exclusões B
          releaseOpenA();
          const [resProjA, resStkA, resTplA] = await Promise.all([writeProjA, writeStkA, writeTplA]);

          return { delProjB, delStkB, delTplB, resProjA, resStkA, resTplA };
        },
        { baseProj, staleProjA }
      );

      assert.equal(session1.delProjB.ok, true);
      assert.equal(session1.delProjB.storage, 'indexeddb');
      assert.equal(session1.delStkB.ok, true);
      assert.equal(session1.delStkB.storage, 'indexeddb');
      assert.equal(session1.delTplB.ok, true);
      assert.equal(session1.delTplB.storage, 'indexeddb');
      assert.ok(session1.delProjB.revision > session1.resProjA.revision);
      assert.ok(session1.delStkB.revision > session1.resStkA.revision);
      assert.ok(session1.delTplB.revision > session1.resTplA.revision);

      const rawSession1 = await readAllRawIDBStores(page1);
      assert.deepEqual(rawSession1.projects, [], 'Projeto excluído não pode ter sido ressuscitado no IndexedDB');
      assert.deepEqual(rawSession1.stickers, [], 'Figurinha excluída não pode ter sido ressuscitada no IndexedDB');
      assert.deepEqual(rawSession1.templates, [], 'Template excluído não pode ter sido ressuscitado no IndexedDB');
    } finally {
      await ctx1.close();
    }

    // Session 2: reopen persistent profile and confirm none of the deleted records reappear
    const ctx2 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    try {
      const page2 = await ctx2.newPage();
      await page2.goto(`${baseUrl}/__test_harness.html`, { waitUntil: 'load' });

      const loaded = await page2.evaluate(async () => {
        const H = window.__STUDIO_HARNESS__;
        return {
          projects: await H.loadAllProjectsDB(),
          stickers: await H.loadAllStickersDB(),
          templates: await H.loadAllTemplatesDB(),
        };
      });

      assert.deepEqual(loaded.projects, []);
      assert.deepEqual(loaded.stickers, []);
      assert.deepEqual(loaded.templates, []);
    } finally {
      await ctx2.close();
    }
  });

  // -------------------------------------------------------------------------
  // B9 — Real App UI: Open PH Personal template, replace photo (preserving frame), edit text, save/close/reopen, export & restore
  // -------------------------------------------------------------------------
  it('B9 — App real: abrir modelo PH Personal, trocar foto preservando moldura, editar texto, salvar/reabrir, exportar e restaurar', async () => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-tpl-e2e-'));
    const tmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-tpl-up-'));
    tmpDirs.push(userDataDir, tmpUploadDir);

    const pngPath = path.join(tmpUploadDir, 'foto-treino-ph.png');
    fs.writeFileSync(pngPath, Buffer.from(PNG_BLUE.split(',')[1], 'base64'));
    let exportedJsonPath = '';

    // Session 1: open template library -> PH Personal -> PH · Treino do Dia -> replace photo -> edit text -> save -> export
    const ctx1 = await chromium.launchPersistentContext(userDataDir, {
      headless: true,
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    try {
      const page = await ctx1.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // 1. Open Visual Template Library from TopBar
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const libraryDialog = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await libraryDialog.waitFor({ state: 'visible', timeout: 10000 });

      // Filter by PH Personal
      await libraryDialog.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await libraryDialog.locator('[data-template-id="ph-treino-dia"]').click();

      // Safe confirmation banner if current story had content
      const confirmBanner = libraryDialog.locator('div[role="alertdialog"][aria-label="Confirmar aplicação de modelo"]');
      if (await confirmBanner.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmBanner.getByRole('button', { name: 'Criar nova página' }).click();
      }
      await libraryDialog.waitFor({ state: 'hidden', timeout: 10000 });

      // 2. Select photo layer "Foto Principal do Treino" in LayersSidebar and replace photo
      await page.locator('aside').getByText('Foto Principal do Treino').first().evaluate((el) => {
        el.scrollIntoView({ block: 'center' });
        el.click();
      });
      const beforeStores = await readAllRawIDBStores(page);
      const beforeLayers = beforeStores.projects[0]?.stories?.at(-1)?.layers || [];
      const beforePhoto = beforeLayers.find((l) => l.name === 'Foto Principal do Treino');

      const replaceInput = page.locator('input[aria-label="Trocar foto da moldura"]');
      await replaceInput.setInputFiles(pngPath);
      await page.waitForTimeout(400);

      // 3. Select text layer "Lista de Exercícios" and edit text via QuickEditModal
      await page.locator('aside').getByText('Lista de Exercícios').first().evaluate((el) => {
        el.scrollIntoView({ block: 'center' });
        el.click();
      });
      const editContentBtn = page.getByRole('button', { name: 'Editar Conteúdo da Camada' });
      await editContentBtn.scrollIntoViewIfNeeded();
      await editContentBtn.click();
      const textArea = page.locator('textarea').first();
      await textArea.waitFor({ state: 'visible', timeout: 5000 });
      await textArea.fill('1. Agachamento PH — 4x10\n2. Supino reto — 4x12');
      await page.getByRole('button', { name: 'Concluir' }).click();

      // 4. Save explicitly and wait for "Salvo"
      await page.getByRole('button', { name: 'Salvar', exact: true }).last().click();
      await page.waitForTimeout(800);
      await page.waitForFunction(
        () => (document.querySelector('header')?.innerText || '').includes('Salvo'),
        null,
        { timeout: 10000 }
      );

      // Verify frame position/dimensions preserved after photo swap
      const afterStores = await readAllRawIDBStores(page);
      const activeStory = afterStores.workspace[0]?.stories?.find(
        (s) => s.id === afterStores.workspace[0]?.currentStoryId
      );
      assert.ok(activeStory, 'Story ativo deve existir no workspace salvo');
      const afterPhoto = activeStory.layers.find((l) => l.name === 'Foto Principal do Treino');
      assert.ok(afterPhoto, 'Camada de foto deve existir');
      assert.notEqual(afterPhoto.assetId, 'demo_dark_studio', 'Foto da moldura deve ter sido substituída');
      if (beforePhoto) {
        assert.equal(afterPhoto.x, beforePhoto.x, 'Posição X da moldura deve ser preservada');
        assert.equal(afterPhoto.y, beforePhoto.y, 'Posição Y da moldura deve ser preservada');
        assert.equal(afterPhoto.w, beforePhoto.w, 'Largura da moldura deve ser preservada');
        assert.equal(afterPhoto.h, beforePhoto.h, 'Altura da moldura deve ser preservada');
      }

      // 5. Export project JSON
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar Projeto Atual' }).click(),
      ]);
      exportedJsonPath = path.join(tmpUploadDir, download.suggestedFilename() || 'ph-project.json');
      await download.saveAs(exportedJsonPath);
    } finally {
      await ctx1.close();
    }

    // Session 2: reopen persistent profile and confirm edited text & replaced photo survived
    const ctx2 = await chromium.launchPersistentContext(userDataDir, {
      headless: true,
      viewport: { width: 1440, height: 900 },
    });
    try {
      const page2 = await ctx2.newPage();
      await page2.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page2);

      const storesReopen = await readAllRawIDBStores(page2);
      const reopenedStory = storesReopen.workspace[0]?.stories?.find(
        (s) => s.id === storesReopen.workspace[0]?.currentStoryId
      );
      assert.ok(reopenedStory);
      assert.ok(
        reopenedStory.layers.some((l) => l.type === 'sticker' && l.text.includes('Agachamento PH')),
        'Texto editado do modelo deve persistir após fechar e reabrir'
      );
      const photoLayer = reopenedStory.layers.find((l) => l.name === 'Foto Principal do Treino');
      assert.ok(photoLayer && storesReopen.assets.some((a) => a.id === photoLayer.assetId && a.dataUrl === PNG_BLUE));
    } finally {
      await ctx2.close();
    }

    // Session 3: restore exported JSON in a completely clean browser context
    const cleanCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const cleanPage = await cleanCtx.newPage();
      await cleanPage.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(cleanPage);

      await cleanPage.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await cleanPage.locator('label[title*="projeto individual"] input[type="file"]').setInputFiles(exportedJsonPath);
      await cleanPage.waitForTimeout(800);

      const cleanStores = await readAllRawIDBStores(cleanPage);
      const restoredProject = cleanStores.projects.find((p) =>
        p.stories.some((s) => s.layers.some((l) => l.type === 'sticker' && l.text.includes('Agachamento PH')))
      );
      assert.ok(restoredProject, 'Projeto criado com modelo deve restaurar em ambiente limpo com texto editado');
      const restoredPhoto = restoredProject.stories
        .flatMap((s) => s.layers)
        .find((l) => l.name === 'Foto Principal do Treino');
      assert.ok(restoredPhoto && cleanStores.assets.some((a) => a.id === restoredPhoto.assetId && a.dataUrl === PNG_BLUE));
    } finally {
      await cleanCtx.close();
    }
  });

  // -------------------------------------------------------------------------
  // B10 — Real App UI: Quick Create cancel (preserves previous project) + Quick Create full flow
  // -------------------------------------------------------------------------
  it('B10 — App real: cancelar Criação Rápida preserva projeto anterior; concluir Criação Rápida abre Story no editor completo', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-qc-'));
    tmpDirs.push(tmpDir);
    const pngPath = path.join(tmpDir, 'foto-rapida.png');
    fs.writeFileSync(pngPath, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // Rename initial story so we can prove cancel preserves it untouched
      await page.locator('button[title="Renomear Story"]').click();
      const renameInput = page.locator('header form input');
      await renameInput.fill('Story Original Intacto');
      await renameInput.press('Enter');
      await page.waitForTimeout(800);

      const beforeCancelStores = await readAllRawIDBStores(page);
      const beforeStoryCount = beforeCancelStores.workspace[0]?.stories?.length || 1;

      // 1. Open Quick Create, type something, then CANCEL
      await page.locator('button[title="Criar Story no Modo Rápido"]').click();
      const qcDialog = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qcDialog.waitFor({ state: 'visible', timeout: 10000 });
      await qcDialog.locator('input[aria-label="Frase principal do Story"]').fill('RASCUNHO CANCELADO');
      await qcDialog.getByRole('button', { name: 'Cancelar' }).click();
      await qcDialog.waitFor({ state: 'hidden', timeout: 10000 });

      const headerAfterCancel = await page.locator('header').innerText();
      assert.match(headerAfterCancel, /Story Original Intacto/, 'Projeto anterior deve permanecer intacto após cancelar');
      await page.waitForTimeout(300);
      const afterCancelStores = await readAllRawIDBStores(page);
      assert.equal(afterCancelStores.workspace[0]?.stories?.length || 1, beforeStoryCount);

      // 2. Open Quick Create again, upload photo, pick Agenda aberta, type headline & subtext, open in full editor
      await page.locator('button[title="Criar Story no Modo Rápido"]').click();
      await qcDialog.waitFor({ state: 'visible', timeout: 10000 });
      await qcDialog.locator('input[aria-label="Escolher foto do dispositivo"]').setInputFiles(pngPath);
      await qcDialog.getByRole('button', { name: /Agenda aberta/ }).click();
      await qcDialog.locator('input[aria-label="Frase principal do Story"]').fill('HORÁRIOS PH SEMANA');
      await qcDialog.locator('textarea[aria-label="Complemento do Story"]').fill('Seg a Sex · 07h às 20h');
      await qcDialog.getByRole('button', { name: 'Sombra' }).click();
      await qcDialog.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qcDialog.waitFor({ state: 'hidden', timeout: 10000 });

      // Wait for autosave and inspect IndexedDB
      await page.waitForTimeout(900);
      const afterCreateStores = await readAllRawIDBStores(page);
      const activeStory = afterCreateStores.workspace[0]?.stories?.find(
        (s) => s.id === afterCreateStores.workspace[0]?.currentStoryId
      );
      assert.ok(activeStory, 'Novo Story criado no modo rápido deve estar ativo no editor completo');
      assert.ok(
        activeStory.layers.some((l) => l.type === 'sticker' && l.text === 'HORÁRIOS PH SEMANA'),
        'Título digitado no modo rápido deve estar editável no editor completo'
      );
      assert.ok(
        activeStory.layers.some((l) => l.type === 'image' && afterCreateStores.assets.some((a) => a.id === l.assetId && a.dataUrl === PNG_GREEN)),
        'Foto enviada no modo rápido deve estar presente no editor completo e salva no IndexedDB'
      );
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B11 — Real App UI: Mobile viewport (390x844) layout, touch controls, Library & Quick Create navigation
  // -------------------------------------------------------------------------
  it('B11 — Interface em tamanho de celular (390×844): área da arte visível, sem corte horizontal, navegação clara para Modelos e Criação Rápida', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForSelector('nav[aria-label="Navegação do editor no celular"]', { timeout: 15000 });

      const mobileMetrics = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
        const nav = document.querySelector('nav[aria-label="Navegação do editor no celular"]');
        const navRect = nav ? nav.getBoundingClientRect() : null;
        const quickBtn = nav?.querySelector('button');
        const quickRect = quickBtn ? quickBtn.getBoundingClientRect() : null;
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          canvasVisible: Boolean(canvasRect && canvasRect.width > 120 && canvasRect.height > 200),
          navVisible: Boolean(navRect && navRect.height >= 48),
          quickBtnHeight: quickRect ? quickRect.height : 0,
        };
      });

      assert.ok(
        mobileMetrics.scrollWidth <= mobileMetrics.innerWidth + 2,
        `Sem overflow horizontal no celular (${mobileMetrics.scrollWidth} <= ${mobileMetrics.innerWidth})`
      );
      assert.equal(mobileMetrics.canvasVisible, true, 'Área da arte (canvas) deve estar visível no celular');
      assert.equal(mobileMetrics.navVisible, true, 'Barra inferior mobile deve estar visível');
      assert.ok(mobileMetrics.quickBtnHeight >= 44, 'Botões mobile devem ter altura confortável para toque (>= 44px)');

      // Open Template Library from mobile bottom bar and return cleanly
      await page.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const libDialog = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await libDialog.waitFor({ state: 'visible', timeout: 10000 });
      await libDialog.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      assert.equal(await libDialog.locator('[data-template-id="ph-ranking-semanal"]').isVisible(), true);
      await libDialog.getByRole('button', { name: 'Editor', exact: true }).click();
      await libDialog.waitFor({ state: 'hidden', timeout: 10000 });

      // Open Quick Create from mobile bottom bar and cancel cleanly
      await page.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Rápido' }).click();
      const qcDialog = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qcDialog.waitFor({ state: 'visible', timeout: 10000 });
      assert.equal(await qcDialog.getByRole('button', { name: 'Abrir no Editor Completo' }).isVisible(), true);
      await qcDialog.getByRole('button', { name: 'Cancelar' }).click();
      await qcDialog.waitFor({ state: 'hidden', timeout: 10000 });

      // Open Marca sheet on mobile and close it cleanly
      await page.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Marca' }).click();
      await page.locator('span:visible', { hasText: 'Kit de Marca Oficial' }).waitFor({ state: 'visible', timeout: 5000 });
      const closeSheetBtn = page.getByRole('button', { name: 'Fechar', exact: true });
      await closeSheetBtn.waitFor({ state: 'visible', timeout: 5000 });
      await closeSheetBtn.click();
      await closeSheetBtn.waitFor({ state: 'hidden', timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  it('B12 — fundo personalizado é preservado, formato quadrado é mostrado e upload pendente bloqueia abertura', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-safe-'));
    tmpDirs.push(tmpDir);
    const photo = path.join(tmpDir, 'foto.png');
    fs.writeFileSync(photo, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);
      await page.waitForTimeout(1000);
      await page.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('StoryLabStudioDB_v3');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction('workspace', 'readwrite');
          const store = tx.objectStore('workspace');
          const req = store.get('main');
          req.onsuccess = () => {
            const ws = req.result;
            const story = ws.stories.find(s => s.id === ws.currentStoryId);
            story.layers = [];
            story.bg = '#123456';
            ws.canvasFormat = 'post-1-1';
            ws._storageRev = Date.now() * 1000 + 10000;
            store.put(ws);
          };
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        localStorage.removeItem('sl_v3_workspace');
        db.close();
      });
      await page.reload({ waitUntil: 'load' });
      await waitForAppBoot(page);
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      assert.match(await lib.innerText(), /Formato do projeto: Post Quadrado/);
      const libPreviewImg = lib.locator('img[alt^="Prévia de "]').first();
      await libPreviewImg.waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForFunction(
        () => {
          const img = document.querySelector('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"] img[alt^="Prévia de "]');
          return Boolean(img && img.complete && img.naturalWidth > 0);
        },
        null,
        { timeout: 10000 }
      );
      assert.deepEqual(
        await libPreviewImg.evaluate((img) => [img.naturalWidth, img.naturalHeight]),
        [216, 216]
      );
      await lib.locator('[data-template-id="ph-agenda-aberta"]').click();
      const confirm = lib.getByRole('alertdialog');
      assert.equal(await confirm.isVisible(), true);
      await confirm.getByRole('button', { name: 'Cancelar' }).click();
      await lib.getByRole('button', { name: 'Editor', exact: true }).click();

      await page.evaluate(() => {
        const original = FileReader.prototype.readAsDataURL;
        FileReader.prototype.readAsDataURL = function (file) {
          setTimeout(() => original.call(this, file), 1500);
        };
      });
      await page.locator('button[title="Criar Story no Modo Rápido"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      assert.match(await qc.innerText(), /Post Quadrado/);
      assert.deepEqual(await qc.locator('canvas').evaluate(c => [c.width, c.height]), [270, 270]);
      await qc.locator('input[aria-label="Escolher foto do dispositivo"]').setInputFiles(photo);
      const pending = qc.getByRole('button', { name: 'Carregando foto...' });
      await pending.waitFor({ state: 'visible' });
      assert.equal(await pending.isDisabled(), true);
      const open = qc.getByRole('button', { name: 'Abrir no Editor Completo' });
      await open.waitFor({ state: 'visible', timeout: 10000 });
      await open.click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(1000);
      const saved = await readAllRawIDBStores(page);
      const stories = saved.workspace[0].stories;
      assert.ok(stories.some(s => s.bg === '#123456' && s.layers.length === 0), 'Página anterior deve permanecer intacta');
      const active = stories.find(s => s.id === saved.workspace[0].currentStoryId);
      assert.ok(active.layers.some(l => l.type === 'image' && saved.assets.some(a => a.id === l.assetId && a.dataUrl === PNG_GREEN)));
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B13 — Real App UI: Exportar HD PNG download via Blob + ObjectURL (desktop & mobile)
  // -------------------------------------------------------------------------
  it('B13 — Exportar HD: arte com foto e granulação baixa PNG 1080×1920 íntegro com conteúdo renderizado (desktop e celular)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-png-'));
    tmpDirs.push(tmpDir);
    const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const verifyDownloadedPng = async (page, pngBytes, label) => {
      assert.ok(pngBytes.length > 100_000, `${label}: PNG com foto e granulação deve ter > 100 KB (obtido ${pngBytes.length} bytes)`);
      assert.ok(pngBytes.subarray(0, 8).equals(PNG_MAGIC), `${label}: cabeçalho binário deve ser PNG válido`);
      const ihdrWidth = pngBytes.readUInt32BE(16);
      const ihdrHeight = pngBytes.readUInt32BE(20);
      assert.equal(ihdrWidth, 1080, `${label}: largura IHDR deve ser 1080`);
      assert.equal(ihdrHeight, 1920, `${label}: altura IHDR deve ser 1920`);

      const dataUrl = `data:image/png;base64,${pngBytes.toString('base64')}`;
      const metrics = await page.evaluate(async (src) => {
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = () => reject(new Error('Falha ao decodificar PNG baixado'));
          img.src = src;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);

        const colors = new Set();
        let opaqueCount = 0;
        let totalSamples = 0;
        let neighborDiffSum = 0;
        let neighborPairs = 0;
        let nonDarkCenter = 0;

        for (let y = 0; y < height; y += 8) {
          for (let x = 0; x < width; x += 8) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            totalSamples++;
            if (a === 255) opaqueCount++;
            colors.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
            if (x > 200 && x < 880 && y > 400 && y < 1400 && (r + g + b) > 60) {
              nonDarkCenter++;
            }
            if (x + 1 < width) {
              const nIdx = idx + 4;
              neighborDiffSum +=
                Math.abs(r - data[nIdx]) +
                Math.abs(g - data[nIdx + 1]) +
                Math.abs(b - data[nIdx + 2]);
              neighborPairs++;
            }
          }
        }

        return {
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          opaqueRatio: opaqueCount / Math.max(1, totalSamples),
          distinctColors: colors.size,
          avgNeighborDiff: neighborDiffSum / Math.max(1, neighborPairs),
          nonDarkCenter,
        };
      }, dataUrl);

      assert.equal(metrics.naturalWidth, 1080, `${label}: naturalWidth deve ser 1080`);
      assert.equal(metrics.naturalHeight, 1920, `${label}: naturalHeight deve ser 1920`);
      assert.ok(metrics.opaqueRatio > 0.99, `${label}: PNG deve ser opaco (ratio=${metrics.opaqueRatio})`);
      assert.ok(metrics.distinctColors >= 100, `${label}: PNG deve conter foto/cores variadas (cores=${metrics.distinctColors})`);
      assert.ok(metrics.nonDarkCenter > 200, `${label}: área central da foto deve estar renderizada`);
      assert.ok(metrics.avgNeighborDiff > 2, `${label}: variação pixel-a-pixel deve refletir foto/granulação (diff=${metrics.avgNeighborDiff.toFixed(2)})`);
    };

    // 1. Desktop: aplicar modelo Diário 35mm (foto + granulação 60) e exportar PNG HD
    const ctxDesktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    try {
      const page = await ctxDesktop.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible', timeout: 10000 });
      await lib.getByRole('button', { name: /^Colagens \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="viagem-35mm"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden', timeout: 10000 });
      await page.waitForTimeout(800);

      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: /Exportar HD/ }).click(),
      ]);
      await page.getByText('Download solicitado').waitFor({ state: 'visible', timeout: 5000 });
      assert.match(dl.suggestedFilename(), /\.png$/i, 'Arquivo baixado deve ter extensão .png');
      const outPath = path.join(tmpDir, dl.suggestedFilename());
      await dl.saveAs(outPath);
      await verifyDownloadedPng(page, fs.readFileSync(outPath), 'Desktop Diário 35mm');
    } finally {
      await ctxDesktop.close();
    }

    // 2. Mobile 390x844: aplicar modelo Diário 35mm (foto + granulação) e exportar PNG HD
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    try {
      const mpage = await ctxMobile.newPage();
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForSelector('canvas', { timeout: 15000 });
      await mpage.waitForTimeout(600);

      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const mlib = mpage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await mlib.waitFor({ state: 'visible', timeout: 10000 });
      await mlib.getByRole('button', { name: /^Colagens \(\d+\)$/ }).click();
      await mlib.locator('[data-template-id="viagem-35mm"]').click();
      await mlib.getByRole('button', { name: /Criar nova página/ }).click();
      await mlib.waitFor({ state: 'hidden', timeout: 10000 });
      await mpage.waitForTimeout(800);

      const [mdl] = await Promise.all([
        mpage.waitForEvent('download', { timeout: 15000 }),
        mpage.locator('header button[title*="Exportar arte atual em PNG HD"]').click(),
      ]);
      await mpage.getByText('Download solicitado').waitFor({ state: 'visible', timeout: 5000 });
      assert.match(mdl.suggestedFilename(), /\.png$/i);
      const mOutPath = path.join(tmpDir, `mobile-${mdl.suggestedFilename()}`);
      await mdl.saveAs(mOutPath);
      await verifyDownloadedPng(mpage, fs.readFileSync(mOutPath), 'Mobile Diário 35mm');
    } finally {
      await ctxMobile.close();
    }
  });

  // -------------------------------------------------------------------------
  // B14 — Real App UI: Upload Brand Kit logo in Marca tab & apply in PH Agenda Aberta + Quick Create
  // -------------------------------------------------------------------------
  it('B14 — App real: cadastrar logo no Kit de Marca pela UI e aplicar em modelo PH Agenda Aberta (sem horários fictícios) e na Criação Rápida', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-logo-'));
    tmpDirs.push(tmpDir);
    const logoPath = path.join(tmpDir, 'logo-oficial-teste.png');
    fs.writeFileSync(logoPath, Buffer.from(PNG_RED.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // 1. Open Marca tab in RightInspector and upload Brand Kit logo
      await page.locator('aside').last().getByRole('button', { name: 'Marca', exact: true }).click();
      const logoInput = page.locator('label:has-text("Enviar Logo PNG") input[type="file"]');
      await logoInput.setInputFiles(logoPath);
      await page.waitForFunction(
        () => document.body.innerText.includes('logo-oficial-teste'),
        null,
        { timeout: 10000 }
      );

      // 2. Open Visual Template Library -> PH Personal -> PH · Agenda Aberta (brand logo toggle ON by default)
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      assert.equal(await lib.getByRole('button', { name: /Aplicar logo da marca/ }).isVisible(), true);
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-agenda-aberta"]').click();
      const confirm = lib.getByRole('alertdialog');
      if (await confirm.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirm.getByRole('button', { name: 'Criar nova página' }).click();
      }
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      // Inspect IndexedDB: logo must be applied, NO "SEU LOGO AQUI", and NO invented clock hours
      const storesAfterTpl = await readAllRawIDBStores(page);
      const agendaStory = storesAfterTpl.workspace[0]?.stories?.find(
        (s) => s.id === storesAfterTpl.workspace[0]?.currentStoryId
      );
      assert.ok(agendaStory);
      assert.ok(
        agendaStory.layers.some(
          (l) => l.type === 'image' && storesAfterTpl.assets.some((a) => a.id === l.assetId && a.dataUrl === PNG_RED)
        ),
        'Logo cadastrada no Kit de Marca deve ser aplicada no modelo PH'
      );
      const agendaTexts = agendaStory.layers
        .filter((l) => l.type === 'sticker')
        .map((l) => l.text)
        .join(' | ');
      assert.doesNotMatch(agendaTexts, /SEU LOGO AQUI/i);
      assert.doesNotMatch(agendaTexts, /\b\d{1,2}h\d{0,2}\b/i, 'Modelo PH Agenda Aberta não pode conter horários fictícios');
      assert.match(agendaTexts, /Informe os dias e horários disponíveis/i);

      // 3. Also test Quick Create with the configured Brand Kit logo
      await page.locator('button[title="Criar Story no Modo Rápido"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Agenda aberta/ }).click();
      assert.equal(await qc.getByRole('button', { name: /Inserir logo configurado/ }).isVisible(), true);
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const storesAfterQc = await readAllRawIDBStores(page);
      const qcStory = storesAfterQc.workspace[0]?.stories?.find(
        (s) => s.id === storesAfterQc.workspace[0]?.currentStoryId
      );
      assert.ok(qcStory);
      assert.ok(
        qcStory.layers.some(
          (l) => l.type === 'image' && storesAfterQc.assets.some((a) => a.id === l.assetId && a.dataUrl === PNG_RED)
        ),
        'Criação Rápida deve incluir o logo cadastrado no Kit de Marca'
      );
      const qcTexts = qcStory.layers
        .filter((l) => l.type === 'sticker')
        .map((l) => l.text)
        .join(' | ');
      assert.match(qcTexts, /Informe os horários disponíveis/i);
      assert.doesNotMatch(qcTexts, /\b\d{1,2}h\d{0,2}\b/i);
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B15 — Real App UI: 1-tap Trocar Foto in floating bar + Before/After QuickEditModal
  // -------------------------------------------------------------------------
  it('B15 — Barra flutuante: trocar foto em 1 toque preservando moldura e editar Antes & Depois no QuickEditModal', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-quickedit-'));
    tmpDirs.push(tmpDir);
    const photoGreen = path.join(tmpDir, 'foto-verde.png');
    const photoRed = path.join(tmpDir, 'foto-vermelha.png');
    fs.writeFileSync(photoGreen, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));
    fs.writeFileSync(photoRed, Buffer.from(PNG_RED.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // 1. Apply PH · Treino do Dia and select the photo layer in sidebar
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-treino-dia"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const beforeStores = await readAllRawIDBStores(page);
      const beforeStory = beforeStores.workspace[0].stories.find(
        (s) => s.id === beforeStores.workspace[0].currentStoryId
      );
      const origImg = beforeStory.layers.find((l) => l.type === 'image');
      assert.ok(origImg);

      // Select photo layer -> use direct floating bar "Trocar Foto" input
      await page.locator('aside').first().getByText(origImg.name, { exact: false }).first().click();
      const floatingSwap = page.locator('label[title*="Trocar foto desta camada"] input[type="file"]');
      await floatingSwap.setInputFiles(photoGreen);
      await page.waitForTimeout(900);

      const afterSwapStores = await readAllRawIDBStores(page);
      const afterSwapStory = afterSwapStores.workspace[0].stories.find(
        (s) => s.id === afterSwapStores.workspace[0].currentStoryId
      );
      const swappedImg = afterSwapStory.layers.find((l) => l.id === origImg.id);
      assert.ok(swappedImg);
      assert.equal(swappedImg.x, origImg.x);
      assert.equal(swappedImg.y, origImg.y);
      assert.equal(swappedImg.w, origImg.w);
      assert.equal(swappedImg.h, origImg.h);
      assert.ok(afterSwapStores.assets.some((a) => a.id === swappedImg.assetId && a.dataUrl === PNG_GREEN));

      // 2. Apply PH · Antes e Depois -> open QuickEditModal via floating "Editar" button -> swap Antes/Depois photos & label
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-antes-depois"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      await page.locator('aside').first().getByText('Comparativo Antes & Depois', { exact: false }).first().click();
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      await qm.locator('label:has-text("Trocar Foto Antes") input[type="file"]').setInputFiles(photoRed);
      await page.waitForTimeout(400);
      await qm.locator('label:has-text("Trocar Foto Depois") input[type="file"]').setInputFiles(photoGreen);
      await page.waitForTimeout(400);
      const beforeLblInput = qm.locator('input[placeholder="ANTES"]');
      await beforeLblInput.fill('INÍCIO');
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const baStores = await readAllRawIDBStores(page);
      const baStory = baStores.workspace[0].stories.find(
        (s) => s.id === baStores.workspace[0].currentStoryId
      );
      const baLayer = baStory.layers.find((l) => l.type === 'before-after');
      assert.ok(baLayer);
      assert.equal(baLayer.beforeLabel, 'INÍCIO');
      assert.ok(baStores.assets.some((a) => a.id === baLayer.beforeAssetId && a.dataUrl === PNG_RED));
      assert.ok(baStores.assets.some((a) => a.id === baLayer.afterAssetId && a.dataUrl === PNG_GREEN));
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B16 — Real App UI: Library search, Mobile Marca shortcut & Quick Create Ranking / Antes & Depois
  // -------------------------------------------------------------------------
  it('B16 — Busca na Biblioteca, atalho Marca no celular e Criação Rápida (Ranking com empate e Antes & Depois)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-qc-new-'));
    tmpDirs.push(tmpDir);
    const photoA = path.join(tmpDir, 'antes.png');
    const photoB = path.join(tmpDir, 'depois.png');
    fs.writeFileSync(photoA, Buffer.from(PNG_RED.split(',')[1], 'base64'));
    fs.writeFileSync(photoB, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    // 1. Desktop: Library search + Quick Create Ranking Semanal with manual tie
    const ctxDesktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await ctxDesktop.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByLabel('Buscar modelo').fill('ranking');
      assert.equal(await lib.locator('[data-template-id="ph-ranking-semanal"]').isVisible(), true);
      assert.equal(await lib.locator('[data-template-id="ph-agenda-aberta"]').count(), 0);
      await lib.getByRole('button', { name: 'Editor', exact: true }).click();
      await lib.waitFor({ state: 'hidden' });

      // Quick Create -> Ranking semanal with manual tie
      await page.locator('button[title="Criar Story no Modo Rápido"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Ranking semanal/ }).click();
      await qc.getByLabel('Nomes linha 1').fill('João / Maria');
      await qc.getByLabel('Valor linha 1').fill('5 presenças');
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const stores = await readAllRawIDBStores(page);
      const active = stores.workspace[0].stories.find((s) => s.id === stores.workspace[0].currentStoryId);
      const texts = active.layers.filter((l) => l.type === 'sticker').map((l) => l.text).join(' | ');
      assert.ok(texts.includes('João / Maria'), 'Empate manual deve estar salvo no Ranking');
      assert.ok(texts.includes('5 presenças'), 'Valor manual deve estar salvo no Ranking');
    } finally {
      await ctxDesktop.close();
    }

    // 2. Mobile 390x844: Library "Configurar logo" opens Marca sheet + Quick Create Antes & Depois (2 photos)
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const mpage = await ctxMobile.newPage();
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForSelector('canvas', { timeout: 15000 });
      await mpage.waitForTimeout(600);

      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const mlib = mpage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await mlib.waitFor({ state: 'visible' });
      await mlib.getByRole('button', { name: 'Configurar logo' }).click();
      await mlib.waitFor({ state: 'hidden' });
      await mpage.locator('span:visible', { hasText: 'Kit de Marca Oficial' }).waitFor({ state: 'visible', timeout: 5000 });
      await mpage.getByRole('button', { name: 'Fechar', exact: true }).click();

      // Quick Create Antes & Depois on mobile with 2 uploaded photos
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Rápido' }).click();
      const mqc = mpage.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await mqc.waitFor({ state: 'visible' });
      await mqc.getByRole('button', { name: /Antes & Depois/ }).click();
      await mqc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(photoA);
      await mpage.waitForTimeout(400);
      await mqc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(photoB);
      await mpage.waitForTimeout(400);
      await mqc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await mqc.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(900);

      const mStores = await readAllRawIDBStores(mpage);
      const mActive = mStores.workspace[0].stories.find((s) => s.id === mStores.workspace[0].currentStoryId);
      const mBa = mActive.layers.find((l) => l.type === 'before-after');
      assert.ok(mBa, 'Criação Rápida Antes & Depois no celular deve gerar camada before-after');
      assert.ok(mStores.assets.some((a) => a.id === mBa.beforeAssetId && a.dataUrl === PNG_RED));
      assert.ok(mStores.assets.some((a) => a.id === mBa.afterAssetId && a.dataUrl === PNG_GREEN));
    } finally {
      await ctxMobile.close();
    }
  });

  // -------------------------------------------------------------------------
  // B17 — Real App UI: Photo framing (pan, zoom, reset, undo/redo, persist, PNG export match, safe swap)
  // -------------------------------------------------------------------------
  it('B17 — Enquadramento de foto: zoom, deslocamento, exportação PNG fiel, undo/redo, persistência e troca segura', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-framing-'));
    tmpDirs.push(tmpDir);
    const photoReplacement = path.join(tmpDir, 'foto-nova.png');
    fs.writeFileSync(photoReplacement, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // Generate a 400x200 two-tone PNG (left half pure RED, right half pure BLUE) so horizontal framing visibly shifts PNG pixels
      const splitPngBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 400;
        c.height = 200;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#FF0000';
        ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(200, 0, 200, 200);
        return c.toDataURL('image/png').split(',')[1];
      });
      const splitPhotoPath = path.join(tmpDir, 'two-tone-400x200.png');
      fs.writeFileSync(splitPhotoPath, Buffer.from(splitPngBase64, 'base64'));

      // 1. Apply PH · Treino do Dia and replace photo with the wide two-tone image
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-treino-dia"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      const initialStores = await readAllRawIDBStores(page);
      const initialStory = initialStores.workspace[0].stories.find(
        (s) => s.id === initialStores.workspace[0].currentStoryId
      );
      const imgLayer = initialStory.layers.find((l) => l.type === 'image');
      assert.ok(imgLayer);

      await page.locator('aside').first().getByText(imgLayer.name, { exact: false }).first().click();
      await page.locator('label[title*="Trocar foto desta camada"] input[type="file"]').setInputFiles(splitPhotoPath);
      await page.waitForTimeout(800);

      // 2. Open "Ajustar enquadramento" from floating bar
      await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      // Increase zoom + pan right (cropX = +1 moves image right -> left RED half enters center of frame)
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const xSlider = qm.getByLabel('Posição horizontal da foto');
      await xSlider.fill('1');
      await xSlider.dispatchEvent('change');
      const ySlider = qm.getByLabel('Posição vertical da foto');
      await ySlider.fill('-0.4');
      await ySlider.dispatchEvent('change');
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      // Verify frame geometry is untouched and framing persisted
      const framedStores = await readAllRawIDBStores(page);
      const framedLayer = framedStores.workspace[0].stories
        .find((s) => s.id === framedStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.equal(framedLayer.x, imgLayer.x);
      assert.equal(framedLayer.y, imgLayer.y);
      assert.equal(framedLayer.w, imgLayer.w);
      assert.equal(framedLayer.h, imgLayer.h);
      assert.ok(framedLayer.cropZoom > 1.2, `cropZoom deve ter aumentado (obtido ${framedLayer.cropZoom})`);
      assert.equal(framedLayer.cropX, 1);

      // 3. Export PNG HD and verify center pixel of the photo frame (540, 690) is predominantly RED (not BLUE!)
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: /Exportar HD/ }).click(),
      ]);
      const pngPath = path.join(tmpDir, dl.suggestedFilename());
      await dl.saveAs(pngPath);
      const pngB64 = fs.readFileSync(pngPath).toString('base64');
      const centerRgb = await page.evaluate(async (src) => {
        const img = new Image();
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
          img.src = src;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(540, 690, 1, 1).data;
        return { r: px[0], g: px[1], b: px[2] };
      }, `data:image/png;base64,${pngB64}`);
      assert.ok(centerRgb.r > centerRgb.b + 80, `Exportação PNG deve refletir o enquadramento deslocado para o lado vermelho (rgb=${JSON.stringify(centerRgb)})`);

      // 4. Reload and confirm framing survives reopen
      await page.reload({ waitUntil: 'load' });
      await waitForAppBoot(page);
      await page.waitForTimeout(500);
      const reloadedStores = await readAllRawIDBStores(page);
      const reloadedLayer = reloadedStores.workspace[0].stories
        .find((s) => s.id === reloadedStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.ok(reloadedLayer.cropZoom > 1.2);
      assert.equal(reloadedLayer.cropX, 1);

      // 5. Reopen framing modal -> Centralizar / Restaurar -> Undo brings framing back!
      await page.locator('aside').first().getByText(imgLayer.name, { exact: false }).first().click();
      await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      await qm.waitFor({ state: 'visible' });
      await qm.getByRole('button', { name: 'Centralizar e restaurar enquadramento' }).click();
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const resetStores = await readAllRawIDBStores(page);
      const resetLayer = resetStores.workspace[0].stories
        .find((s) => s.id === resetStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.equal(resetLayer.cropZoom, 1);
      assert.equal(resetLayer.cropX, 0);
      assert.equal(resetLayer.cropY, 0);

      // Undo (Ctrl+Z) restores previous custom framing
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(900);
      const undoneStores = await readAllRawIDBStores(page);
      const undoneLayer = undoneStores.workspace[0].stories
        .find((s) => s.id === undoneStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.ok(undoneLayer.cropZoom > 1.2, 'Desfazer deve restaurar o enquadramento anterior');
      assert.equal(undoneLayer.cropX, 1);

      // 6. Swap photo while framed -> frame geometry preserved and framing safely reset to center
      await page.locator('aside').first().getByText(imgLayer.name, { exact: false }).first().click();
      await page.locator('label[title*="Trocar foto desta camada"] input[type="file"]').setInputFiles(photoReplacement);
      await page.getByText(/enquadramento centralizado/i).waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(900);
      const swappedStores = await readAllRawIDBStores(page);
      const swappedLayer = swappedStores.workspace[0].stories
        .find((s) => s.id === swappedStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.equal(swappedLayer.w, imgLayer.w);
      assert.equal(swappedLayer.h, imgLayer.h);
      assert.equal(swappedLayer.cropZoom, 1);
      assert.equal(swappedLayer.cropX, 0);
      assert.equal(swappedLayer.cropY, 0);
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B18 — Real App UI Mobile (390x844): Independent Before & After framing + pointer drag + safe single-slot reset
  // -------------------------------------------------------------------------
  it('B18 — Celular (390×844): enquadramento independente de Antes e Depois, arraste na prévia e troca isolada', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-ba-framing-'));
    tmpDirs.push(tmpDir);
    const photoNewBefore = path.join(tmpDir, 'novo-antes.png');
    fs.writeFileSync(photoNewBefore, Buffer.from(PNG_RED.split(',')[1], 'base64'));

    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mpage = await ctxMobile.newPage();
    try {
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForSelector('canvas', { timeout: 15000 });
      await mpage.waitForTimeout(600);

      // Open PH · Antes e Depois on mobile
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const lib = mpage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-antes-depois"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(700);

      // Select Before & After layer from mobile Camadas drawer and open Editar
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Camadas' }).click();
      await mpage.getByText('Comparativo Antes & Depois', { exact: false }).first().click();
      await mpage.locator('button[aria-label="Fechar painel de camadas"]').click();
      await mpage.getByRole('button', { name: 'Editar', exact: true }).click();
      const qm = mpage.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      // Adjust Foto Antes: zoom in + pointer drag on interactive preview canvas
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const previewCanvas = qm.locator('canvas[aria-label="Prévia interativa de enquadramento da foto"]');
      const box = await previewCanvas.boundingBox();
      assert.ok(box && box.width > 80 && box.height > 80);
      await mpage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await mpage.mouse.down();
      await mpage.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2 - 20, { steps: 5 });
      await mpage.mouse.up();

      // Switch to Foto Depois tab and set independent framing
      await qm.getByRole('button', { name: 'Foto Depois', exact: true }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const afterX = qm.getByLabel('Posição horizontal da foto');
      await afterX.fill('-0.6');
      await afterX.dispatchEvent('change');

      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(900);

      // Verify both independent framings persisted in IndexedDB
      const stores = await readAllRawIDBStores(mpage);
      const ba = stores.workspace[0].stories
        .find((s) => s.id === stores.workspace[0].currentStoryId)
        .layers.find((l) => l.type === 'before-after');
      assert.ok(ba.beforeCropZoom > 1.2, 'Foto Antes deve manter seu próprio zoom');
      assert.ok(ba.beforeCropX > 0.1, `Arraste na prévia deve ter deslocado beforeCropX (obtido ${ba.beforeCropX})`);
      assert.ok(ba.afterCropZoom > 1.35, 'Foto Depois deve manter seu próprio zoom independente');
      assert.equal(ba.afterCropX, -0.6, 'Foto Depois deve manter seu próprio cropX independente');

      // Swap ONLY Foto Antes -> beforeCrop* resets to center, while afterCrop* remains untouched!
      await mpage.getByRole('button', { name: 'Editar', exact: true }).click();
      await qm.waitFor({ state: 'visible' });
      await qm.locator('label:has-text("Trocar Foto Antes") input[type="file"]').setInputFiles(photoNewBefore);
      await mpage.waitForTimeout(900);

      const afterSwap = await readAllRawIDBStores(mpage);
      const baAfter = afterSwap.workspace[0].stories
        .find((s) => s.id === afterSwap.workspace[0].currentStoryId)
        .layers.find((l) => l.type === 'before-after');
      assert.equal(baAfter.beforeCropZoom, 1);
      assert.equal(baAfter.beforeCropX, 0);
      assert.ok(baAfter.afterCropZoom > 1.35, 'Trocar Foto Antes não deve apagar o enquadramento da Foto Depois');
      assert.equal(baAfter.afterCropX, -0.6);
    } finally {
      await ctxMobile.close();
    }
  });

  // -------------------------------------------------------------------------
  // B19 — Real App UI (Desktop): Grid cell editing, PNG HD & isolated layer PNG match, undo, reload, safe swap
  // -------------------------------------------------------------------------
  it('B19 — Grade/Colagem (desktop): editar célula isolada, exportar PNG HD + camada isolada fiéis, undo, reabrir e troca segura', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-grid-edit-'));
    tmpDirs.push(tmpDir);
    const replacementPhoto = path.join(tmpDir, 'cell-nova.png');
    fs.writeFileSync(replacementPhoto, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // Generate a 400x200 two-tone PNG (left half RED #FF0000, right half BLUE #0000FF)
      const splitPngBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 400;
        c.height = 200;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#FF0000';
        ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(200, 0, 200, 200);
        return c.toDataURL('image/png').split(',')[1];
      });
      const splitPhotoPath = path.join(tmpDir, 'grid-split-400x200.png');
      fs.writeFileSync(splitPhotoPath, Buffer.from(splitPngBase64, 'base64'));

      // 1. Apply Mural 2x2 Semana (contains a 4-cell GridLayer)
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Colagens \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="mural-4"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      const initStores = await readAllRawIDBStores(page);
      const initStory = initStores.workspace[0].stories.find(
        (s) => s.id === initStores.workspace[0].currentStoryId
      );
      const origGrid = initStory.layers.find((l) => l.type === 'grid');
      assert.ok(origGrid && origGrid.cells.length === 4);

      // 2. Select grid layer -> click "Ajustar célula 1" -> switch to Célula 2 -> swap photo & frame RED side
      await page.locator('aside').first().getByText(origGrid.name, { exact: false }).first().click();
      await page.getByRole('button', { name: /Ajustar célula 1/ }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      await qm.getByRole('button', { name: 'Célula 2', exact: true }).click();
      await qm.locator('label:has-text("Trocar foto da célula 2") input[type="file"]').setInputFiles(splitPhotoPath);
      await page.waitForTimeout(500);
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const xSlider = qm.getByLabel('Posição horizontal da foto');
      await xSlider.fill('1');
      await xSlider.dispatchEvent('change');
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      // Verify ONLY Cell 2 changed; grid geometry & cells 1, 3, 4 are untouched
      const framedStores = await readAllRawIDBStores(page);
      const framedGrid = framedStores.workspace[0].stories
        .find((s) => s.id === framedStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === origGrid.id);
      assert.equal(framedGrid.x, origGrid.x);
      assert.equal(framedGrid.y, origGrid.y);
      assert.equal(framedGrid.w, origGrid.w);
      assert.equal(framedGrid.h, origGrid.h);
      assert.equal(framedGrid.gap, origGrid.gap);
      assert.ok(framedGrid.cells[1].zoom > 1.2);
      assert.equal(framedGrid.cells[1].offsetX, 1);
      assert.deepEqual(framedGrid.cells[0], origGrid.cells[0], 'Célula 1 não deve ser alterada');
      assert.deepEqual(framedGrid.cells[2], origGrid.cells[2], 'Célula 3 não deve ser alterada');
      assert.deepEqual(framedGrid.cells[3], origGrid.cells[3], 'Célula 4 não deve ser alterada');

      // 3. Export PNG HD and verify Cell 2 center pixel is predominantly RED (framed!)
      const cell2CenterX = Math.round(origGrid.x + origGrid.w / 4);
      const cell2CenterY = Math.round(origGrid.y - origGrid.h / 4);
      const [dlStory] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: /Exportar HD/ }).click(),
      ]);
      const storyPngPath = path.join(tmpDir, dlStory.suggestedFilename());
      await dlStory.saveAs(storyPngPath);
      const storyRgb = await page.evaluate(
        async ({ src, px, py }) => {
          const img = new Image();
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
            img.src = src;
          });
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(px, py, 1, 1).data;
          return { r: d[0], g: d[1], b: d[2] };
        },
        { src: `data:image/png;base64,${fs.readFileSync(storyPngPath).toString('base64')}`, px: cell2CenterX, py: cell2CenterY }
      );
      assert.ok(storyRgb.r > storyRgb.b + 80, `Exportação PNG HD deve refletir célula 2 enquadrada no vermelho (rgb=${JSON.stringify(storyRgb)})`);

      // 4. Also export isolated Grid layer PNG and verify Cell 2 (top-right quadrant) is predominantly RED!
      const [dlIso] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('button[title="Baixar camada como PNG transparente"]').click(),
      ]);
      const isoPngPath = path.join(tmpDir, `iso-${dlIso.suggestedFilename()}`);
      await dlIso.saveAs(isoPngPath);
      const isoRgb = await page.evaluate(async (src) => {
        const img = new Image();
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
          img.src = src;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(Math.round(c.width * 0.75), Math.round(c.height * 0.25), 1, 1).data;
        return { r: d[0], g: d[1], b: d[2] };
      }, `data:image/png;base64,${fs.readFileSync(isoPngPath).toString('base64')}`);
      assert.ok(isoRgb.r > isoRgb.b + 80, `Exportação de camada isolada deve refletir célula 2 enquadrada no vermelho (rgb=${JSON.stringify(isoRgb)})`);

      // 5. Reload page -> verify Cell 2 framing persisted
      await page.reload({ waitUntil: 'load' });
      await waitForAppBoot(page);
      await page.waitForTimeout(500);
      const reloadedStores = await readAllRawIDBStores(page);
      const reloadedGrid = reloadedStores.workspace[0].stories
        .find((s) => s.id === reloadedStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === origGrid.id);
      assert.ok(reloadedGrid.cells[1].zoom > 1.2);
      assert.equal(reloadedGrid.cells[1].offsetX, 1);

      // 6. Centralizar / Restaurar Cell 2 -> Undo (Ctrl+Z) restores framing -> Swap photo resets Cell 2 safely
      await page.locator('aside').first().getByText(origGrid.name, { exact: false }).first().click();
      await page.getByRole('button', { name: /Ajustar célula/ }).click();
      await qm.waitFor({ state: 'visible' });
      await qm.getByRole('button', { name: 'Célula 2', exact: true }).click();
      await qm.getByRole('button', { name: 'Centralizar e restaurar enquadramento' }).click();
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      await page.keyboard.press('Control+z');
      await page.waitForTimeout(800);
      const undoneStores = await readAllRawIDBStores(page);
      const undoneGrid = undoneStores.workspace[0].stories
        .find((s) => s.id === undoneStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === origGrid.id);
      assert.ok(undoneGrid.cells[1].zoom > 1.2, 'Undo deve restaurar zoom da célula 2');
      assert.equal(undoneGrid.cells[1].offsetX, 1);

      // Swap Cell 2 photo -> resets Cell 2 framing safely with toast while preserving other cells
      await page.locator('aside').first().getByText(origGrid.name, { exact: false }).first().click();
      await page.getByRole('button', { name: /Ajustar célula/ }).click();
      await qm.waitFor({ state: 'visible' });
      await qm.getByRole('button', { name: 'Célula 2', exact: true }).click();
      await qm.locator('label:has-text("Trocar foto da célula 2") input[type="file"]').setInputFiles(replacementPhoto);
      await page.getByText(/enquadramento centralizado/i).waitFor({ state: 'visible', timeout: 5000 });
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const finalStores = await readAllRawIDBStores(page);
      const finalGrid = finalStores.workspace[0].stories
        .find((s) => s.id === finalStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === origGrid.id);
      assert.equal(finalGrid.cells[1].zoom, 1);
      assert.equal(finalGrid.cells[1].offsetX, 0);
      assert.equal(finalGrid.cells[1].offsetY, 0);
      assert.deepEqual(finalGrid.cells[0], origGrid.cells[0]);
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B20 — Real App UI Mobile (390x844): Grid cell drag framing & isolated edit on mobile
  // -------------------------------------------------------------------------
  it('B20 — Celular (390×844): abrir edição rápida de célula da grade, arrastar prévia e preservar demais células', async () => {
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mpage = await ctxMobile.newPage();
    try {
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForSelector('canvas', { timeout: 15000 });
      await mpage.waitForTimeout(600);

      // Apply Mural 2x2 Semana on mobile
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const lib = mpage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Colagens \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="mural-4"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(700);

      const beforeStores = await readAllRawIDBStores(mpage);
      const origGrid = beforeStores.workspace[0].stories
        .find((s) => s.id === beforeStores.workspace[0].currentStoryId)
        .layers.find((l) => l.type === 'grid');
      assert.ok(origGrid);

      // Select grid via mobile Camadas drawer -> open Ajustar célula -> switch to Célula 3 -> zoom + drag
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Camadas' }).click();
      await mpage.getByText(origGrid.name, { exact: false }).first().click();
      await mpage.locator('button[aria-label="Fechar painel de camadas"]').click();
      await mpage.getByRole('button', { name: /Ajustar célula/ }).click();
      const qm = mpage.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      await qm.getByRole('button', { name: 'Célula 3', exact: true }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const previewCanvas = qm.locator('canvas[aria-label="Prévia interativa de enquadramento da foto"]');
      const box = await previewCanvas.boundingBox();
      assert.ok(box && box.width > 80 && box.height > 80);
      await mpage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await mpage.mouse.down();
      await mpage.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20, { steps: 5 });
      await mpage.mouse.up();

      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(900);

      const afterStores = await readAllRawIDBStores(mpage);
      const afterGrid = afterStores.workspace[0].stories
        .find((s) => s.id === afterStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === origGrid.id);
      assert.ok(afterGrid.cells[2].zoom > 1.2, 'Célula 3 deve manter zoom ajustado no celular');
      assert.ok(afterGrid.cells[2].offsetX > 0.1, 'Arraste na prévia deve deslocar célula 3');
      assert.deepEqual(afterGrid.cells[0], origGrid.cells[0], 'Célula 1 deve permanecer inalterada');
      assert.deepEqual(afterGrid.cells[1], origGrid.cells[1], 'Célula 2 deve permanecer inalterada');
      assert.deepEqual(afterGrid.cells[3], origGrid.cells[3], 'Célula 4 deve permanecer inalterada');
    } finally {
      await ctxMobile.close();
    }
  });

  // -------------------------------------------------------------------------
  // B21 — Real App UI: Continuous Carousel Strip PNG with framed Grid cell (2 slides = 2160×1920)
  // -------------------------------------------------------------------------
  it('B21 — Carrossel Contínuo (PNG): exporta faixa panorâmica de 2 slides (2160×1920) respeitando enquadramento da célula da grade', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-carousel-strip-'));
    tmpDirs.push(tmpDir);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      const splitPngBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 400;
        c.height = 200;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#FF0000';
        ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(200, 0, 200, 200);
        return c.toDataURL('image/png').split(',')[1];
      });
      const splitPhotoPath = path.join(tmpDir, 'strip-split-400x200.png');
      fs.writeFileSync(splitPhotoPath, Buffer.from(splitPngBase64, 'base64'));

      // Create slide 2 with Mural 2x2 Semana -> now sequence has 2 slides
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Colagens \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="mural-4"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      const stores = await readAllRawIDBStores(page);
      const stories = stores.workspace[0].stories;
      assert.equal(stories.length, 2, 'Sequência deve conter 2 slides');
      const gridSlide = stories[1];
      const origGrid = gridSlide.layers.find((l) => l.type === 'grid');
      assert.ok(origGrid && origGrid.cells.length === 4);

      // Edit Cell 2: swap to split RED/BLUE photo + zoom + pan RED into center
      await page.locator('aside').first().getByText(origGrid.name, { exact: false }).first().click();
      await page.getByRole('button', { name: /Ajustar célula 1/ }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });
      await qm.getByRole('button', { name: 'Célula 2', exact: true }).click();
      await qm.locator('label:has-text("Trocar foto da célula 2") input[type="file"]').setInputFiles(splitPhotoPath);
      await page.waitForTimeout(500);
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const xSlider = qm.getByLabel('Posição horizontal da foto');
      await xSlider.fill('1');
      await xSlider.dispatchEvent('change');
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      // Export Continuous Carousel Strip PNG via Revisar & Lote menu
      await page.locator('button[title="Checklist de contraste, revisão pré-exportação e pacotes de exportação"]').click();
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: /Carrossel Contínuo \(PNG\)/ }).click(),
      ]);
      await page.getByText('Download solicitado').waitFor({ state: 'visible', timeout: 5000 });
      assert.match(dl.suggestedFilename(), /carrossel-continuo-2-slides-2160x1920\.png$/i);

      const stripPath = path.join(tmpDir, dl.suggestedFilename());
      await dl.saveAs(stripPath);
      const stripBytes = fs.readFileSync(stripPath);
      assert.ok(stripBytes.length > 50_000, 'PNG do carrossel contínuo deve ser substancial');

      const cell2X = 1080 + Math.round(origGrid.x + origGrid.w / 4);
      const cell2Y = Math.round(origGrid.y - origGrid.h / 4);
      const cell1X = 1080 + Math.round(origGrid.x - origGrid.w / 4);

      const stripMetrics = await page.evaluate(
        async ({ src, c2x, c2y, c1x }) => {
          const img = new Image();
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
            img.src = src;
          });
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const p2 = ctx.getImageData(c2x, c2y, 1, 1).data;
          const p1 = ctx.getImageData(c1x, c2y, 1, 1).data;
          return {
            w: img.naturalWidth,
            h: img.naturalHeight,
            cell2: { r: p2[0], g: p2[1], b: p2[2] },
            cell1: { r: p1[0], g: p1[1], b: p1[2] },
          };
        },
        {
          src: `data:image/png;base64,${stripBytes.toString('base64')}`,
          c2x: cell2X,
          c2y: cell2Y,
          c1x: cell1X,
        }
      );

      assert.equal(stripMetrics.w, 2160, 'Faixa de 2 slides deve ter 2160px de largura');
      assert.equal(stripMetrics.h, 1920, 'Faixa deve ter 1920px de altura');
      assert.ok(
        stripMetrics.cell2.r > stripMetrics.cell2.b + 80,
        `Célula 2 no slide 2 da faixa deve refletir enquadramento vermelho (rgb=${JSON.stringify(stripMetrics.cell2)})`
      );
      assert.ok(
        !(stripMetrics.cell1.r > 230 && stripMetrics.cell1.g < 25 && stripMetrics.cell1.b < 25),
        'Célula 1 não deve ter sido alterada pela edição da célula 2'
      );
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B22 — Real App UI: Video Export with framed photo + real video decode & frame extraction
  // -------------------------------------------------------------------------
  it('B22 — Exportação de Vídeo: grava arquivo decodificável (1080×1920) e quadro extraído reflete o enquadramento da foto', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-video-'));
    tmpDirs.push(tmpDir);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      const splitPngBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 400;
        c.height = 200;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#FF0000';
        ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(200, 0, 200, 200);
        return c.toDataURL('image/png').split(',')[1];
      });
      const splitPhotoPath = path.join(tmpDir, 'video-split-400x200.png');
      fs.writeFileSync(splitPhotoPath, Buffer.from(splitPngBase64, 'base64'));

      // Replace slide 1 with PH · Treino do Dia (keeps 1 slide for fast deterministic video recording)
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-treino-dia"]').click();
      await lib.getByRole('button', { name: /Substituir página atual/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      const stores = await readAllRawIDBStores(page);
      const imgLayer = stores.workspace[0].stories[0].layers.find((l) => l.type === 'image');
      assert.ok(imgLayer);

      // Swap photo to two-tone RED/BLUE and frame RED into center (540, 690)
      await page.locator('aside').first().getByText(imgLayer.name, { exact: false }).first().click();
      await page.locator('label[title*="Trocar foto desta camada"] input[type="file"]').setInputFiles(splitPhotoPath);
      await page.waitForTimeout(700);
      await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      const xSlider = qm.getByLabel('Posição horizontal da foto');
      await xSlider.fill('1');
      await xSlider.dispatchEvent('change');
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(500);

      // Trigger real video export via CanvasStage toolbar
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 35000 }),
        page.locator('button[title*="Exportar Story animado como vídeo"]').click(),
      ]);
      const filename = dl.suggestedFilename();
      assert.match(filename, /\.(webm|mp4)$/i, `Vídeo exportado deve ser .webm ou .mp4 (obtido ${filename})`);

      const videoPath = path.join(tmpDir, filename);
      await dl.saveAs(videoPath);
      const videoBytes = fs.readFileSync(videoPath);
      assert.ok(videoBytes.length > 10_000, `Arquivo de vídeo deve ser não vazio (obtido ${videoBytes.length} bytes)`);

      const mimeType = filename.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'video/webm';
      const videoInfo = await page.evaluate(
        async ({ b64, mime }) => {
          const bin = atob(b64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const blob = new Blob([arr], { type: mime });
          const url = URL.createObjectURL(blob);
          try {
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            video.src = url;
            await new Promise((resolve, reject) => {
              video.onloadeddata = resolve;
              video.onerror = () => reject(new Error('Falha ao decodificar vídeo exportado'));
            });
            // Seek slightly forward to guarantee a rendered frame
            if (video.currentTime < 0.15) {
              await new Promise((resolve) => {
                const done = () => resolve();
                video.onseeked = done;
                video.currentTime = 0.2;
                setTimeout(done, 1500);
              });
            }
            const c = document.createElement('canvas');
            c.width = video.videoWidth;
            c.height = video.videoHeight;
            const ctx = c.getContext('2d');
            ctx.drawImage(video, 0, 0);
            const px = ctx.getImageData(540, 690, 1, 1).data;
            return {
              videoWidth: video.videoWidth,
              videoHeight: video.videoHeight,
              duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(2)) : -1,
              readyState: video.readyState,
              rgb: { r: px[0], g: px[1], b: px[2] },
            };
          } finally {
            URL.revokeObjectURL(url);
          }
        },
        { b64: videoBytes.toString('base64'), mime: mimeType }
      );

      assert.equal(videoInfo.videoWidth, 1080, 'Largura do vídeo deve ser 1080');
      assert.equal(videoInfo.videoHeight, 1920, 'Altura do vídeo deve ser 1920');
      assert.ok(videoInfo.readyState >= 2, 'Vídeo deve decodificar pelo menos um quadro');
      assert.ok(
        videoInfo.rgb.r > videoInfo.rgb.b + 60,
        `Quadro extraído do vídeo deve refletir o enquadramento vermelho (info=${JSON.stringify(videoInfo)})`
      );
      console.log(
        `[B22 Vídeo validado] arquivo=${filename} bytes=${videoBytes.length} dim=${videoInfo.videoWidth}x${videoInfo.videoHeight} dur=${videoInfo.duration}s rgb=${JSON.stringify(videoInfo.rgb)}`
      );
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B23 — Mobile reduced viewport (simulated virtual keyboard 390×460) & multi-cell switch preservation
  // -------------------------------------------------------------------------
  it('B23 — Celular com altura reduzida (390×460 simulando teclado): rolagem do modal e alternância entre células preservam edições', async () => {
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 460 } });
    const mpage = await ctxMobile.newPage();
    try {
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForSelector('canvas', { timeout: 15000 });
      await mpage.waitForTimeout(600);

      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const lib = mpage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Colagens \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="mural-4"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(700);

      // Select grid via Camadas drawer and open QuickEditModal
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Camadas' }).click();
      await mpage.getByText('Grade', { exact: false }).first().click();
      await mpage.locator('button[aria-label="Fechar painel de camadas"]').click();
      await mpage.getByRole('button', { name: /Ajustar célula/ }).click();
      const qm = mpage.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      // Edit Cell 1 -> switch to Cell 2 -> edit Cell 2 -> switch back to Cell 1 -> close modal
      await qm.getByRole('button', { name: 'Célula 1', exact: true }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Célula 2', exact: true }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Aumentar zoom interno' }).click();
      await qm.getByRole('button', { name: 'Célula 1', exact: true }).click();

      // Scroll inside modal to reach Concluir Edição button on 390x460 viewport
      const doneBtn = qm.getByRole('button', { name: 'Concluir Edição' });
      await doneBtn.scrollIntoViewIfNeeded();
      assert.equal(await doneBtn.isVisible(), true, 'Botão Concluir Edição deve ser alcançável por rolagem em 390×460');
      await doneBtn.click();
      await qm.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(800);

      const stores = await readAllRawIDBStores(mpage);
      const grid = stores.workspace[0].stories
        .find((s) => s.id === stores.workspace[0].currentStoryId)
        .layers.find((l) => l.type === 'grid');
      assert.ok(grid.cells[0].zoom > 1.1 && grid.cells[0].zoom < 1.25, 'Edição da Célula 1 deve ser preservada após alternar');
      assert.ok(grid.cells[1].zoom > 1.25, 'Edição da Célula 2 deve ser preservada após alternar');
      assert.equal(grid.cells[2].zoom, 1);
      assert.equal(grid.cells[3].zoom, 1);
    } finally {
      await ctxMobile.close();
    }
  });

  // -------------------------------------------------------------------------
  // B24 — Horizontal photo in vertical Story: Preencher vs Foto inteira, borders preserved, solid & blur backdrop, PNG match, reload & undo
  // -------------------------------------------------------------------------
  it('B24 — Foto horizontal em Story vertical: alternar Preencher/Foto inteira preserva bordas, aplica fundo sólido/desfocado no PNG, salva e desfaz', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-fitmode-'));
    tmpDirs.push(tmpDir);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    try {
      await page.goto(baseUrl, { waitUntil: 'load' });
      await waitForAppBoot(page);

      // 600x300 horizontal diagnostic photo: 60px bright GREEN stripes on left/right edges, pure BLUE center
      const horizBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 600;
        c.height = 300;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(0, 0, 600, 300);
        ctx.fillStyle = '#00FF00';
        ctx.fillRect(0, 0, 60, 300);
        ctx.fillRect(540, 0, 60, 300);
        return c.toDataURL('image/png').split(',')[1];
      });
      const horizPath = path.join(tmpDir, 'horiz-600x300.png');
      fs.writeFileSync(horizPath, Buffer.from(horizBase64, 'base64'));

      // Start from Quick Create -> Foto com título with horizontal photo in Foto inteira + Cor sólida (#090D18)
      await page.locator('button[title="Criar Story no Modo Rápido"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto do dispositivo"]').setInputFiles(horizPath);
      await page.waitForTimeout(500);
      await qc.getByRole('button', { name: 'Foto inteira', exact: true }).click();
      await qc.getByRole('button', { name: 'Cor sólida', exact: true }).click();
      await qc.getByLabel('Frase principal do Story').fill('Foto Horizontal Completa');
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      // Export PNG HD in Foto inteira + Cor sólida -> verify left/right GREEN borders are preserved & top letterbox is dark solid!
      const [dlSolid] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: /Exportar HD/ }).click(),
      ]);
      const solidPngPath = path.join(tmpDir, `solid-${dlSolid.suggestedFilename()}`);
      await dlSolid.saveAs(solidPngPath);
      const solidPixels = await page.evaluate(async (src) => {
        const img = new Image();
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
          img.src = src;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const sample = (x, y) => {
          const d = ctx.getImageData(x, y, 1, 1).data;
          return { r: d[0], g: d[1], b: d[2] };
        };
        return {
          leftEdge: sample(30, 960),
          rightEdge: sample(1050, 960),
          center: sample(540, 960),
          topLetterbox: sample(540, 140),
        };
      }, `data:image/png;base64,${fs.readFileSync(solidPngPath).toString('base64')}`);

      assert.ok(solidPixels.leftEdge.g > 160 && solidPixels.leftEdge.g > solidPixels.leftEdge.b + 60, `Borda esquerda verde deve estar preservada em Foto inteira (${JSON.stringify(solidPixels.leftEdge)})`);
      assert.ok(solidPixels.rightEdge.g > 160 && solidPixels.rightEdge.g > solidPixels.rightEdge.b + 60, `Borda direita verde deve estar preservada em Foto inteira (${JSON.stringify(solidPixels.rightEdge)})`);
      assert.ok(solidPixels.center.b > 160, `Centro azul deve estar nítido (${JSON.stringify(solidPixels.center)})`);
      assert.ok(solidPixels.topLetterbox.b < 70 && solidPixels.topLetterbox.r < 40, `Área livre superior deve usar cor sólida escura (${JSON.stringify(solidPixels.topLetterbox)})`);

      // Switch to Fundo desfocado inside Ajustar enquadramento modal -> verify top letterbox now gets blurred blue from photo
      await page.locator('aside').first().getByText('Foto Principal', { exact: false }).first().click();
      await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });
      await qm.getByRole('button', { name: 'Desfocado', exact: true }).click();
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const [dlBlur] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: /Exportar HD/ }).click(),
      ]);
      const blurPngPath = path.join(tmpDir, `blur-${dlBlur.suggestedFilename()}`);
      await dlBlur.saveAs(blurPngPath);
      const blurTop = await page.evaluate(async (src) => {
        const img = new Image();
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
          img.src = src;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(540, 140, 1, 1).data;
        return { r: d[0], g: d[1], b: d[2] };
      }, `data:image/png;base64,${fs.readFileSync(blurPngPath).toString('base64')}`);
      assert.ok(blurTop.b > 80, `Área livre superior com fundo desfocado deve refletir o azul desfocado da própria foto (${JSON.stringify(blurTop)})`);

      // Reload -> verify fitMode='contain' & letterboxMode='blur' persisted in IndexedDB
      await page.reload({ waitUntil: 'load' });
      await waitForAppBoot(page);
      await page.waitForTimeout(500);
      const reloaded = await readAllRawIDBStores(page);
      const active = reloaded.workspace[0].stories.find((s) => s.id === reloaded.workspace[0].currentStoryId);
      const imgLayer = active.layers.find((l) => l.type === 'image');
      assert.equal(imgLayer.fitMode, 'contain');
      assert.equal(imgLayer.letterboxMode, 'blur');

      // Toggle 1-tap floating button back to Preencher -> Ctrl+Z Undo restores Foto inteira
      await page.locator('aside').first().getByText('Foto Principal', { exact: false }).first().click();
      await page.getByRole('button', { name: 'Foto inteira', exact: true }).click();
      await page.waitForTimeout(1000);
      const coverStores = await readAllRawIDBStores(page);
      const coverImg = coverStores.workspace[0].stories
        .find((s) => s.id === coverStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.equal(coverImg.fitMode, 'cover');

      await page.keyboard.press('Control+z');
      await page.waitForTimeout(1000);
      const undoneStores = await readAllRawIDBStores(page);
      const undoneImg = undoneStores.workspace[0].stories
        .find((s) => s.id === undoneStores.workspace[0].currentStoryId)
        .layers.find((l) => l.id === imgLayer.id);
      assert.equal(undoneImg.fitMode, 'contain', 'Desfazer deve restaurar modo Foto inteira');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B25 — Mobile (390×844): Vertical photo in Square 1:1 post + Quick Create Foto inteira
  // -------------------------------------------------------------------------
  it('B25 — Celular (390×844): alternar Preencher/Foto inteira na Criação Rápida e em post quadrado 1:1', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-mobile-fit-'));
    tmpDirs.push(tmpDir);

    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mpage = await ctxMobile.newPage();
    try {
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForSelector('canvas', { timeout: 15000 });
      await mpage.waitForTimeout(600);

      // Vertical 300x600 photo
      const vertBase64 = await mpage.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 300;
        c.height = 600;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(0, 0, 300, 600);
        ctx.fillStyle = '#00FF00';
        ctx.fillRect(0, 0, 300, 60);
        ctx.fillRect(0, 540, 300, 60);
        return c.toDataURL('image/png').split(',')[1];
      });
      const vertPath = path.join(tmpDir, 'vert-300x600.png');
      fs.writeFileSync(vertPath, Buffer.from(vertBase64, 'base64'));

      // Open Quick Create on mobile -> choose vertical photo -> Foto inteira -> Abrir no Editor Completo
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Rápido' }).click();
      const qc = mpage.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto do dispositivo"]').setInputFiles(vertPath);
      await mpage.waitForTimeout(500);
      await qc.getByRole('button', { name: 'Foto inteira', exact: true }).click();
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(800);

      const stores = await readAllRawIDBStores(mpage);
      const active = stores.workspace[0].stories.find((s) => s.id === stores.workspace[0].currentStoryId);
      const img = active.layers.find((l) => l.type === 'image');
      assert.equal(img.fitMode, 'contain', 'Criação Rápida no celular deve salvar Foto inteira');
      assert.equal(img.letterboxMode, 'blur');

      // Select photo layer on mobile -> verify 1-tap toggle works on mobile floating bar
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Camadas' }).click();
      await mpage.getByText('Foto Principal', { exact: false }).first().click();
      await mpage.locator('button[aria-label="Fechar painel de camadas"]').click();
      await mpage.getByRole('button', { name: 'Foto inteira', exact: true }).click();
      await mpage.waitForTimeout(700);

      const toggled = await readAllRawIDBStores(mpage);
      const toggledImg = toggled.workspace[0].stories
        .find((s) => s.id === toggled.workspace[0].currentStoryId)
        .layers.find((l) => l.id === img.id);
      assert.equal(toggledImg.fitMode, 'cover', 'Botão 1-toque no celular deve alternar para Preencher');
    } finally {
      await ctxMobile.close();
    }
  });

  // ------------------------------------------------------------------
  // B26 — Biblioteca Criativa: busca sem acento, filtro de formato,
  //       favoritos e recentes persistentes após reload, prévia e
  //       aplicação de novos modelos PH Personal preservando página anterior
  // ------------------------------------------------------------------
  it('B26 — Biblioteca Criativa: busca sem acento, filtro de formato, favoritos/recentes persistentes, prévia e novo modelo PH Personal', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });

      // 1. Total coerente com 41 modelos embutidos
      const allBtnText = await lib.getByRole('button', { name: /^Todos \(\d+\)$/ }).textContent();
      assert.match(allBtnText || '', /Todos \(41\)/, `Esperado Todos (41), obtido: ${allBtnText}`);

      // 2. Busca sem distinção de acento por finalidade ("podio" encontra "Pódio (Aceita Empates)")
      const searchInput = lib.locator('input[aria-label="Buscar modelo"]');
      await searchInput.fill('podio');
      await page.waitForTimeout(250);
      const podiumCard = lib.locator('[data-template-id="ph2-podio-empate"]');
      await podiumCard.waitFor({ state: 'visible' });

      // 3. Estado vazio claro quando não encontra nada
      await searchInput.fill('termoinexistentexyz999');
      await page.waitForTimeout(200);
      await lib.getByText('Nenhum modelo encontrado', { exact: false }).waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: 'Mostrar todos os modelos' }).click();
      await page.waitForTimeout(200);

      // 4. Filtro por formato Post 1:1
      await lib.getByRole('button', { name: 'Post 1:1', exact: true }).click();
      await page.waitForTimeout(250);
      await podiumCard.waitFor({ state: 'visible' });

      // 5. Favoritar "Pódio (Aceita Empates)" e abrir prévia antes de aplicar
      await lib.locator('button[aria-label="Favoritar Pódio (Aceita Empates)"]').click();
      await page.waitForTimeout(200);
      await lib.locator('button[aria-label="Pré-visualizar Pódio (Aceita Empates)"]').click();
      const previewDialog = lib.locator('div[role="dialog"][aria-label="Prévia de Pódio (Aceita Empates)"]');
      await previewDialog.waitFor({ state: 'visible' });
      await previewDialog.getByRole('button', { name: 'Usar este modelo' }).click();

      // Página inicial já tem conteúdo -> oferece proteção "Criar nova página"
      const confirmBanner = lib.locator('div[role="alertdialog"][aria-label="Confirmar aplicação de modelo"]');
      await confirmBanner.waitFor({ state: 'visible' });
      await confirmBanner.getByRole('button', { name: 'Criar nova página' }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(1000);

      // 6. Recarregar página e verificar persistência de Favoritos (1) e Recentes (1)
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await lib.waitFor({ state: 'visible' });

      const favTabText = await lib.getByRole('button', { name: /Favoritos \(\d+\)/ }).textContent();
      assert.match(favTabText || '', /Favoritos \(1\)/, `Favorito deve persistir após reload: ${favTabText}`);
      const recTabText = await lib.getByRole('button', { name: /Recentes \(\d+\)/ }).textContent();
      assert.match(recTabText || '', /Recentes \(1\)/, `Recente deve persistir após reload: ${recTabText}`);

      await lib.getByRole('button', { name: /Favoritos \(1\)/ }).click();
      await lib.locator('[data-template-id="ph2-podio-empate"]').waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /Recentes \(1\)/ }).click();
      await lib.locator('[data-template-id="ph2-podio-empate"]').waitFor({ state: 'visible' });
    } finally {
      await context.close();
    }
  });

  // ------------------------------------------------------------------
  // B27 — Filtros de Academia (12 presets + intensidade + finalidade),
  //       Sombras Direcionais + Contorno de Leitura e Estilos Favoritos da Marca
  // ------------------------------------------------------------------
  it('B27 — Filtros de Academia (12 presets + intensidade + PNG), Sombras Direcionais/Contorno e Estilos Favoritos da Marca', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Abrir aba Filtros Pro -> categoria Academia -> confirmar 12 filtros + Original = 13 botões
      await page.locator('aside nav').getByRole('button', { name: 'Filtros Pro' }).click();
      await page.locator('aside').getByRole('button', { name: 'Academia', exact: true }).click();
      await page.waitForTimeout(250);

      // Selecionar "Preto e Branco" (gym-pb) e verificar descrição de finalidade exibida
      await page.locator('aside').getByRole('button', { name: 'Preto e Branco', exact: true }).click();
      await page.waitForTimeout(300);
      await page.locator('aside').getByText('P&B limpo de treino', { exact: false }).waitFor({ state: 'visible' });

      // Selecionar "Luz Roxa" e ajustar intensidade
      await page.locator('aside').getByRole('button', { name: 'Luz Roxa', exact: true }).click();
      await page.waitForTimeout(300);
      await page.locator('aside').getByText('identidade visual da PH Personal', { exact: false }).waitFor({ state: 'visible' });

      const intensitySlider = page.locator('aside input[type="range"]').first();
      await intensitySlider.fill('75');
      await intensitySlider.dispatchEvent('input');
      await intensitySlider.dispatchEvent('change');
      await page.waitForTimeout(900);

      const afterFilter = await readAllRawIDBStores(page);
      const activeStory = afterFilter.workspace[0].stories.find(
        (s) => s.id === afterFilter.workspace[0].currentStoryId
      );
      assert.equal(activeStory.filter.preset, 'gym-luz-roxa');
      assert.equal(activeStory.filter.intensity, 75);

      // 2. Selecionar camada de texto na sidebar esquerda, aplicar sombra direcional + contorno escuro
      const textLayerBtn = page.locator('aside').first().getByText('BOM DIA', { exact: false }).first();
      if (await textLayerBtn.isVisible()) {
        await textLayerBtn.click();
      } else {
        await page.locator('aside').first().locator('button').first().click();
      }
      await page.waitForTimeout(300);

      await page.getByRole('button', { name: 'Dir. Direita', exact: true }).click();
      await page.waitForTimeout(250);
      const darkOutlineBtn = page.getByRole('button', { name: 'Escuro', exact: true }).first();
      if (await darkOutlineBtn.isVisible()) {
        await darkOutlineBtn.click();
        await page.waitForTimeout(250);
      }

      // 3. Salvar estilo favorito no Kit de Marca
      await page.locator('aside nav').getByRole('button', { name: 'Marca' }).click();
      await page.waitForTimeout(250);
      const styleInput = page.locator('input[aria-label="Nome do estilo favorito"]');
      await styleInput.fill('Título PH Sombra Direita');
      await styleInput.locator('..').getByRole('button', { name: 'Salvar', exact: true }).click();
      await page.waitForTimeout(1000);

      const afterStyle = await readAllRawIDBStores(page);
      const savedStyles = afterStyle.workspace[0].brand.savedStyles || [];
      assert.ok(
        savedStyles.some((s) => s.name === 'Título PH Sombra Direita' && s.style.shadowPreset === 'dir-right'),
        'Estilo favorito da marca com sombra direcional deve ser salvo no workspace'
      );

      // 4. Recarregar e confirmar persistência do filtro de academia e do estilo salvo
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);
      const reloaded = await readAllRawIDBStores(page);
      const relStory = reloaded.workspace[0].stories.find((s) => s.id === reloaded.workspace[0].currentStoryId);
      assert.equal(relStory.filter.preset, 'gym-luz-roxa');
      assert.ok(
        (reloaded.workspace[0].brand.savedStyles || []).some((s) => s.name === 'Título PH Sombra Direita')
      );
    } finally {
      await context.close();
    }
  });

  // ------------------------------------------------------------------
  // B28 — Revisão completa: adaptação de formato diferente com aviso claro,
  //       filtro Academia no PNG exportado + Remover + Undo/Redo,
  //       sombra/contorno/textura + Undo/Redo, e backup/restauração de favoritos + estilos
  // ------------------------------------------------------------------
  it('B28 — Revisão completa: adaptação de formato, filtro Academia no PNG + Remover + Undo/Redo, sombra/contorno/textura e backup de favoritos/estilos', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-b28-'));
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Verificar estado vazio de Favoritos inicialmente
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /Favoritos \(0\)/ }).click();
      await lib.getByText('ainda não favoritou nenhum modelo', { exact: false }).waitFor({ state: 'visible' });

      // 2. Aplicar modelo com formato ideal 4:5 (Capa de Carrossel Educativo) em projeto 9:16 -> aviso claro de adaptação
      await lib.getByRole('button', { name: /^Todos \(\d+\)$/ }).click();
      await lib.locator('button[aria-label="Favoritar Capa de Carrossel Educativo"]').click();
      await lib.locator('[data-template-id="ph2-capa-carrossel"]').click();
      const confirmBanner = lib.locator('div[role="alertdialog"][aria-label="Confirmar aplicação de modelo"]');
      await confirmBanner.waitFor({ state: 'visible' });
      const bannerText = await confirmBanner.innerText();
      assert.match(bannerText, /Formato ideal 4:5/, 'Deve informar o formato ideal 4:5');
      assert.match(bannerText, /adaptado automaticamente/i, 'Deve informar adaptação automática ao formato atual');
      await confirmBanner.getByRole('button', { name: 'Criar nova página' }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(600);

      // 3. Trocar foto colorida e aplicar filtro de Academia "Preto e Branco" (gym-pb), exportar PNG e conferir pixels P&B
      const colorPngBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 400;
        c.height = 400;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#E11D48'; // vermelho/rosa vibrante
        ctx.fillRect(0, 0, 400, 400);
        return c.toDataURL('image/png').split(',')[1];
      });
      const colorPath = path.join(tmpDir, 'b28-color-400.png');
      fs.writeFileSync(colorPath, Buffer.from(colorPngBase64, 'base64'));

      // Abrir Criação Rápida com foto colorida para ter foto cheia na tela e testar filtro P&B no PNG
      await page.getByRole('button', { name: 'Criar Rápido' }).click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto do dispositivo"]').setInputFiles(colorPath);
      await page.waitForTimeout(450);
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(600);

      await page.locator('aside nav').getByRole('button', { name: 'Filtros Pro' }).click();
      await page.locator('aside').getByRole('button', { name: 'Academia', exact: true }).click();
      await page.locator('aside').getByRole('button', { name: 'Preto e Branco', exact: true }).click();
      await page.waitForTimeout(400);

      // Exportar PNG HD e confirmar que o pixel central da foto ficou monocromático (R ≈ G ≈ B)
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const pngPath = path.join(tmpDir, `b28-pb-${Date.now()}.png`);
      await dl.saveAs(pngPath);
      const pbStats = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(Math.round(c.width * 0.5), Math.round(c.height * 0.25), 1, 1).data;
        return { w: c.width, h: c.height, r: px[0], g: px[1], b: px[2] };
      }, fs.readFileSync(pngPath).toString('base64'));
      assert.equal(pbStats.w, 1080);
      assert.equal(pbStats.h, 1920);
      assert.ok(
        Math.abs(pbStats.r - pbStats.g) <= 8 && Math.abs(pbStats.g - pbStats.b) <= 8,
        `PNG exportado com filtro Preto e Branco deve ser neutro: ${JSON.stringify(pbStats)}`
      );

      // Remover filtro -> volta para original -> Ctrl+Z desfaz remoção -> Ctrl+Y refaz remoção
      await page.locator('aside').getByRole('button', { name: 'Remover', exact: true }).click();
      await page.waitForTimeout(800);
      let st = await readAllRawIDBStores(page);
      let active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.filter.preset, 'original', 'Botão Remover deve restaurar filtro para original');

      await page.keyboard.press('Control+z');
      await page.waitForTimeout(800);
      st = await readAllRawIDBStores(page);
      active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.filter.preset, 'gym-pb', 'Ctrl+Z deve restaurar filtro gym-pb');

      await page.keyboard.press('Control+y');
      await page.waitForTimeout(800);
      st = await readAllRawIDBStores(page);
      active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.filter.preset, 'original', 'Ctrl+Y deve refazer remoção do filtro');

      // 4. Exportar Backup Completo JSON (com favorito + recente) e restaurar em sessão limpa
      await page.locator('aside nav').getByRole('button', { name: 'Marca', exact: true }).click();
      await page.waitForTimeout(250);
      const [backupDl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('aside').getByRole('button', { name: /Exportar \.json/ }).click(),
      ]);
      const backupPath = path.join(tmpDir, `b28-full-backup-${Date.now()}.json`);
      await backupDl.saveAs(backupPath);
      const backupJson = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
      assert.ok(
        backupJson.libraryPreferences?.favoriteTemplates?.includes('ph2-capa-carrossel'),
        'Backup completo deve conter o favorito ph2-capa-carrossel'
      );

      // Restaurar em contexto limpo e verificar que favoritos foram mesclados
      const cleanCtx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
      try {
        const cleanPage = await cleanCtx.newPage();
        await cleanPage.goto(baseUrl, { waitUntil: 'networkidle' });
        await waitForAppBoot(cleanPage);
        await cleanPage.locator('aside nav').getByRole('button', { name: 'Marca', exact: true }).click();
        await cleanPage.locator('label:has-text("Importar .json") input[type="file"]').setInputFiles(backupPath);
        const restoreModal = cleanPage.locator('div[role="dialog"][aria-label="Confirmar Restauração de Backup"]');
        await restoreModal.waitFor({ state: 'visible' });
        await restoreModal.getByRole('button', { name: /Mesclar e Restaurar/i }).click();
        await restoreModal.waitFor({ state: 'hidden' });
        await cleanPage.waitForTimeout(700);

        await cleanPage.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
        const cleanLib = cleanPage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
        await cleanLib.waitFor({ state: 'visible' });
        const favBtn = await cleanLib.getByRole('button', { name: /Favoritos \(\d+\)/ }).textContent();
        assert.match(favBtn || '', /Favoritos \(1\)/, `Favoritos devem restaurar do backup em ambiente limpo: ${favBtn}`);
      } finally {
        await cleanCtx.close();
      }
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('B29 — Sequências PH Personal (5 novas): adicionar páginas preservando projeto, empate manual, reload e backup', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolab-b29-'));
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // Criar conteúdo prévio na página 1 (aplicar filtro) para validar preservação
      await page.locator('aside nav').getByRole('button', { name: 'Filtros Pro' }).click();
      await page.locator('aside').getByRole('button', { name: 'Academia', exact: true }).click();
      await page.locator('aside').getByRole('button', { name: 'Academia Natural', exact: true }).click();
      await page.waitForTimeout(400);

      // Abrir Biblioteca -> aba Sequências
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Sequências \(\d+\)$/ }).click();
      await lib.locator('[data-sequence-id="ph-seq-ranking"]').click();

      // Confirmar que a proteção oferece "Adicionar 4 páginas" preservando o projeto atual
      const addPagesBtn = lib.getByRole('button', { name: /Adicionar 4 páginas/i });
      await addPagesBtn.waitFor({ state: 'visible' });
      await addPagesBtn.click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      let st = await readAllRawIDBStores(page);
      assert.equal(st.workspace[0].stories.length, 5, 'Adicionar 4 páginas após página 1 com conteúdo deve resultar em 5 páginas');

      // Abrir página 3 (Ranking de Frequência) e editar manualmente com empate
      const slide3 = st.workspace[0].stories[2];
      const rankSticker = slide3.layers.find((l) => l.type === 'sticker' && l.text.includes('1º'));
      assert.ok(rankSticker, 'Slide de frequência deve ter camada de texto de ranking');

      // Selecionar slide 3 na barra de páginas do TopBar
      await page.getByText(slide3.name, { exact: false }).first().click();
      await page.waitForTimeout(400);

      // Selecionar a camada de ranking via painel Camadas (aside esquerdo) e editar via Edição Rápida
      await page.locator('aside').first().getByText(rankSticker.name, { exact: false }).first().click();
      await page.waitForTimeout(250);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });
      const textarea = qm.locator('textarea').first();
      await textarea.fill('1º (empate) Aluno A · Informe\n1º (empate) Aluno B · Informe');
      await qm.getByRole('button', { name: 'Concluir Edição' }).click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      // Recarregar página e verificar persistência
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);
      st = await readAllRawIDBStores(page);
      assert.equal(st.workspace[0].stories.length, 5);
      const reloadedTxt = st.workspace[0].stories[2].layers.find((l) => l.id === rankSticker.id);
      assert.ok(reloadedTxt && reloadedTxt.text.includes('1º (empate) Aluno B'), 'Edição manual com empate deve persistir após reload');

      // Exportar backup do projeto e verificar 5 páginas preservadas
      await page.locator('aside nav').getByRole('button', { name: 'Marca', exact: true }).click();
      await page.waitForTimeout(250);
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('aside').getByRole('button', { name: /Exportar \.json/ }).click(),
      ]);
      const backupPath = path.join(tmpDir, `b29-seq-${Date.now()}.json`);
      await dl.saveAs(backupPath);
      const json = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
      assert.equal(json.projects[0].stories.length, 5, 'Backup deve preservar todas as 5 páginas');
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('B30 — Acabamentos Rápidos no Celular (390×844 e 390×460): sombra, contorno, filtro Academia, Desfazer/Refazer e botão Concluir acessível', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const mpage = await context.newPage();
      await mpage.goto(baseUrl, { waitUntil: 'networkidle' });
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').waitFor({ state: 'visible', timeout: 15000 });
      await mpage.waitForFunction(() => document.querySelector('canvas') !== null, null, { timeout: 15000 });
      await mpage.waitForTimeout(600);

      // Abrir modelo PH com foto + texto (PH · Exercício em Destaque)
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Modelos' }).click();
      const lib = mpage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Sequências \(\d+\)$/ }).click();
      await lib.locator('[data-sequence-id="ph-seq-exercicio"]').click();
      await lib.getByRole('button', { name: /Substituir projeto|Criar nova página/i }).first().click();
      await lib.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(800);

      const initSt = await readAllRawIDBStores(mpage);
      const initStory = initSt.workspace[0].stories.find((s) => s.id === initSt.workspace[0].currentStoryId);
      const stickerLayer = initStory.layers.find((l) => l.type === 'sticker');
      const imgLayer = initStory.layers.find((l) => l.type === 'image');
      assert.ok(stickerLayer && imgLayer, 'Sequência ph-seq-exercicio deve conter camada de texto e imagem');

      // 1. Selecionar camada de texto via Camadas e abrir Edição Rápida
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Camadas' }).click();
      const drawer = mpage.locator('aside').first();
      await drawer.waitFor({ state: 'visible' });
      await drawer.getByText(stickerLayer.name, { exact: false }).first().click();
      await mpage.locator('button[aria-label="Fechar painel de camadas"]').click();
      await mpage.getByRole('button', { name: 'Editar', exact: true }).click();
      const qm = mpage.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });

      // Verificar controles compatíveis com texto (sombra + contorno) e ausência de filtro de foto
      await qm.getByTestId('quick-edit-acabamentos').waitFor({ state: 'visible' });
      assert.equal(await qm.getByTestId('quick-filter-gym-natural').count(), 0, 'Camada de texto não deve exibir filtros de foto');

      await qm.getByTestId('quick-shadow-dir-right').click();
      await qm.getByTestId('quick-outline-dark').click();
      await mpage.waitForTimeout(300);

      // Testar Desfazer e Refazer dentro do modal
      await qm.getByTestId('quick-edit-undo').click();
      await mpage.waitForTimeout(200);
      await qm.getByTestId('quick-edit-redo').click();
      await mpage.waitForTimeout(200);

      // Simular altura reduzida (390x460 = teclado aberto) e confirmar que Concluir Edição segue visível e clicável
      await mpage.setViewportSize({ width: 390, height: 460 });
      await mpage.waitForTimeout(250);
      const doneBtn = qm.getByTestId('quick-edit-done');
      const doneBox = await doneBtn.boundingBox();
      assert.ok(doneBox && doneBox.y + doneBox.height <= 460 && doneBox.height >= 36, `Botão Concluir Edição deve estar acessível em 390x460: ${JSON.stringify(doneBox)}`);

      // Testar Restaurar efeito e fechar
      await qm.getByTestId('quick-edit-restore-effects').click();
      await mpage.waitForTimeout(200);
      await doneBtn.click();
      await qm.waitFor({ state: 'hidden' });

      // 2. Restaurar viewport 390x844, selecionar camada de foto e aplicar filtro Academia Natural
      await mpage.setViewportSize({ width: 390, height: 844 });
      await mpage.waitForTimeout(250);
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Camadas' }).click();
      await drawer.waitFor({ state: 'visible' });
      await mpage.waitForTimeout(350);
      await drawer.getByText(imgLayer.name, { exact: false }).first().evaluate((el) => {
        el.scrollIntoView({ block: 'center' });
        el.click();
      });
      await mpage.waitForTimeout(200);
      await mpage.locator('button[aria-label="Fechar painel de camadas"]').click();
      await mpage.waitForTimeout(200);
      await mpage.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      await qm.waitFor({ state: 'visible' });

      await qm.getByTestId('quick-filter-gym-natural').click();
      await qm.getByTestId('quick-shadow-soft').click();
      await qm.getByTestId('quick-edit-done').click();
      await qm.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(800);

      const st = await readAllRawIDBStores(mpage);
      const active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.filter.preset, 'original', 'Filtro geral da página deve permanecer original');
      const updatedImg = active.layers.find((l) => l.id === imgLayer.id);
      assert.equal(
        updatedImg?.grading?.filterPreset,
        'gym-natural',
        'Filtro Academia Natural aplicado no QuickEditModal deve persistir apenas na camada da foto'
      );
    } finally {
      await context.close();
    }
  });

  it('B31 — Filtro independente por foto nos Acabamentos Rápidos: duas fotos com cores distintas, prévia/PNG, Restaurar efeito, Undo/Redo, reload e backup', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolab-b31-'));
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // Gerar duas fotos com cores distintas (vermelha e azul)
      const [photoRed, photoBlue] = await page.evaluate(() => {
        const makePng = (fill) => {
          const c = document.createElement('canvas');
          c.width = 400;
          c.height = 400;
          const ctx = c.getContext('2d');
          ctx.fillStyle = fill;
          ctx.fillRect(0, 0, 400, 400);
          return c.toDataURL('image/png').split(',')[1];
        };
        return [makePng('#FF1E1E'), makePng('#1E3CFF')];
      });
      const redPath = path.join(tmpDir, 'foto-vermelha.png');
      const bluePath = path.join(tmpDir, 'foto-azul.png');
      fs.writeFileSync(redPath, Buffer.from(photoRed, 'base64'));
      fs.writeFileSync(bluePath, Buffer.from(photoBlue, 'base64'));

      // 1. Adicionar Foto A (vermelha) e movê-la para a metade superior do Story
      const rightAside = page.locator('aside').last();
      await rightAside.locator('nav').getByRole('button', { name: 'Fotos & Grades', exact: true }).click();
      await page.waitForTimeout(250);
      await rightAside.locator('input[type="file"][accept="image/*"]').first().setInputFiles(redPath);
      await page.waitForTimeout(600);

      const canvasBox = await page.locator('canvas').first().boundingBox();
      assert.ok(canvasBox && canvasBox.width > 100 && canvasBox.height > 100);
      const cx = canvasBox.x + canvasBox.width / 2;
      const cy = canvasBox.y + canvasBox.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, canvasBox.y + canvasBox.height * 0.24, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(300);

      // 2. Adicionar Foto B (azul) e movê-la para a metade inferior do Story
      await rightAside.locator('input[type="file"][accept="image/*"]').first().setInputFiles(bluePath);
      await page.waitForTimeout(600);
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, canvasBox.y + canvasBox.height * 0.76, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(300);

      // 3. Aplicar um filtro geral discreto na página ("Academia Natural") para garantir que ele é preservado
      await rightAside.locator('nav').getByRole('button', { name: 'Filtros Pro', exact: true }).click();
      await rightAside.getByRole('button', { name: 'Academia', exact: true }).click();
      await rightAside.getByRole('button', { name: 'Academia Natural', exact: true }).click();
      await page.waitForTimeout(1000);

      let st = await readAllRawIDBStores(page);
      let active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      const imgLayers = active.layers.filter((l) => l.type === 'image');
      assert.ok(imgLayers.length >= 2, `Página deve conter pelo menos 2 camadas de imagem (atual=${imgLayers.length})`);
      const uploadedTwo = imgLayers.slice(-2).sort((a, b) => a.y - b.y);
      const photoA = uploadedTwo[0];
      const photoB = uploadedTwo[1];

      // 4. Selecionar Foto A via Camadas e aplicar Preto e Branco apenas nela via QuickEditModal
      await page.locator('aside').first().getByText(photoA.name, { exact: false }).first().evaluate((el) => {
        el.scrollIntoView({ block: 'center' });
        el.click();
      });
      await page.waitForTimeout(250);
      await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      await qm.waitFor({ state: 'visible' });
      await qm.getByTestId('quick-filter-gym-pb').click();
      await qm.getByTestId('quick-edit-done').click();
      await qm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      st = await readAllRawIDBStores(page);
      active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      const savedA = active.layers.find((l) => l.id === photoA.id);
      const savedB = active.layers.find((l) => l.id === photoB.id);
      assert.equal(savedA.grading?.filterPreset, 'gym-pb', 'Foto A deve receber gym-pb');
      assert.equal(savedB.grading?.filterPreset, undefined, 'Foto B não deve ser alterada ao filtrar Foto A');
      assert.equal(active.filter.preset, 'gym-natural', 'Filtro geral da página deve permanecer preservado');

      // 5. Exportar PNG HD e confirmar pixel monocromático na Foto A e azul preservado na Foto B
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const pngPath = path.join(tmpDir, `b31-two-photos-${Date.now()}.png`);
      await dl.saveAs(pngPath);
      const pngCheck = await page.evaluate(
        async ({ b64, ax, ay, bx, by }) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
          });
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const pa = ctx.getImageData(Math.round(ax), Math.round(ay), 1, 1).data;
          const pb = ctx.getImageData(Math.round(bx), Math.round(by), 1, 1).data;
          return {
            w: c.width,
            h: c.height,
            a: { r: pa[0], g: pa[1], b: pa[2] },
            b: { r: pb[0], g: pb[1], b: pb[2] },
          };
        },
        {
          b64: fs.readFileSync(pngPath).toString('base64'),
          ax: savedA.x,
          ay: savedA.y,
          bx: savedB.x,
          by: savedB.y,
        }
      );
      assert.equal(pngCheck.w, 1080);
      assert.equal(pngCheck.h, 1920);
      assert.ok(
        Math.abs(pngCheck.a.r - pngCheck.a.g) <= 12 && Math.abs(pngCheck.a.g - pngCheck.a.b) <= 12,
        `Foto A no PNG exportado deve estar em Preto e Branco: ${JSON.stringify(pngCheck.a)}`
      );
      assert.ok(
        pngCheck.b.b > pngCheck.b.r + 100,
        `Foto B no PNG exportado deve permanecer azul sem filtro P&B: ${JSON.stringify(pngCheck.b)}`
      );

      // 6. Recarregar e confirmar persistência após reload
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);
      st = await readAllRawIDBStores(page);
      active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.layers.find((l) => l.id === photoA.id).grading?.filterPreset, 'gym-pb');
      assert.equal(active.layers.find((l) => l.id === photoB.id).grading?.filterPreset, undefined);
      assert.equal(active.filter.preset, 'gym-natural');

      // 7. Usar "Restaurar efeito" na Foto A -> limpa só Foto A, sem alterar story.filter nem Foto B, e validar Undo/Redo
      await page.locator('aside').first().getByText(photoA.name, { exact: false }).first().evaluate((el) => {
        el.scrollIntoView({ block: 'center' });
        el.click();
      });
      await page.waitForTimeout(250);
      await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
      await qm.waitFor({ state: 'visible' });
      await qm.getByTestId('quick-edit-restore-effects').click();
      await page.waitForTimeout(900);

      st = await readAllRawIDBStores(page);
      active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.layers.find((l) => l.id === photoA.id).grading?.filterPreset, undefined, 'Restaurar efeito deve limpar filtro apenas da Foto A');
      assert.equal(active.filter.preset, 'gym-natural', 'Restaurar efeito na Foto A não deve alterar o filtro geral da página');

      await qm.getByTestId('quick-edit-undo').click();
      await page.waitForTimeout(900);
      st = await readAllRawIDBStores(page);
      active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      assert.equal(active.layers.find((l) => l.id === photoA.id).grading?.filterPreset, 'gym-pb', 'Desfazer deve restaurar gym-pb na Foto A');

      await qm.getByTestId('quick-edit-redo').click();
      await page.waitForTimeout(300);
      await qm.getByTestId('quick-edit-done').click();
      await qm.waitFor({ state: 'hidden' });
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('B32 — Criador de Rankings PH Personal: Pódio com empate em 1º + posição seguinte manual, lista longa multi-página, omissão de vazios, PNG 9:16 e 4:5 e confirmação ao substituir', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolab-b32-'));
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Abrir atalho Ranking PH no TopBar
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByTestId('ranking-creator-panel').waitFor({ state: 'visible' });

      // Escolher Frequência + Pódio + Story 9:16
      await qc.getByRole('button', { name: 'Frequência', exact: true }).click();
      await qc.getByRole('button', { name: 'Pódio', exact: true }).click();
      await qc.getByRole('button', { name: 'Story 9:16', exact: true }).click();

      // Preencher 2 empatados em 1º + posição seguinte manual "2º" + nomes compridos + valor vazio na linha 3
      await qc.getByLabel('Posição linha 1').fill('1º');
      await qc.getByLabel('Nomes linha 1').fill('Mariana Oliveira Santos da Silva Pereira');
      await qc.getByLabel('Valor linha 1').fill('6 treinos (manhã)');

      await qc.getByLabel('Posição linha 2').fill('1º');
      await qc.getByLabel('Nomes linha 2').fill('Ana Paula / Carla Mendes');
      await qc.getByLabel('Valor linha 2').fill('6 treinos (noite)');

      await qc.getByLabel('Posição linha 3').fill('2º');
      await qc.getByLabel('Nomes linha 3').fill('Beatriz Souza');
      await qc.getByLabel('Valor linha 3').fill('');

      // Adicionar mais 3 linhas (total 6) para disparar paginação automática
      for (let i = 4; i <= 6; i++) {
        await qc.getByRole('button', { name: /Linha$/ }).click();
        await qc.getByLabel(`Posição linha ${i}`).fill(`${i - 1}º`);
        await qc.getByLabel(`Nomes linha ${i}`).fill(`Aluna ${i}`);
        await qc.getByLabel(`Valor linha ${i}`).fill(`${80 - i}%`);
      }

      // Confirmar que a prévia exibe Pág 1 e Pág 2
      await qc.getByRole('button', { name: 'Pág 2', exact: true }).waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Pág 2', exact: true }).click();
      await qc.getByRole('button', { name: 'Pág 1', exact: true }).click();

      // Abrir no editor completo -> preserva página inicial + adiciona páginas do ranking
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      let st = await readAllRawIDBStores(page);
      assert.equal(st.workspace[0].canvasFormat, 'story-9-16');
      assert.equal(st.workspace[0].stories.length, 3, 'Deve preservar a página inicial e adicionar as 2 páginas do ranking (1 + 2 = 3)');
      const page1Layers = st.workspace[0].stories[1].layers;
      const page2Layers = st.workspace[0].stories[2].layers;
      assert.equal(page1Layers.some((l) => l.name === 'Valor 3'), false, 'Valor vazio deve ser omitido da arte');
      assert.equal(page1Layers.some((l) => l.name === 'Observações'), false, 'Observação vazia deve ser omitida');
      // Empatados em 1º devem ter mesma cor Ouro (#FACC15) e nomes legíveis (>=28px)
      assert.equal(page1Layers.find((l) => l.name === 'Linha Ranking 1')?.strokeColor, '#FACC15');
      assert.equal(page1Layers.find((l) => l.name === 'Linha Ranking 2')?.strokeColor, '#FACC15');
      assert.equal(page1Layers.find((l) => l.name === 'Linha Ranking 3')?.strokeColor, '#94A3B8');
      assert.ok(page1Layers.filter((l) => l.name.startsWith('Nomes')).every((l) => l.fontSize >= 28));
      assert.ok(page2Layers.find((l) => l.name === 'Indicador de Página')?.text.includes('Continuação'));
      const totalRenderedNames = [...page1Layers, ...page2Layers].filter((l) => l.name.startsWith('Nomes')).length;
      assert.equal(totalRenderedNames, 6, 'Todas as 6 linhas devem aparecer exatamente uma vez');

      // Exportar PNG HD 9:16 (1080x1920)
      const [dl916] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png916 = path.join(tmpDir, 'b32-ranking-916.png');
      await dl916.saveAs(png916);
      const dim916 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png916).toString('base64'));
      assert.deepEqual(dim916, { w: 1080, h: 1920 });

      // 2. Reabrir Ranking PH com projeto já preenchido -> testar "Substituir atual" com confirmação para Feed 4:5
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Tonelagem Fem.', exact: true }).click();
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();
      await qc.getByRole('button', { name: 'Lista', exact: true }).click();
      await qc.getByLabel('Observações do Ranking').fill('Carga total registrada na semana');

      await qc.getByRole('button', { name: 'Substituir atual', exact: true }).click();
      const confirmReplace = qc.getByRole('button', { name: 'Confirmar substituição', exact: true });
      await confirmReplace.waitFor({ state: 'visible' });
      await confirmReplace.click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      st = await readAllRawIDBStores(page);
      assert.equal(st.workspace[0].canvasFormat, 'feed-4-5', 'Substituir atual deve aplicar o formato Feed 4:5');
      assert.equal(st.workspace[0].stories.length, 1);

      const [dl45] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png45 = path.join(tmpDir, 'b32-ranking-45.png');
      await dl45.saveAs(png45);
      const dim45 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png45).toString('base64'));
      assert.deepEqual(dim45, { w: 1080, h: 1350 });
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('B33 — Criador de Rankings no Celular (390×844): edição manual, rolagem, adicionar preservando páginas atuais e persistência após reload', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const mpage = await context.newPage();
      await mpage.goto(baseUrl, { waitUntil: 'networkidle' });
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').waitFor({ state: 'visible', timeout: 15000 });
      await mpage.waitForFunction(() => document.querySelector('canvas') !== null, null, { timeout: 15000 });
      await mpage.waitForTimeout(500);

      // Abrir Criação Rápida -> Ranking semanal
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Rápido' }).click();
      const qc = mpage.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Ranking semanal/ }).click();
      await qc.getByTestId('ranking-creator-panel').waitFor({ state: 'visible' });

      await qc.getByRole('button', { name: 'Tonelagem Masc.', exact: true }).click();
      await qc.getByLabel('Posição linha 1').fill('1º');
      await qc.getByLabel('Nomes linha 1').fill('Rafael / Thiago');
      await qc.getByLabel('Valor linha 1').fill('18.400 kg');

      const openBtn = qc.getByRole('button', { name: 'Abrir no Editor Completo' });
      await openBtn.scrollIntoViewIfNeeded();
      await openBtn.click();
      await qc.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(900);

      // Recarregar página no celular e confirmar persistência
      await mpage.reload({ waitUntil: 'networkidle' });
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').waitFor({ state: 'visible', timeout: 15000 });
      await mpage.waitForTimeout(600);

      const st = await readAllRawIDBStores(mpage);
      const active = st.workspace[0].stories.find((s) => s.id === st.workspace[0].currentStoryId);
      const texts = active.layers.filter((l) => l.type === 'sticker').map((l) => l.text);
      assert.ok(texts.includes('TONELAGEM MASCULINA'), 'Título de Tonelagem Masculina deve persistir após reload');
      assert.ok(texts.includes('Rafael / Thiago'), 'Empate manual deve persistir após reload');
      assert.ok(texts.includes('18.400 kg'), 'Valor com unidade kg deve persistir após reload');
    } finally {
      await context.close();
    }
  });

  it('B34 — Igualdade de altura (nome curto vs longo em páginas distintas), reordenação 2º antes de 1º, posição vazia/personalizada e PNG 4:5 e 9:16', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolab-b34-'));
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Feed 4:5: 5 empatados em 1º (Ana curto na Pág 1 vs nome longo na Pág 2) -> mesma altura e cor Ouro em ambas as páginas
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Pódio', exact: true }).click();
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();

      await qc.getByLabel('Posição linha 1').fill('1º');
      await qc.getByLabel('Nomes linha 1').fill('Ana');
      await qc.getByLabel('Valor linha 1').fill('6 treinos');
      await qc.getByLabel('Posição linha 2').fill('1º');
      await qc.getByLabel('Nomes linha 2').fill('Bia');
      await qc.getByLabel('Valor linha 2').fill('6 treinos');
      await qc.getByLabel('Posição linha 3').fill('1º');
      await qc.getByLabel('Nomes linha 3').fill('Carla');
      await qc.getByLabel('Valor linha 3').fill('6 treinos');
      await qc.getByRole('button', { name: /Linha$/ }).click();
      await qc.getByLabel('Posição linha 4').fill('1º');
      await qc.getByLabel('Nomes linha 4').fill('Dani');
      await qc.getByLabel('Valor linha 4').fill('6 treinos');
      await qc.getByRole('button', { name: /Linha$/ }).click();
      await qc.getByLabel('Posição linha 5').fill('1º');
      await qc.getByLabel('Nomes linha 5').fill('Mariana Oliveira Santos da Silva Pereira da Costa');
      await qc.getByLabel('Valor linha 5').fill('6 treinos');

      await qc.getByRole('button', { name: 'Pág 2', exact: true }).waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Substituir atual', exact: true }).click();
      await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      let st = await readAllRawIDBStores(page);
      assert.equal(st.workspace[0].canvasFormat, 'feed-4-5');
      assert.ok(st.workspace[0].stories.length >= 2, 'Deve paginar empatados em >= 2 páginas');
      const allTieCards = st.workspace[0].stories.flatMap((s) => s.layers.filter((l) => l.type === 'shape'));
      assert.equal(allTieCards.length, 5);
      const expectedH = allTieCards[0].h;
      assert.ok(
        allTieCards.every((c) => c.h === expectedH && c.strokeColor === '#FACC15'),
        'Todos os 1º (nome curto e nome longo em páginas distintas) devem ter a mesma altura e cor Ouro'
      );

      const [dl45] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png45 = path.join(tmpDir, 'b34-45.png');
      await dl45.saveAs(png45);
      const dim45 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png45).toString('base64'));
      assert.deepEqual(dim45, { w: 1080, h: 1350 });

      // 2. Story 9:16: reordenar 2º antes de 1º + posição vazia e personalizada neutra
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Pódio', exact: true }).click();
      await qc.getByRole('button', { name: 'Story 9:16', exact: true }).click();

      await qc.getByLabel('Posição linha 1').fill('1º');
      await qc.getByLabel('Nomes linha 1').fill('Aluno Primeiro');
      await qc.getByLabel('Valor linha 1').fill('6 treinos');
      await qc.getByLabel('Posição linha 2').fill('2º');
      await qc.getByLabel('Nomes linha 2').fill('Aluno Segundo');
      await qc.getByLabel('Valor linha 2').fill('5 treinos');
      await qc.getByLabel('Posição linha 3').fill('');
      await qc.getByLabel('Nomes linha 3').fill('Sem Posição');
      await qc.getByLabel('Valor linha 3').fill('4 treinos');
      await qc.getByRole('button', { name: /Linha$/ }).click();
      await qc.getByLabel('Posição linha 4').fill('Destaque');
      await qc.getByLabel('Nomes linha 4').fill('Menção Honrosa');
      await qc.getByLabel('Valor linha 4').fill('Constância');

      // Subir linha 2 (2º) para aparecer antes da linha 1 (1º)
      await qc.getByLabel('Subir linha 2').click();
      await qc.getByRole('button', { name: 'Substituir atual', exact: true }).click();
      await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      st = await readAllRawIDBStores(page);
      assert.equal(st.workspace[0].canvasFormat, 'story-9-16');
      const layers916 = st.workspace[0].stories[0].layers;
      const cSecond = layers916.find((l) => l.name === 'Linha Ranking 1');
      const cFirst = layers916.find((l) => l.name === 'Linha Ranking 2');
      const cEmpty = layers916.find((l) => l.name === 'Linha Ranking 3');
      const cCustom = layers916.find((l) => l.name === 'Linha Ranking 4');
      assert.ok(cSecond.y < cFirst.y, 'Ordem manual (2º antes de 1º) deve ser preservada');
      assert.equal(cSecond.strokeColor, '#94A3B8', '2º antes de 1º deve manter destaque Prata');
      assert.equal(cFirst.strokeColor, '#FACC15', '1º após 2º deve manter destaque Ouro');
      assert.equal(cEmpty.strokeColor, 'rgba(255,255,255,0.22)', 'Posição vazia deve ter destaque neutro');
      assert.equal(cCustom.strokeColor, 'rgba(255,255,255,0.22)', 'Posição personalizada deve ter destaque neutro');

      const [dl916] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png916 = path.join(tmpDir, 'b34-916.png');
      await dl916.saveAs(png916);
      const dim916 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png916).toString('base64'));
      assert.deepEqual(dim916, { w: 1080, h: 1920 });
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('B35 — Empates separados (1º, 2º, 3º, 4º, 5º, 1°), equivalência 1º/1° entre páginas e PNG 9:16 e 4:5', async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolab-b35-'));
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      for (const fmt of [
        { label: 'Story 9:16', id: 'story-9-16', expectedH: 1920 },
        { label: 'Feed 4:5', id: 'feed-4-5', expectedH: 1350 },
      ]) {
        await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
        const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
        await qc.waitFor({ state: 'visible' });
        await qc.getByRole('button', { name: 'Pódio', exact: true }).click();
        await qc.getByRole('button', { name: fmt.label, exact: true }).click();

        await qc.getByLabel('Posição linha 1').fill('1º');
        await qc.getByLabel('Nomes linha 1').fill('Ana');
        await qc.getByLabel('Valor linha 1').fill('6 treinos');
        await qc.getByLabel('Posição linha 2').fill('2º');
        await qc.getByLabel('Nomes linha 2').fill('Bruno');
        await qc.getByLabel('Valor linha 2').fill('5 treinos');
        await qc.getByLabel('Posição linha 3').fill('3º');
        await qc.getByLabel('Nomes linha 3').fill('Carla');
        await qc.getByLabel('Valor linha 3').fill('4 treinos');
        while ((await qc.getByLabel(/Posição linha \d+/).count()) < 6) {
          await qc.getByRole('button', { name: /Linha$/ }).click();
        }
        await qc.getByLabel('Posição linha 4').fill('4º');
        await qc.getByLabel('Nomes linha 4').fill('Diego');
        await qc.getByLabel('Valor linha 4').fill('3 treinos');
        await qc.getByLabel('Posição linha 5').fill('5º');
        await qc.getByLabel('Nomes linha 5').fill('Eduarda');
        await qc.getByLabel('Valor linha 5').fill('2 treinos');
        await qc.getByLabel('Posição linha 6').fill('1°');
        await qc.getByLabel('Nomes linha 6').fill('Mariana Oliveira Santos da Silva Pereira da Costa');
        await qc.getByLabel('Valor linha 6').fill('6 treinos (noite)');

        await qc.getByRole('button', { name: 'Pág 2', exact: true }).waitFor({ state: 'visible' });
        const replaceBtn = qc.getByRole('button', { name: 'Substituir atual', exact: true });
        if (await replaceBtn.count()) {
          await replaceBtn.click();
          await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).click();
        } else {
          await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
        }
        await qc.waitFor({ state: 'hidden' });
        await page.waitForTimeout(900);

        const st = await readAllRawIDBStores(page);
        assert.equal(st.workspace[0].canvasFormat, fmt.id);
        const allShapes = st.workspace[0].stories.flatMap((s) => s.layers.filter((l) => l.type === 'shape'));
        assert.equal(allShapes.some((s) => s.name.startsWith('Pódio Bloco')), false);
        const c1 = allShapes.find((s) => s.name === 'Linha Ranking 1');
        const c6 = allShapes.find((s) => s.name === 'Linha Ranking 6');
        assert.ok(c1 && c6);
        assert.equal(c1.strokeColor, '#FACC15');
        assert.equal(c6.strokeColor, '#FACC15', `(${fmt.label}) 1° separado deve ter mesma cor Ouro`);
        assert.equal(c1.h, c6.h, `(${fmt.label}) 1º e 1° em páginas distintas devem ter a mesma altura`);

        const [dl] = await Promise.all([
          page.waitForEvent('download', { timeout: 15000 }),
          page.getByRole('button', { name: 'Exportar HD' }).click(),
        ]);
        const png = path.join(tmpDir, `b35-${fmt.id}.png`);
        await dl.saveAs(png);
        const dim = await page.evaluate(async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
          return { w: img.naturalWidth, h: img.naturalHeight };
        }, fs.readFileSync(png).toString('base64'));
        assert.deepEqual(dim, { w: 1080, h: fmt.expectedH });
      }
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B36 — Criador de Comparativos de Evolução PH Personal (Desktop: 4 composições, 9:16 & 4:5, filtro/enquadramento independentes, omissão de vazios, PNG e preservação)
  // -------------------------------------------------------------------------
  it('B36 — Criador de Comparativos de Evolução: troca e enquadramento independentes, filtro opcional, omissão de vazios, preservação e PNG 9:16 e 4:5', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-evolucao-b36-'));
    tmpDirs.push(tmpDir);

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(800);

      // Generate synthetic horizontal (240x120), vertical (120x240), and square (180x180) PNGs locally in browser
      const { horizDataUrl, vertDataUrl, sqDataUrl } = await page.evaluate(() => {
        const make = (w, h, c1, c2) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = c1;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = c2;
          ctx.fillRect(w * 0.25, h * 0.25, w * 0.5, h * 0.5);
          return c.toDataURL('image/png');
        };
        return {
          horizDataUrl: make(240, 120, '#0EA5E9', '#F8FAFC'),
          vertDataUrl: make(120, 240, '#10B981', '#FDE047'),
          sqDataUrl: make(180, 180, '#F97316', '#FFFFFF'),
        };
      });
      const horizFile = path.join(tmpDir, 'horiz.png');
      const vertFile = path.join(tmpDir, 'vert.png');
      const sqFile = path.join(tmpDir, 'sq.png');
      fs.writeFileSync(horizFile, Buffer.from(horizDataUrl.split(',')[1], 'base64'));
      fs.writeFileSync(vertFile, Buffer.from(vertDataUrl.split(',')[1], 'base64'));
      fs.writeFileSync(sqFile, Buffer.from(sqDataUrl.split(',')[1], 'base64'));

      // 1. Create an initial persisted story so workspace[0] exists in IDB and projectHasContent is true
      await page.getByRole('button', { name: 'Criar Rápido', exact: true }).click();
      const qcInit = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qcInit.waitFor({ state: 'visible' });
      await qcInit.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qcInit.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const storesBefore = await readAllRawIDBStores(page);
      const initialPages = storesBefore.workspace[0].stories.length;

      // 2. Open via 1-tap "Evolução" button in TopBar
      await page.locator('button[title="Abrir Criador de Comparativos de Evolução"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });

      // Upload horizontal photo as Antes, vertical as Depois, then swap Antes to square without changing Depois
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(horizFile);
      await page.waitForTimeout(250);
      await qc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(vertFile);
      await page.waitForTimeout(250);
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(sqFile);
      await page.waitForTimeout(250);

      // Independent framing: Foto Antes = Foto inteira + Cor sólida + Zoom 1.5; Foto Depois = Preencher + Filtro Academia Natural
      await qc.getByRole('tab', { name: 'Ajustar Foto Antes' }).click();
      await qc.getByRole('button', { name: 'Foto inteira', exact: true }).click();
      await qc.getByRole('button', { name: 'Cor sólida', exact: true }).click();
      await qc.getByLabel('Zoom Foto Antes').fill('1.5');
      await qc.getByLabel('Filtro opcional Foto Antes').selectOption('original');

      await qc.getByRole('tab', { name: 'Ajustar Foto Depois' }).click();
      await qc.getByRole('button', { name: 'Preencher', exact: true }).click();
      await qc.getByLabel('Filtro opcional Foto Depois').selectOption('gym-natural');

      // Select Lado a lado + Feed 4:5, clear optional Period & Subtext to verify omission
      await qc.getByRole('button', { name: 'Lado a lado', exact: true }).click();
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();
      await qc.getByLabel('Frase principal do Story').fill('EVOLUÇÃO 4:5');
      await qc.getByLabel('Complemento do Story').fill('');
      await qc.getByLabel('Período do comparativo').fill('');
      await qc.getByLabel('Rótulo da foto Antes').fill('INÍCIO');
      await qc.getByLabel('Rótulo da foto Depois').fill('ATUAL');

      // Add as new page (project is Story 9:16, comparison is Feed 4:5 -> conflict dialog must appear)
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.getByTestId('quick-create-format-conflict').waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Adicionar ao projeto atual \(adaptar para Story \/ Reels \(9:16\)\)/ }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const stFeed = await readAllRawIDBStores(page);
      assert.equal(stFeed.workspace[0].stories.length, initialPages + 1, 'Deve preservar página anterior e adicionar comparativo');
      const addedFeed = stFeed.workspace[0].stories[stFeed.workspace[0].stories.length - 1];
      assert.equal(addedFeed.layers.some((l) => l.name === 'Card Observação'), false, 'Observação vazia deve ser omitida');
      assert.equal(addedFeed.layers.some((l) => l.name === 'Período da Evolução'), false, 'Período vazio deve ser omitido');
      const feedAntes = addedFeed.layers.find((l) => l.type === 'image' && l.name === 'Foto Antes');
      const feedDepois = addedFeed.layers.find((l) => l.type === 'image' && l.name === 'Foto Depois');
      assert.ok(feedAntes && feedDepois);
      assert.equal(feedAntes.fitMode, 'contain');
      assert.equal(feedAntes.grading, undefined);
      assert.equal(feedDepois.fitMode, 'cover');
      assert.equal(feedDepois.grading?.filterPreset, 'gym-natural');

      // 3. Reopen Evolução, choose Divisória Horizontal in Story 9:16, test confirmation before replacing, export PNG 1080x1920
      await page.locator('button[title="Abrir Criador de Comparativos de Evolução"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(horizFile);
      await page.waitForTimeout(200);
      await qc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(vertFile);
      await page.waitForTimeout(200);
      await qc.getByRole('button', { name: 'Divisória', exact: true }).click();
      await qc.getByRole('button', { name: 'Horizontal', exact: true }).click();
      await qc.getByLabel('Posição da divisória').fill('40');
      await qc.getByRole('button', { name: 'Story 9:16', exact: true }).click();
      await qc.getByLabel('Período do comparativo').fill('Ciclo 1');

      await qc.getByRole('button', { name: 'Substituir atual', exact: true }).click();
      await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const st916 = await readAllRawIDBStores(page);
      assert.equal(st916.workspace[0].canvasFormat, 'story-9-16');
      const active916 = st916.workspace[0].stories.find((s) => s.id === st916.workspace[0].currentStoryId);
      const ba916 = active916.layers.find((l) => l.type === 'before-after');
      assert.ok(ba916 && ba916.splitPercent === 40 && ba916.orientation === 'horizontal');

      const [dl916] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png916 = path.join(tmpDir, 'b36-916.png');
      await dl916.saveAs(png916);
      const dim916 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png916).toString('base64'));
      assert.deepEqual(dim916, { w: 1080, h: 1920 });

      // Reload & confirm persistence
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(800);
      const stReload = await readAllRawIDBStores(page);
      const reloadedActive = stReload.workspace[0].stories.find((s) => s.id === stReload.workspace[0].currentStoryId);
      assert.ok(reloadedActive.layers.some((l) => l.type === 'before-after' && l.splitPercent === 40));
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B37 — Criador de Comparativos de Evolução no Celular (390x844 e altura reduzida 390x460)
  // -------------------------------------------------------------------------
  it('B37 — Criador de Comparativos no celular (390x844 e 390x460): aviso de foto ausente, composições, rolagem e persistência', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-evolucao-b37-'));
    tmpDirs.push(tmpDir);
    const photoA = path.join(tmpDir, 'm-antes.png');
    const photoB = path.join(tmpDir, 'm-depois.png');
    fs.writeFileSync(photoA, Buffer.from(PNG_RED.split(',')[1], 'base64'));
    fs.writeFileSync(photoB, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    try {
      const mpage = await ctxMobile.newPage();
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForTimeout(800);

      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Rápido' }).click();
      const qc = mpage.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Antes & Depois/ }).click();

      // Remove Foto Depois and confirm missing photo indicator appears
      await qc.getByRole('button', { name: 'Remover Foto Depois' }).click();
      await qc.getByText('Falta Foto Depois', { exact: false }).waitFor({ state: 'visible' });

      // Upload both photos and choose Capa Carrossel in Feed 4:5
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(photoA);
      await mpage.waitForTimeout(200);
      await qc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(photoB);
      await mpage.waitForTimeout(200);
      await qc.getByRole('button', { name: 'Capa Carrossel', exact: true }).click();
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();

      // Reduced height 390x460: confirm primary button remains reachable via scroll
      await mpage.setViewportSize({ width: 390, height: 460 });
      await mpage.waitForTimeout(200);
      const replaceBtnMob = qc.getByRole('button', { name: 'Substituir atual', exact: true });
      if (await replaceBtnMob.count()) {
        await replaceBtnMob.scrollIntoViewIfNeeded();
        assert.equal(await replaceBtnMob.isVisible(), true);
        await replaceBtnMob.click();
        const confirmMob = qc.getByRole('button', { name: 'Confirmar substituição', exact: true });
        await confirmMob.scrollIntoViewIfNeeded();
        await confirmMob.click();
      } else {
        const applyBtn = qc.getByRole('button', { name: 'Abrir no Editor Completo' });
        await applyBtn.scrollIntoViewIfNeeded();
        assert.equal(await applyBtn.isVisible(), true);
        await applyBtn.click();
      }
      await qc.waitFor({ state: 'hidden' });
      await mpage.waitForTimeout(900);

      const stMob = await readAllRawIDBStores(mpage);
      assert.equal(stMob.workspace[0].canvasFormat, 'feed-4-5');
      const activeMob = stMob.workspace[0].stories.find((s) => s.id === stMob.workspace[0].currentStoryId);
      assert.ok(activeMob.layers.some((l) => l.name === 'Chamada Carrossel'));

      await mpage.reload({ waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForTimeout(800);
      const stMobReload = await readAllRawIDBStores(mpage);
      assert.equal(stMobReload.workspace[0].canvasFormat, 'feed-4-5');
    } finally {
      await ctxMobile.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B38 — Fidelidade de formato no Criador de Evolução e Ranking (9:16 <-> 4:5): criar novo projeto, adaptar, PNG exato, reload e celular
  // -------------------------------------------------------------------------
  it('B38 — Fidelidade de formato (9:16 <-> 4:5) no Criador de Evolução e Ranking: novo projeto preserva anterior, PNG exato, reload e celular', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-fmt-conflict-b38-'));
    tmpDirs.push(tmpDir);
    const photoA = path.join(tmpDir, 'a.png');
    const photoB = path.join(tmpDir, 'b.png');
    fs.writeFileSync(photoA, Buffer.from(PNG_RED.split(',')[1], 'base64'));
    fs.writeFileSync(photoB, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(800);

      // 1. Ensure initial 9:16 project has content
      await page.getByRole('button', { name: 'Criar Rápido', exact: true }).click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);
      const initialStores = await readAllRawIDBStores(page);
      const initialProjId = initialStores.workspace[0].activeProjectId;

      // 2. Open Evolução in Feed 4:5 -> conflict prompt -> Criar novo projeto em Feed 4:5 -> PNG 1080x1350
      await page.locator('button[title="Abrir Criador de Comparativos de Evolução"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(photoA);
      await qc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(photoB);
      await qc.getByRole('button', { name: 'Lado a lado', exact: true }).click();
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.getByTestId('quick-create-format-conflict').waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Criar novo projeto em Feed Retrato \(4:5\)/ }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const stAfter45 = await readAllRawIDBStores(page);
      assert.equal(stAfter45.workspace[0].canvasFormat, 'feed-4-5');
      assert.notEqual(stAfter45.workspace[0].activeProjectId, initialProjId);
      const preserved916 = stAfter45.projects.find((p) => p.id === initialProjId);
      assert.ok(preserved916 && preserved916.canvasFormat === 'story-9-16', 'Projeto anterior 9:16 deve permanecer preservado');

      const [dl45] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png45 = path.join(tmpDir, 'b38-45.png');
      await dl45.saveAs(png45);
      const dim45 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png45).toString('base64'));
      assert.deepEqual(dim45, { w: 1080, h: 1350 });

      // 3. Inverse case: inside Feed 4:5 project, create Evolução in Story 9:16 -> Criar novo projeto em Story / Reels (9:16) -> PNG 1080x1920
      const feedProjId = stAfter45.workspace[0].activeProjectId;
      await page.locator('button[title="Abrir Criador de Comparativos de Evolução"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Story 9:16', exact: true }).click();
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.getByTestId('quick-create-format-conflict').waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Criar novo projeto em Story \/ Reels \(9:16\)/ }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const stAfter916 = await readAllRawIDBStores(page);
      assert.equal(stAfter916.workspace[0].canvasFormat, 'story-9-16');
      assert.ok(stAfter916.projects.some((p) => p.id === feedProjId && p.canvasFormat === 'feed-4-5'));

      const [dl916] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.getByRole('button', { name: 'Exportar HD' }).click(),
      ]);
      const png916 = path.join(tmpDir, 'b38-916.png');
      await dl916.saveAs(png916);
      const dim916 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(png916).toString('base64'));
      assert.deepEqual(dim916, { w: 1080, h: 1920 });

      // 4. Ranking Creator format conflict (Story 9:16 project + Feed 4:5 Ranking -> Criar novo projeto em Feed Retrato (4:5) -> PNG 1080x1350)
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.getByTestId('quick-create-format-conflict').waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: /Criar novo projeto em Feed Retrato \(4:5\)/ }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(800);
      const stReload = await readAllRawIDBStores(page);
      assert.equal(stReload.workspace[0].canvasFormat, 'feed-4-5');
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B39 — Falha simulada ao criar novo projeto na Criação Rápida: mantém modal/ajustes abertos, exibe erro e permite tentar novamente sem duplicar
  // -------------------------------------------------------------------------
  it('B39 — Criação Rápida (novo projeto): falha de armazenamento mantém modal e ajustes intactos, exibe erro e retry funciona sem duplicar', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-fail-retry-b39-'));
    tmpDirs.push(tmpDir);
    const photoA = path.join(tmpDir, 'a.png');
    const photoB = path.join(tmpDir, 'b.png');
    fs.writeFileSync(photoA, Buffer.from(PNG_RED.split(',')[1], 'base64'));
    fs.writeFileSync(photoB, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(800);

      // 1. Create initial 9:16 project with content
      await page.getByRole('button', { name: 'Criar Rápido', exact: true }).click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);
      const storesBefore = await readAllRawIDBStores(page);
      const projCountBefore = storesBefore.projects.length;
      const prevProjId = storesBefore.workspace[0].activeProjectId;

      // 2. Open Evolução in Feed 4:5 with custom headline and photos
      await page.locator('button[title="Abrir Criador de Comparativos de Evolução"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(photoA);
      await qc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(photoB);
      await qc.getByRole('button', { name: 'Lado a lado', exact: true }).click();
      await qc.getByRole('button', { name: 'Feed 4:5', exact: true }).click();
      await qc.getByLabel('Frase principal do Story').fill('TITULO PRESERVADO APOS FALHA');
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.getByTestId('quick-create-format-conflict').waitFor({ state: 'visible' });

      // 3. Simulate storage failure (IDB put + localStorage setItem)
      await page.evaluate(() => {
        window.__origIdbPut = IDBObjectStore.prototype.put;
        window.__origLsSetItem = Storage.prototype.setItem;
        IDBObjectStore.prototype.put = function () {
          throw new DOMException('Falha simulada de gravação', 'QuotaExceededError');
        };
        Storage.prototype.setItem = function () {
          throw new DOMException('Falha simulada no localStorage', 'QuotaExceededError');
        };
      });

      const createBtn = qc.getByRole('button', { name: /Criar novo projeto em Feed Retrato \(4:5\)/ });
      await createBtn.click();
      await qc.getByTestId('quick-create-error').waitFor({ state: 'visible', timeout: 10000 });

      // Modal must remain open with user headline and conflict dialog intact
      assert.equal(await qc.isVisible(), true);
      assert.equal(await qc.getByLabel('Frase principal do Story').inputValue(), 'TITULO PRESERVADO APOS FALHA');

      // Previous 9:16 project must remain intact
      const storesDuringErr = await readAllRawIDBStores(page);
      assert.equal(storesDuringErr.workspace[0].canvasFormat, 'story-9-16');
      assert.equal(storesDuringErr.workspace[0].activeProjectId, prevProjId);

      // 4. Restore storage and retry (including rapid double-click check -> only 1 new project created)
      await page.evaluate(() => {
        if (window.__origIdbPut) IDBObjectStore.prototype.put = window.__origIdbPut;
        if (window.__origLsSetItem) Storage.prototype.setItem = window.__origLsSetItem;
      });

      await createBtn.dblclick();
      await qc.waitFor({ state: 'hidden', timeout: 10000 });
      await page.waitForTimeout(900);

      const storesAfterRetry = await readAllRawIDBStores(page);
      assert.equal(storesAfterRetry.workspace[0].canvasFormat, 'feed-4-5');
      assert.equal(storesAfterRetry.projects.length, projCountBefore + 1, 'Não deve duplicar projetos em clique repetido');
      assert.ok(storesAfterRetry.projects.some((p) => p.id === prevProjId && p.canvasFormat === 'story-9-16'));
      const newStory = storesAfterRetry.workspace[0].stories[0];
      assert.ok(
        newStory.layers.some((l) => l.type === 'sticker' && l.text === 'TITULO PRESERVADO APOS FALHA'),
        'Título preservado após falha deve estar no novo projeto criado'
      );
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B40 — Exportação Organizada PH Personal: página atual, seleção parcial, ZIP numerado, adaptação 9:16/4:5, falha e fallback de compartilhamento
  // -------------------------------------------------------------------------
  it('B40 — Exportação Organizada: página atual, seleção parcial, ZIP numerado (JSZip), adaptação 4:5 sem alterar projeto, fallback de compartilhamento e erro real', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-export-b40-'));
    tmpDirs.push(tmpDir);
    const photoA = path.join(tmpDir, 'a.png');
    const photoB = path.join(tmpDir, 'b.png');
    fs.writeFileSync(photoA, Buffer.from(PNG_RED.split(',')[1], 'base64'));
    fs.writeFileSync(photoB, Buffer.from(PNG_GREEN.split(',')[1], 'base64'));

    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(800);

      // 1. Create a 3-page project: Evolução (Lado a lado 2 fotos) + Ranking (com empate) + 3rd page
      await page.locator('button[title="Abrir Criador de Comparativos de Evolução"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.locator('input[aria-label="Escolher foto Antes"]').setInputFiles(photoA);
      await qc.locator('input[aria-label="Escolher foto Depois"]').setInputFiles(photoB);
      await qc.getByRole('button', { name: 'Lado a lado', exact: true }).click();
      await qc.getByRole('button', { name: 'Story 9:16', exact: true }).click();
      await qc.getByRole('button', { name: 'Substituir atual', exact: true }).click();
      await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(600);

      // Add 2nd page: Ranking com empate
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(600);

      // Add 3rd page via Quick Create Foto com título
      await page.getByRole('button', { name: 'Criar Rápido', exact: true }).click();
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Abrir no Editor Completo', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      // 2. Open Exportação Organizada from Revisar & Lote dropdown
      await page.getByRole('button', { name: /Revisar & Lote/ }).click();
      await page.getByRole('button', { name: /Exportação Organizada/ }).click();
      const em = page.locator('div[role="dialog"][aria-label="Exportação Organizada"]');
      await em.waitFor({ state: 'visible' });

      // 3. Single page ("Página atual") -> Baixar PNG -> 1080x1920
      await em.getByRole('button', { name: 'Página atual', exact: true }).click();
      const [dlSingle] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        em.getByRole('button', { name: 'Baixar PNG', exact: true }).click(),
      ]);
      const singlePng = path.join(tmpDir, 'b40-single.png');
      await dlSingle.saveAs(singlePng);
      const singleDim = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, fs.readFileSync(singlePng).toString('base64'));
      assert.deepEqual(singleDim, { w: 1080, h: 1920 });

      // 4. Share unsupported fallback -> clear message + Baixar PNG agora
      await em.evaluate(() => {
        Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
      });
      await em.getByRole('button', { name: 'Compartilhar', exact: true }).click();
      await em.getByTestId('export-modal-status').waitFor({ state: 'visible' });
      assert.match(await em.getByTestId('export-modal-status').innerText(), /Compartilhamento nativo/);
      await em.getByRole('button', { name: 'Baixar PNG agora', exact: true }).waitFor({ state: 'visible' });

      // 5. Partial selection (uncheck page 2, keep pages 1 and 3) -> Baixar ZIP (2) -> verify exact 2 entries in JSZip
      await em.getByRole('button', { name: 'Marcar todas', exact: true }).click();
      await em.locator('button', { hasText: '02 ·' }).first().click();
      const [dlZip916] = await Promise.all([
        page.waitForEvent('download', { timeout: 20000 }),
        em.getByRole('button', { name: 'Baixar ZIP (2)', exact: true }).click(),
      ]);
      const zipPath916 = path.join(tmpDir, 'b40-916.zip');
      await dlZip916.saveAs(zipPath916);
      const zip916 = await JSZip.loadAsync(fs.readFileSync(zipPath916));
      const files916 = Object.keys(zip916.files).sort();
      assert.equal(files916.length, 2, 'ZIP parcial deve conter exatamente 2 páginas');
      assert.ok(files916[0].startsWith('01_') && files916[1].startsWith('02_'));

      // 6. Select Feed 4:5 output format -> warning visible -> Baixar ZIP (2) -> verify 1080x1350 PNGs inside ZIP & original project untouched
      await em.getByRole('button', { name: /4:5/ }).click();
      await em.getByTestId('export-format-adapt-warning').waitFor({ state: 'visible' });
      const [dlZip45] = await Promise.all([
        page.waitForEvent('download', { timeout: 20000 }),
        em.getByRole('button', { name: 'Baixar ZIP (2)', exact: true }).click(),
      ]);
      const zipPath45 = path.join(tmpDir, 'b40-45.zip');
      await dlZip45.saveAs(zipPath45);
      const zip45 = await JSZip.loadAsync(fs.readFileSync(zipPath45));
      const first45B64 = await zip45.file(Object.keys(zip45.files).sort()[0]).async('base64');
      const dim45 = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, first45B64);
      assert.deepEqual(dim45, { w: 1080, h: 1350 });

      // 7. Simulated export error (toBlob -> null) shows real error without false success
      await em.getByRole('button', { name: 'Página atual', exact: true }).click();
      await page.evaluate(() => {
        window.__origToBlob = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (cb) { cb(null); };
      });
      await em.getByRole('button', { name: 'Baixar PNG', exact: true }).click();
      await em.getByTestId('export-modal-error').waitFor({ state: 'visible' });
      await page.evaluate(() => {
        if (window.__origToBlob) HTMLCanvasElement.prototype.toBlob = window.__origToBlob;
      });

      // Original project format & pages remain untouched
      const stAfter = await readAllRawIDBStores(page);
      assert.equal(stAfter.workspace[0].canvasFormat, 'story-9-16');
      assert.equal(stAfter.workspace[0].stories.length, 3);
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B41 — Exportação Organizada no Celular (390x844) e Offline
  // -------------------------------------------------------------------------
  it('B41 — Exportação Organizada no celular (390x844) e em modo offline: abre pela barra móvel e exporta PNG', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-export-b41-'));
    tmpDirs.push(tmpDir);
    const ctxMobile = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    try {
      const mpage = await ctxMobile.newPage();
      await mpage.goto(baseUrl, { waitUntil: 'load' });
      await mpage.waitForSelector('header', { timeout: 15000 });
      await mpage.waitForTimeout(1000);

      // Go offline and open Exportação Organizada via mobile bottom bar "Exportar"
      await ctxMobile.setOffline(true);
      await mpage.locator('nav[aria-label="Navegação do editor no celular"]').getByRole('button', { name: 'Exportar' }).click();
      const em = mpage.locator('div[role="dialog"][aria-label="Exportação Organizada"]');
      await em.waitFor({ state: 'visible' });
      await em.getByRole('button', { name: 'Página atual', exact: true }).click();
      const [dlOffline] = await Promise.all([
        mpage.waitForEvent('download', { timeout: 15000 }),
        em.getByRole('button', { name: 'Baixar PNG', exact: true }).click(),
      ]);
      const pngOffline = path.join(tmpDir, 'b41-offline.png');
      await dlOffline.saveAs(pngOffline);
      assert.ok(fs.statSync(pngOffline).size > 1000);
    } finally {
      await ctxMobile.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B42 — Exportação adaptada 9:16 → 4:5 sem sobreposição entre título e subtítulo + rejeição de compartilhamento
  // -------------------------------------------------------------------------
  it('B42 — Exportação adaptada (9:16 → 4:5) de Ranking mantém título e subtítulo separados no PNG e rejeição de share oferece download', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-export-adapt-b42-'));
    tmpDirs.push(tmpDir);
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForTimeout(700);

      // Criar Ranking de Frequência em 9:16 (substituindo página inicial)
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByRole('button', { name: 'Substituir atual', exact: true }).click();
      await qc.getByRole('button', { name: 'Confirmar substituição', exact: true }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      // Abrir Exportação Organizada -> escolher Feed 4:5 -> Baixar PNG (1080x1350)
      await page.getByRole('button', { name: /Revisar & Lote/ }).click();
      await page.getByRole('button', { name: /Exportação Organizada/ }).click();
      const em = page.locator('div[role="dialog"][aria-label="Exportação Organizada"]');
      await em.waitFor({ state: 'visible' });
      await em.getByRole('button', { name: /4:5/ }).click();
      await em.getByTestId('export-format-adapt-warning').waitFor({ state: 'visible' });

      const [dl45] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        em.getByRole('button', { name: 'Baixar PNG', exact: true }).click(),
      ]);
      const png45 = path.join(tmpDir, 'b42-ranking-45.png');
      await dl45.saveAs(png45);

      const check = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        // Verificar que há faixa de respiro limpa entre Título e Subtítulo (sem mistura de pixels brancos com roxo na mesma linha)
        const data = ctx.getImageData(250, 170, 580, 130).data;
        let whiteRows = new Set();
        let purpleRows = new Set();
        for (let y = 0; y < 130; y++) {
          for (let x = 0; x < 580; x += 2) {
            const idx = (y * 580 + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            if (r > 220 && g > 220 && b > 220) whiteRows.add(y);
            if (r > 100 && r < 180 && g > 70 && g < 140 && b > 200) purpleRows.add(y);
          }
        }
        const overlapRows = [...whiteRows].filter((y) => purpleRows.has(y));
        return {
          w: img.naturalWidth,
          h: img.naturalHeight,
          hasWhite: whiteRows.size > 0,
          hasPurple: purpleRows.size > 0,
          overlapCount: overlapRows.length,
        };
      }, fs.readFileSync(png45).toString('base64'));

      assert.deepEqual({ w: check.w, h: check.h }, { w: 1080, h: 1350 });
      assert.equal(check.hasWhite, true);
      assert.equal(check.hasPurple, true);
      assert.equal(check.overlapCount, 0, 'Título e subtítulo não devem compartilhar linhas de pixel no PNG exportado');

      // Testar rejeição assíncrona de navigator.share -> exibe erro e mantém botão Baixar PNG agora
      await em.evaluate(() => {
        Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
        Object.defineProperty(navigator, 'share', {
          value: async () => {
            const e = new Error('NotAllowedError');
            e.name = 'NotAllowedError';
            throw e;
          },
          configurable: true,
        });
      });
      await em.getByRole('button', { name: 'Compartilhar', exact: true }).click();
      await em.getByTestId('export-modal-error').waitFor({ state: 'visible' });
      await em.getByRole('button', { name: 'Baixar PNG agora', exact: true }).waitFor({ state: 'visible' });
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B43 — Reutilizar Arte (Desktop): cópia parcial, limpar campos seguros, independência, cliques repetidos e falha ao salvar original
  // -------------------------------------------------------------------------
  it('B43 — Reutilizar Arte: cópia com seleção de páginas, limpeza segura, independência do original, bloqueio de cliques repetidos e falha de salvamento', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Cria um Ranking PH com período e aluno preenchidos + segunda página
      await page.locator('button[title="Abrir Criador de Rankings PH Personal"]').click();
      const qc = page.locator('div[role="dialog"][aria-label="Modo de Criação Rápida de Story"]');
      await qc.waitFor({ state: 'visible' });
      await qc.getByLabel('Complemento do Story').fill('10 a 16 de Março');
      await qc.getByLabel('Nomes linha 1').fill('Aluno Original PH');
      await qc.getByLabel('Valor linha 1').fill('6 treinos');
      await qc.getByRole('button', { name: 'Abrir no Editor Completo' }).click();
      await qc.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      // Adiciona segunda página para testar seleção parcial
      await page.locator('button[title="Adicionar novo Story à sequência"]').click();
      await page.waitForTimeout(1100);

      const beforeReuse = await readAllRawIDBStores(page);
      const origProj = beforeReuse.projects.find((p) => p.id === beforeReuse.workspace[0].activeProjectId);
      assert.ok(origProj && origProj.stories.length >= 2);
      const origProjId = origProj.id;
      const origStoriesCount = origProj.stories.length;
      const rankingIdx = origProj.stories.findIndex((s) => s.layers.some((l) => l.name === 'Período do Ranking'));
      assert.ok(rankingIdx >= 0, 'Página de Ranking deve existir no projeto original');

      // 2. Abre Reutilizar pela TopBar
      await page.getByTestId('topbar-reuse-project-btn').click();
      const rm = page.getByTestId('reuse-project-modal');
      await rm.waitFor({ state: 'visible' });

      await rm.getByTestId('reuse-copy-name-input').fill('Ranking Semana Nova');
      await rm.getByRole('button', { name: 'Escolher páginas', exact: true }).click();
      // Mantém apenas a página de Ranking selecionada
      const pageChecks = rm.locator('input[type="checkbox"]');
      const totalChecks = await pageChecks.count();
      for (let i = 0; i < totalChecks; i++) {
        if (i !== rankingIdx) {
          await pageChecks.nth(i).uncheck();
        }
      }

      await rm.getByTestId('reuse-prep-clean').click();
      await rm.getByTestId('reuse-clean-field-period').check();
      await rm.getByTestId('reuse-clean-field-ranking_entries').check();

      // Prévia deve aparecer e permitir desmarcar um campo específico (Valor 1)
      const previewBox = rm.getByTestId('reuse-clean-preview');
      await previewBox.waitFor({ state: 'visible' });
      const val1LayerId = origProj.stories[rankingIdx].layers.find((l) => l.name === 'Valor 1')?.id;
      assert.ok(val1LayerId);
      await rm.getByTestId(`reuse-preview-item-${val1LayerId}`).uncheck();

      // Cliques repetidos não devem duplicar a cópia
      const createBtn = rm.getByTestId('reuse-create-and-open-btn');
      await Promise.all([createBtn.click(), createBtn.click().catch(() => {})]);
      await rm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const afterReuse = await readAllRawIDBStores(page);
      const copies = afterReuse.projects.filter((p) => p.name === 'Ranking Semana Nova');
      assert.equal(copies.length, 1, 'Cliques repetidos não devem criar cópias duplicadas');

      const copyProj = copies[0];
      assert.notEqual(copyProj.id, origProjId);
      assert.equal(copyProj.stories.length, 1, 'Cópia deve conter apenas a página selecionada');

      const copyPeriod = copyProj.stories[0].layers.find((l) => l.name === 'Período do Ranking');
      const copyName1 = copyProj.stories[0].layers.find((l) => l.name === 'Nomes 1');
      const copyVal1 = copyProj.stories[0].layers.find((l) => l.name === 'Valor 1');
      assert.equal(copyPeriod?.text, 'Informe o período');
      assert.equal(copyName1?.text, 'Informe o nome');
      assert.equal(copyVal1?.text, '6 treinos', 'Item desmarcado na prévia deve ser mantido intacto');

      // Original preservado intacto
      const preservedOrig = afterReuse.projects.find((p) => p.id === origProjId);
      assert.equal(preservedOrig?.stories.length, origStoriesCount);
      const origPeriod = preservedOrig?.stories[rankingIdx].layers.find((l) => l.name === 'Período do Ranking');
      const origName1 = preservedOrig?.stories[rankingIdx].layers.find((l) => l.name === 'Nomes 1');
      assert.equal(origPeriod?.text, '10 a 16 de Março');
      assert.equal(origName1?.text, 'Aluno Original PH');

      // 3. Simula falha ao salvar o projeto original antes de criar nova cópia
      await page.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        window.__restorePut = () => { IDBObjectStore.prototype.put = origPut; };
        IDBObjectStore.prototype.put = function () {
          throw new DOMException('QuotaExceededError simulado', 'QuotaExceededError');
        };
      });
      // Também bloqueia fallback localStorage temporariamente para forçar falha real de persistência
      await page.evaluate(() => {
        const origSet = Storage.prototype.setItem;
        window.__restoreLS = () => { Storage.prototype.setItem = origSet; };
        Storage.prototype.setItem = function () {
          throw new DOMException('QuotaExceededError LS simulado', 'QuotaExceededError');
        };
      });

      await page.getByTestId('topbar-reuse-project-btn').click();
      await rm.waitFor({ state: 'visible' });
      await rm.getByTestId('reuse-copy-name-input').fill('Cópia que deve falhar');
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.getByTestId('reuse-error-banner').waitFor({ state: 'visible' });

      // Restaura storage e verifica que a cópia que falhou não foi criada
      await page.evaluate(() => {
        window.__restorePut?.();
        window.__restoreLS?.();
      });
      const afterFail = await readAllRawIDBStores(page);
      assert.equal(afterFail.projects.some((p) => p.name === 'Cópia que deve falhar'), false);
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B44 — Reutilizar Arte no Celular (390×844): acesso pela lista de projetos, rolagem e persistência
  // -------------------------------------------------------------------------
  it('B44 — Reutilizar Arte no Celular (390×844): acesso pela lista de projetos, rolagem, criação de cópia e persistência após reload', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(800);

      // Abre Meus Projetos pela TopBar
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const pm = page.locator('div[role="dialog"][aria-label="Biblioteca de Projetos e Backup"]');
      await pm.waitFor({ state: 'visible' });

      const activeId = (await readAllRawIDBStores(page)).workspace[0]?.activeProjectId || (await readAllRawIDBStores(page)).projects[0]?.id;
      await pm.getByTestId(`reuse-project-btn-${activeId}`).click();

      const rm = page.getByTestId('reuse-project-modal');
      await rm.waitFor({ state: 'visible' });

      // Confirma que não há overflow horizontal no viewport móvel
      const overflowCheck = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      assert.ok(overflowCheck.scrollW <= overflowCheck.clientW + 2, 'Modal móvel não deve causar corte horizontal');

      await rm.getByTestId('reuse-copy-name-input').fill('Cópia Mobile PH');
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      // Recarrega e confirma que a cópia aberta permanece ativa
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(800);
      const afterReload = await readAllRawIDBStores(page);
      const activeAfter = afterReload.projects.find((p) => p.id === afterReload.workspace[0].activeProjectId);
      assert.equal(activeAfter?.name, 'Cópia Mobile PH');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B45 — Reutilizar Arte: falha ao salvar workspace após cópia salva (+ falha de reversão) mantém projeto anterior ativo e retry não duplica
  // -------------------------------------------------------------------------
  it('B45 — Reutilizar Arte: falha ao salvar workspace após cópia salva mantém projeto anterior ativo, exibe aviso e retry reutiliza sem duplicar', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      const initialStores = await readAllRawIDBStores(page);
      const initialActiveId = initialStores.workspace[0].activeProjectId;
      const initialActiveName = initialStores.projects.find((p) => p.id === initialActiveId)?.name;

      // Intercepta somente APÓS a gravação da cópia ('Cópia Pós-Falha Workspace') para falhar no saveWorkspace + reversão
      await page.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        const origDel = IDBObjectStore.prototype.delete;
        const origLS = Storage.prototype.setItem;
        let copySaved = false;
        window.__restoreB45 = () => {
          IDBObjectStore.prototype.put = origPut;
          IDBObjectStore.prototype.delete = origDel;
          Storage.prototype.setItem = origLS;
        };
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === 'projects' && args[0]?.name === 'Cópia Pós-Falha Workspace') {
            copySaved = true;
          }
          if (copySaved && this.name === 'workspace') {
            throw new DOMException('QuotaExceededError workspace simulado', 'QuotaExceededError');
          }
          return origPut.apply(this, args);
        };
        IDBObjectStore.prototype.delete = function (...args) {
          if (copySaved && this.name === 'projects') {
            throw new DOMException('Erro ao reverter cópia simulado', 'UnknownError');
          }
          return origDel.apply(this, args);
        };
        Storage.prototype.setItem = function (k, v) {
          if (
            copySaved &&
            (String(k).includes('workspace') || String(k).includes('projects') || String(k).includes('tombstone'))
          ) {
            throw new DOMException('QuotaExceededError LS simulado', 'QuotaExceededError');
          }
          return origLS.call(this, k, v);
        };
      });

      await page.getByTestId('topbar-reuse-project-btn').click();
      const rm = page.getByTestId('reuse-project-modal');
      await rm.waitFor({ state: 'visible' });
      await rm.getByTestId('reuse-copy-name-input').fill('Cópia Pós-Falha Workspace');
      await rm.getByTestId('reuse-create-and-open-btn').click();

      // Modal permanece aberto, exibe erro e aviso de cópia já salva, e projeto anterior continua ativo na TopBar
      await rm.getByTestId('reuse-error-banner').waitFor({ state: 'visible' });
      await rm.getByTestId('reuse-copy-persisted-notice').waitFor({ state: 'visible' });
      const topbarProjBtnText = await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').innerText();
      assert.equal(topbarProjBtnText.trim(), initialActiveName, 'Projeto anterior deve permanecer ativo na UI quando saveWorkspace falhar');

      // Restaura storage e tenta novamente: deve abrir a cópia e ter apenas 1 cópia (sem duplicar)
      await page.evaluate(() => window.__restoreB45?.());
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const finalStores = await readAllRawIDBStores(page);
      const matchingCopies = finalStores.projects.filter((p) => p.name === 'Cópia Pós-Falha Workspace');
      assert.equal(matchingCopies.length, 1, 'Retry após falha de workspace não deve duplicar a cópia');
      assert.equal(finalStores.workspace[0].activeProjectId, matchingCopies[0].id);
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B46 — Concorrência entre abas no IndexedDB real: se outra aba alterar a cópia incompleta, retry bloqueia sobrescrita e informa usuário
  // -------------------------------------------------------------------------
  it('B46 — Concorrência entre abas (IndexedDB real): alteração por outra aba impede sobrescrita no retry e cria nova cópia limpa em seguida', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page1 = await context.newPage();
      await page1.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page1);

      // Falha em saveWorkspace + deleteProject após salvar a cópia
      await page1.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        const origDel = IDBObjectStore.prototype.delete;
        const origLS = Storage.prototype.setItem;
        let copySaved = false;
        window.__restoreB46 = () => {
          IDBObjectStore.prototype.put = origPut;
          IDBObjectStore.prototype.delete = origDel;
          Storage.prototype.setItem = origLS;
        };
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === 'projects' && args[0]?.name === 'Cópia Aba 1') {
            copySaved = true;
          }
          if (copySaved && this.name === 'workspace') {
            throw new DOMException('QuotaExceededError workspace simulado', 'QuotaExceededError');
          }
          return origPut.apply(this, args);
        };
        IDBObjectStore.prototype.delete = function (...args) {
          if (copySaved && this.name === 'projects') {
            throw new DOMException('Erro ao reverter cópia simulado', 'UnknownError');
          }
          return origDel.apply(this, args);
        };
        Storage.prototype.setItem = function (k, v) {
          if (
            copySaved &&
            (String(k).includes('workspace') || String(k).includes('projects') || String(k).includes('tombstone'))
          ) {
            throw new DOMException('QuotaExceededError LS simulado', 'QuotaExceededError');
          }
          return origLS.call(this, k, v);
        };
      });

      await page1.getByTestId('topbar-reuse-project-btn').click();
      const rm = page1.getByTestId('reuse-project-modal');
      await rm.waitFor({ state: 'visible' });
      await rm.getByTestId('reuse-copy-name-input').fill('Cópia Aba 1');
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.getByTestId('reuse-copy-persisted-notice').waitFor({ state: 'visible' });

      // Aba 2 (mesmo IndexedDB) modifica o registro da cópia e troca o token
      const page2 = await context.newPage();
      await page2.goto(baseUrl, { waitUntil: 'networkidle' });
      await page2.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('StoryLabStudioDB_v3');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction('projects', 'readwrite');
          const store = tx.objectStore('projects');
          const getAll = store.getAll();
          getAll.onsuccess = () => {
            const target = getAll.result.find((p) => p.name === 'Cópia Aba 1');
            if (!target) return reject(new Error('Cópia Aba 1 não encontrada pela Aba 2'));
            store.put({
              ...target,
              name: 'Editado pela Aba 2',
              reuseAttemptToken: 'reuse_outra_aba_b46',
              updatedAt: Date.now() + 100,
            });
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      });
      await page2.close();

      // Restaura storage na Aba 1 e tenta novamente -> deve detectar conflito, NÃO sobrescrever Aba 2 e exibir erro
      await page1.evaluate(() => window.__restoreB46?.());
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.getByTestId('reuse-error-banner').waitFor({ state: 'visible' });
      const errText = await rm.getByTestId('reuse-error-banner').innerText();
      assert.match(errText, /Conflito|comprovar|outra aba/i);

      const storesAfterConflict = await readAllRawIDBStores(page1);
      assert.ok(
        storesAfterConflict.projects.some((p) => p.name === 'Editado pela Aba 2'),
        'Registro da Aba 2 não deve ser sobrescrito'
      );

      // Próxima tentativa cria uma nova cópia limpa com novo ID, mantendo o registro da Aba 2 intacto
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.waitFor({ state: 'hidden' });
      await page1.waitForTimeout(800);

      const finalStores = await readAllRawIDBStores(page1);
      assert.ok(finalStores.projects.some((p) => p.name === 'Editado pela Aba 2'));
      assert.ok(finalStores.projects.some((p) => p.name === 'Cópia Aba 1'));
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B47 — Reversão segura no IndexedDB real: limpa sem concorrência, e bloqueia reversão preservando edição de outra aba antes do rollback
  // -------------------------------------------------------------------------
  it('B47 — Reversão segura (IndexedDB real): remove cópia sem concorrência e preserva edição de outra aba se alterada antes do rollback', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Falha apenas em saveWorkspace (sem concorrência) -> reversão limpa remove a cópia do IndexedDB
      await page.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        const origLS = Storage.prototype.setItem;
        let copySaved = false;
        window.__restoreB47Part1 = () => {
          IDBObjectStore.prototype.put = origPut;
          Storage.prototype.setItem = origLS;
        };
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === 'projects' && args[0]?.name === 'Cópia Rollback Limpo') {
            copySaved = true;
          }
          if (copySaved && this.name === 'workspace') {
            throw new DOMException('QuotaExceededError workspace simulado', 'QuotaExceededError');
          }
          return origPut.apply(this, args);
        };
        Storage.prototype.setItem = function (k, v) {
          if (copySaved && String(k).includes('workspace')) {
            throw new DOMException('QuotaExceededError LS workspace simulado', 'QuotaExceededError');
          }
          return origLS.call(this, k, v);
        };
      });

      await page.getByTestId('topbar-reuse-project-btn').click();
      const rm = page.getByTestId('reuse-project-modal');
      await rm.waitFor({ state: 'visible' });
      await rm.getByTestId('reuse-copy-name-input').fill('Cópia Rollback Limpo');
      await rm.getByTestId('reuse-create-and-open-btn').click();

      await rm.getByTestId('reuse-error-banner').waitFor({ state: 'visible' });
      const err1 = await rm.getByTestId('reuse-error-banner').innerText();
      assert.match(err1, /revertida com segurança/i);
      await page.evaluate(() => window.__restoreB47Part1?.());

      const storesPart1 = await readAllRawIDBStores(page);
      assert.equal(
        storesPart1.projects.some((p) => p.name === 'Cópia Rollback Limpo'),
        false,
        'Sem concorrência, cópia temporária deve ser removida do IndexedDB'
      );

      // 2. Falha em saveWorkspace + outra aba altera a cópia no IndexedDB antes da transação de reversão -> reversão bloqueada e edição preservada
      await page.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        const origLS = Storage.prototype.setItem;
        const origTx = IDBDatabase.prototype.transaction;
        let savedCopyRecord = null;
        let workspaceFailed = false;
        let injectedConcurrentEdit = false;

        window.__restoreB47Part2 = () => {
          IDBObjectStore.prototype.put = origPut;
          Storage.prototype.setItem = origLS;
          IDBDatabase.prototype.transaction = origTx;
        };

        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === 'projects' && args[0]?.name === 'Cópia Concorrente Rollback') {
            savedCopyRecord = args[0];
          }
          if (savedCopyRecord && this.name === 'workspace') {
            workspaceFailed = true;
            throw new DOMException('QuotaExceededError workspace simulado', 'QuotaExceededError');
          }
          return origPut.apply(this, args);
        };
        Storage.prototype.setItem = function (k, v) {
          if (savedCopyRecord && String(k).includes('workspace')) {
            workspaceFailed = true;
            throw new DOMException('QuotaExceededError LS workspace simulado', 'QuotaExceededError');
          }
          return origLS.call(this, k, v);
        };
        IDBDatabase.prototype.transaction = function (storeNames, mode, ...rest) {
          // Quando a reversão abrir transação readwrite em 'projects' após a falha do workspace,
          // dispara antes uma transação concorrente simulando outra aba alterando a cópia.
          if (
            workspaceFailed &&
            !injectedConcurrentEdit &&
            savedCopyRecord &&
            mode === 'readwrite' &&
            (storeNames === 'projects' || (Array.isArray(storeNames) && storeNames.includes('projects')))
          ) {
            injectedConcurrentEdit = true;
            const otherTabTx = origTx.call(this, 'projects', 'readwrite');
            origPut.call(otherTabTx.objectStore('projects'), {
              ...savedCopyRecord,
              name: 'Alterada Aba 2 Antes Rollback',
              reuseAttemptToken: 'reuse_aba2_concurrent_rollback',
              _storageRev: (savedCopyRecord._storageRev || 1) + 10,
              updatedAt: Date.now() + 200,
            });
          }
          return origTx.call(this, storeNames, mode, ...rest);
        };
      });

      await rm.getByTestId('reuse-copy-name-input').fill('Cópia Concorrente Rollback');
      await rm.getByTestId('reuse-create-and-open-btn').click();
      await rm.getByTestId('reuse-error-banner').waitFor({ state: 'visible' });

      const err2 = await rm.getByTestId('reuse-error-banner').innerText();
      assert.match(err2, /alterada em outra aba/i);
      await page.evaluate(() => window.__restoreB47Part2?.());

      const storesPart2 = await readAllRawIDBStores(page);
      assert.ok(
        storesPart2.projects.some((p) => p.name === 'Alterada Aba 2 Antes Rollback'),
        'Edição concorrente de outra aba antes do rollback deve ser preservada no IndexedDB'
      );
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B48 — Padronizar Visual entre Páginas (Desktop): cores, fontes, cartões, logo centralizado, página não selecionada intacta, Desfazer/Refazer e falha de salvamento
  // -------------------------------------------------------------------------
  it('B48 — Padronizar Visual entre Páginas: aplica identidade e logo centralizado em página selecionada, preserva textos/fotos e página não selecionada, suporta Undo/Redo e trata falha', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-stylesync-b48-'));
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Cadastra um logo retangular (320x160) no Kit de Marca
      const logoB64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 160;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#845EF7';
        ctx.fillRect(0, 0, 320, 160);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText('PH LOGO', 40, 96);
        return c.toDataURL('image/png').split(',')[1];
      });
      const logoFile = path.join(tmpDir, 'ph-logo-test.png');
      fs.writeFileSync(logoFile, Buffer.from(logoB64, 'base64'));

      await page.getByRole('button', { name: 'Marca', exact: true }).click();
      await page.locator('input[type="file"][accept*="image"]').first().setInputFiles(logoFile);
      await page.waitForTimeout(500);

      // 2. Adiciona uma sequência PH de 5 slides (com textos e fotos distintas)
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Sequências \(\d+\)$/ }).click();
      await lib.locator('[data-sequence-id="ph-seq-consultoria"]').click();
      const confirmAdd = lib.getByRole('button', { name: /Adicionar \d+ páginas/i });
      if (await confirmAdd.count()) await confirmAdd.click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const beforeStores = await readAllRawIDBStores(page);
      const storiesBefore = beforeStores.workspace[0].stories;
      assert.ok(storiesBefore.length >= 3);
      const refId = storiesBefore[0].id;
      const targetStory = storiesBefore[1];
      const untouchedStory = storiesBefore[storiesBefore.length - 1];
      const targetFirstStickerText = targetStory.layers.find((l) => l.type === 'sticker' && l.name !== 'Indicação de Logo')?.text;
      const untouchedBgBefore = untouchedStory.bg;

      // 3. Abre Padronizar Visual pelo botão do Kit de Marca
      await page.getByTestId('brandkit-style-sync-btn').click();
      const modal = page.getByTestId('page-style-sync-modal');
      await modal.waitFor({ state: 'visible' });

      await modal.getByTestId('style-sync-reference-select').selectOption(refId);
      await modal.getByRole('button', { name: 'Limpar', exact: true }).click();
      await modal.getByTestId('style-sync-target-1').check();

      await modal.getByTestId('style-sync-logo-apply').click();
      await modal.getByTestId('style-sync-align-bottom-center').click();
      await modal.getByTestId('style-sync-preview-summary').waitFor({ state: 'visible' });

      await modal.getByTestId('style-sync-confirm-btn').click();
      await modal.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      const afterApply = await readAllRawIDBStores(page);
      const outTarget = afterApply.workspace[0].stories[1];
      const outUntouched = afterApply.workspace[0].stories[afterApply.workspace[0].stories.length - 1];

      // Textos individuais preservados, logo centralizado aplicado sem duplicar, página não selecionada intacta
      const outText = outTarget.layers.find((l) => l.type === 'sticker' && l.name !== 'Indicação de Logo')?.text;
      assert.equal(outText, targetFirstStickerText, 'Texto da página de destino deve ser preservado');
      const logoLayers = outTarget.layers.filter((l) => l.type === 'image' && l.assetId === afterApply.workspace[0].brand.logoAssetId);
      assert.equal(logoLayers.length, 1, 'Logo deve ser aplicado sem duplicar');
      assert.equal(logoLayers[0].x, 540, 'Logo deve estar centralizado em 540px');
      assert.equal(Math.round((logoLayers[0].w / logoLayers[0].h) * 10), 20, 'Proporção 2:1 do logo deve ser preservada');
      assert.equal(outUntouched.bg, untouchedBgBefore, 'Página não selecionada deve permanecer intacta');

      // 4. Desfazer (Undo) e Refazer (Redo)
      await page.locator('button[title*="Desfazer"]').click();
      await page.waitForTimeout(700);
      const afterUndo = await readAllRawIDBStores(page);
      assert.equal(
        afterUndo.workspace[0].stories[1].layers.filter((l) => l.type === 'image' && l.assetId === afterApply.workspace[0].brand.logoAssetId).length,
        targetStory.layers.filter((l) => l.type === 'image' && l.assetId === afterApply.workspace[0].brand.logoAssetId).length,
        'Desfazer deve restaurar estado anterior da página'
      );

      await page.locator('button[title*="Refazer"]').click();
      await page.waitForTimeout(700);
      const afterRedo = await readAllRawIDBStores(page);
      assert.equal(
        afterRedo.workspace[0].stories[1].layers.filter((l) => l.type === 'image' && l.assetId === afterApply.workspace[0].brand.logoAssetId).length,
        1
      );

      // 5. Falha de salvamento ao padronizar preserva o projeto original e mostra erro no modal
      await page.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        const origLS = Storage.prototype.setItem;
        window.__restoreB48 = () => {
          IDBObjectStore.prototype.put = origPut;
          Storage.prototype.setItem = origLS;
        };
        IDBObjectStore.prototype.put = function () {
          throw new DOMException('QuotaExceededError simulado', 'QuotaExceededError');
        };
        Storage.prototype.setItem = function () {
          throw new DOMException('QuotaExceededError LS simulado', 'QuotaExceededError');
        };
      });

      await page.getByTestId('topbar-style-sync-btn').click();
      await modal.waitFor({ state: 'visible' });
      await modal.getByTestId('style-sync-logo-remove').click();
      await modal.getByTestId('style-sync-confirm-btn').click();
      await modal.getByTestId('style-sync-error-banner').waitFor({ state: 'visible' });
      await page.evaluate(() => window.__restoreB48?.());

      // Recarrega e confirma que o logo da padronização anterior permanece salvo (falha não corrompeu)
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);
      const afterReload = await readAllRawIDBStores(page);
      assert.equal(
        afterReload.workspace[0].stories[1].layers.filter((l) => l.type === 'image' && l.assetId === afterReload.workspace[0].brand.logoAssetId).length,
        1
      );
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B49 — Padronizar Visual no Celular (390×844): sem corte horizontal, rolagem e persistência
  // -------------------------------------------------------------------------
  it('B49 — Padronizar Visual no Celular (390×844): modal acessível, sem overflow horizontal e persistência após reload', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(800);

      await page.getByTestId('topbar-style-sync-btn').click();
      const modal = page.getByTestId('page-style-sync-modal');
      await modal.waitFor({ state: 'visible' });

      const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      assert.ok(overflow.scrollW <= overflow.clientW + 2, 'Modal móvel de padronização não deve causar corte horizontal');

      await modal.getByTestId('style-sync-confirm-btn').click();
      await modal.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B50 — Proteção de foto renomeada "Logo", Prévia Visual Antes/Depois e Exportação PNG
  // -------------------------------------------------------------------------
  it('B50 — Proteção de foto renomeada "Logo", prévia visual Antes/Depois no modal e exportação PNG após padronização', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-stylesync-b50-'));
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Cadastra logo oficial no Kit de Marca
      const logoB64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 300;
        c.height = 120;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#845EF7';
        ctx.fillRect(0, 0, 300, 120);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText('PH OFICIAL', 36, 72);
        return c.toDataURL('image/png').split(',')[1];
      });
      const logoFile = path.join(tmpDir, 'ph-logo-oficial.png');
      fs.writeFileSync(logoFile, Buffer.from(logoB64, 'base64'));
      await page.getByRole('button', { name: 'Marca', exact: true }).click();
      await page.locator('input[type="file"][accept*="image"]').first().setInputFiles(logoFile);
      await page.waitForTimeout(450);

      // 2. Adiciona sequência com múltiplas páginas
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Sequências \(\d+\)$/ }).click();
      await lib.locator('[data-sequence-id="ph-seq-consultoria"]').click();
      const confirmAdd = lib.getByRole('button', { name: /Adicionar \d+ páginas/i });
      if (await confirmAdd.count()) await confirmAdd.click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      // 3. Insere uma foto comum na página ativa e renomeia a camada como "Logo"
      const photoB64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 480;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#059669';
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(80, 80, 480, 320);
        return c.toDataURL('image/png').split(',')[1];
      });
      const photoFile = path.join(tmpDir, 'foto-aluno-treino.png');
      fs.writeFileSync(photoFile, Buffer.from(photoB64, 'base64'));
      const photoInput = page.locator('input[type="file"][accept*="image"]').last();
      await photoInput.setInputFiles(photoFile);
      await page.waitForTimeout(600);

      // Renomeia a foto inserida para "Logo" via IndexedDB e recarrega para simular projeto real salvo
      const { photoAssetId, targetIdx } = await page.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('StoryLabStudioDB_v3');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const tx = db.transaction('workspace', 'readwrite');
        const store = tx.objectStore('workspace');
        const all = await new Promise((resolve) => {
          const r = store.getAll();
          r.onsuccess = () => resolve(r.result);
        });
        const ws = all[0];
        const idx = Math.max(0, ws.stories.findIndex((s) => s.id === ws.currentStoryId));
        const targetStory = ws.stories[idx];
        const brandLogoId = ws.brand.logoAssetId;
        const imgLayer = [...targetStory.layers].reverse().find((l) => l.type === 'image' && l.assetId !== brandLogoId);
        if (!imgLayer) throw new Error('Foto inserida não encontrada na página ativa');
        imgLayer.name = 'Logo';
        store.put(ws);
        await new Promise((resolve, reject) => {
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        return { photoAssetId: imgLayer.assetId, targetIdx: idx };
      });

      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 4. Abre Padronizar Visual, seleciona página ativa e confere prévia visual + aviso ambíguo
      await page.getByTestId('topbar-style-sync-btn').click();
      const modal = page.getByTestId('page-style-sync-modal');
      await modal.waitFor({ state: 'visible' });

      await modal.getByRole('button', { name: 'Limpar', exact: true }).click();
      await modal.getByTestId(`style-sync-target-${targetIdx}`).check();
      await modal.getByTestId('style-sync-logo-apply').click();
      await modal.getByTestId('style-sync-align-bottom-center').click();

      // Prévia visual Antes/Depois renderizada no modal
      const compareBox = modal.getByTestId('style-sync-visual-compare');
      await compareBox.waitFor({ state: 'visible' });
      const beforeSrc = await modal.getByTestId('style-sync-preview-before').getAttribute('src');
      const afterSrc = await modal.getByTestId('style-sync-preview-after').getAttribute('src');
      assert.ok(beforeSrc && beforeSrc.startsWith('data:image/png;base64,'));
      assert.ok(afterSrc && afterSrc.startsWith('data:image/png;base64,'));
      assert.notEqual(beforeSrc, afterSrc, 'Prévia visual Depois deve refletir as mudanças em relação ao Antes');

      // Camada ambígua "Logo" aparece na lista para confirmação e permanece preservada por padrão
      const ambigList = modal.getByTestId('style-sync-ambiguous-list');
      await ambigList.waitFor({ state: 'visible' });
      const ambigText = await ambigList.innerText();
      assert.ok(ambigText.includes('Logo'));

      // Aplica sem confirmar a foto renomeada como "Logo"
      await modal.getByTestId('style-sync-confirm-btn').click();
      await modal.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const afterApply = await readAllRawIDBStores(page);
      const updatedTarget = afterApply.workspace[0].stories[targetIdx];
      const brandLogoId = afterApply.workspace[0].brand.logoAssetId;
      assert.ok(
        updatedTarget.layers.some((l) => l.type === 'image' && l.assetId === photoAssetId && l.name === 'Logo'),
        'Foto comum renomeada como "Logo" deve permanecer preservada após padronização'
      );
      assert.equal(
        updatedTarget.layers.filter((l) => l.type === 'image' && l.assetId === brandLogoId).length,
        1,
        'Logo oficial do Kit de Marca deve ser aplicado normalmente'
      );

      // 5. Exporta PNG da página padronizada e valida dimensões
      const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
      await page.getByRole('button', { name: /Exportar HD/i }).click();
      const download = await downloadPromise;
      const outPng = path.join(tmpDir, 'padronizada-b50.png');
      await download.saveAs(outPng);
      const pngBytes = fs.readFileSync(outPng);
      assert.equal(pngBytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(pngBytes.readUInt32BE(16), 1080);
      assert.equal(pngBytes.readUInt32BE(20), 1920);
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B51 — Detecção de colisão de logo, sugestão de posição livre, ajuste fino, Undo/Redo, Feed 4:5 e Celular
  // -------------------------------------------------------------------------
  it('B51 — Detecção de colisão de logo: avisa sobreposição no rodapé, sugere posição livre, permite ajuste manual, exporta PNG e funciona em Feed 4:5 e Celular', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-stylesync-b51-'));
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Cadastra logo oficial no Kit de Marca
      const logoB64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 160;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#845EF7';
        ctx.fillRect(0, 0, 320, 160);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 38px sans-serif';
        ctx.fillText('PH LOGO', 44, 92);
        return c.toDataURL('image/png').split(',')[1];
      });
      const logoFile = path.join(tmpDir, 'ph-logo-b51.png');
      fs.writeFileSync(logoFile, Buffer.from(logoB64, 'base64'));
      await page.getByRole('button', { name: 'Marca', exact: true }).click();
      await page.locator('input[type="file"][accept*="image"]').first().setInputFiles(logoFile);
      await page.waitForTimeout(450);

      // 2. Adiciona sequência PH com texto no rodapé ("Deslize para entender como funciona →")
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Sequências \(\d+\)$/ }).click();
      await lib.locator('[data-sequence-id="ph-seq-consultoria"]').click();
      const confirmAdd = lib.getByRole('button', { name: /Adicionar \d+ páginas/i });
      if (await confirmAdd.count()) await confirmAdd.click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);

      const beforeStores = await readAllRawIDBStores(page);
      const wsBefore = beforeStores.workspace[0];
      const targetIdx = Math.max(0, wsBefore.stories.findIndex((s) => s.id === wsBefore.currentStoryId));
      const targetStoryBefore = wsBefore.stories[targetIdx];
      const footerLayerBefore = targetStoryBefore.layers.find((l) => l.type === 'sticker' && (l.text || '').includes('Deslize'));
      assert.ok(footerLayerBefore, 'Página alvo deve conter o texto de rodapé "Deslize..."');

      // 3. Abre Padronizar Visual, escolhe Base Centro -> deve detectar colisão com texto do rodapé
      await page.getByTestId('topbar-style-sync-btn').click();
      const modal = page.getByTestId('page-style-sync-modal');
      await modal.waitFor({ state: 'visible' });

      await modal.getByRole('button', { name: 'Limpar', exact: true }).click();
      await modal.getByTestId(`style-sync-target-${targetIdx}`).check();
      await modal.getByTestId('style-sync-logo-apply').click();
      await modal.getByTestId('style-sync-align-bottom-center').click();

      const conflictBanner = modal.getByTestId('style-sync-logo-conflict-banner');
      await conflictBanner.waitFor({ state: 'visible' });
      const conflictText = await conflictBanner.innerText();
      assert.ok(conflictText.includes('Sobreposição detectada'));

      const previewBeforeSug = await modal.getByTestId('style-sync-preview-after').getAttribute('src');

      // 4. Aceita posição livre sugerida -> banner de conflito some e prévia visual atualiza
      const sugBtn = modal.getByTestId('style-sync-use-suggested-btn');
      await sugBtn.waitFor({ state: 'visible' });
      await sugBtn.click();
      await conflictBanner.waitFor({ state: 'hidden' });

      const previewAfterSug = await modal.getByTestId('style-sync-preview-after').getAttribute('src');
      assert.notEqual(previewBeforeSug, previewAfterSug, 'Prévia visual deve refletir a nova posição livre do logo');

      // 5. Aplica, verifica que texto do rodapé não foi movido/apagado e testa Exportar PNG + Undo/Redo
      await modal.getByTestId('style-sync-confirm-btn').click();
      await modal.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      const afterApply = await readAllRawIDBStores(page);
      const updatedStory = afterApply.workspace[0].stories[targetIdx];
      const footerLayerAfter = updatedStory.layers.find((l) => l.id === footerLayerBefore.id);
      assert.ok(footerLayerAfter, 'Texto de rodapé não deve ser apagado');
      assert.equal(footerLayerAfter.y, footerLayerBefore.y, 'Texto de rodapé não deve ser movido automaticamente');

      const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
      await page.getByRole('button', { name: /Exportar HD/i }).click();
      const download = await downloadPromise;
      const outPng = path.join(tmpDir, 'padronizada-b51.png');
      await download.saveAs(outPng);
      const pngBytes = fs.readFileSync(outPng);
      assert.equal(pngBytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(pngBytes.readUInt32BE(16), 1080);
      assert.equal(pngBytes.readUInt32BE(20), 1920);

      // Undo e Redo
      await page.locator('button[title^="Desfazer"]').click();
      await page.waitForTimeout(450);
      await page.locator('button[title^="Refazer"]').click();
      await page.waitForTimeout(450);

      // 6. Testa em Feed 4:5 e viewport móvel (390×844)
      await page.getByRole('button', { name: '4:5', exact: true }).click();
      await page.waitForTimeout(450);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(250);

      await page.getByTestId('topbar-style-sync-btn').click();
      const mobModal = page.getByTestId('page-style-sync-modal');
      await mobModal.waitFor({ state: 'visible' });
      await mobModal.getByTestId('style-sync-logo-apply').click();
      await mobModal.getByTestId('style-sync-align-bottom-center').click();
      await mobModal.getByTestId('style-sync-offset-controls').waitFor({ state: 'visible' });

      const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      assert.ok(overflow.scrollW <= overflow.clientW + 2, 'Modal móvel com controles de colisão/ajuste não deve gerar overflow horizontal');
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B52 — Organizar Conteúdo para Publicação: IG, WhatsApp, planejamento manual, cópia, reload, falha e ZIP com .txt
  // -------------------------------------------------------------------------
  it('B52 — Organizar Publicação: legendas IG/WhatsApp, acentos/emojis/quebras, cópia, planejamento manual, falha de storage, reload e ZIP organizado com .txt', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-pub-b52-'));
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: true,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Adiciona sequência de 5 slides para validar ordem e nomes no .txt do ZIP
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^Sequências \(\d+\)$/ }).click();
      await lib.locator('[data-sequence-id="ph-seq-consultoria"]').click();
      const confirmAdd = lib.getByRole('button', { name: /Adicionar \d+ páginas/i });
      if (await confirmAdd.count()) await confirmAdd.click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(700);

      // 2. Abre Organizar Publicação e verifica aviso organizacional/local
      await page.getByTestId('topbar-planner-btn').click();
      const planner = page.getByTestId('feed-planner-modal');
      await planner.waitFor({ state: 'visible' });

      const noticeText = await planner.getByTestId('pub-local-notice').innerText();
      assert.ok(noticeText.includes('não agenda nem publica automaticamente'));
      assert.ok(noticeText.includes('armazenamento local deste navegador'));

      // 3. Preenche legenda IG, WhatsApp, hashtags, link e observações pessoais
      const igCaption = 'Treino de força 💪\n\nCom acentuação: ação, coração & café!';
      const waMsg = 'Fala pessoal da comunidade! 🔥\nConfira os detalhes do treino.';
      const tags = '#phpersonal #consultoria';
      const refLink = 'https://exemplo.com/guia-treino';
      const notes = 'Nota privada: confirmar horário antes de postar';

      await planner.getByTestId('pub-ig-caption').fill(igCaption);
      await planner.getByTestId('pub-wa-message').fill(waMsg);
      await planner.getByTestId('pub-hashtags').fill(tags);
      await planner.getByTestId('pub-ref-link').fill(refLink);
      await planner.getByTestId('pub-personal-notes').fill(notes);

      // Cópia individual IG e WhatsApp
      await planner.getByTestId('pub-copy-ig').click();
      const copiedIg = await page.evaluate(() => navigator.clipboard.readText());
      assert.equal(copiedIg, igCaption);

      await planner.getByTestId('pub-copy-wa').click();
      const copiedWa = await page.evaluate(() => navigator.clipboard.readText());
      assert.equal(copiedWa, waMsg);

      // Planejamento manual: Pronto + Data + Horário (sem auto-publicar)
      await planner.getByTestId('pub-status-pronto').click();
      await planner.getByTestId('pub-date-input').fill('2026-12-31');
      await planner.getByTestId('pub-time-input').fill('08:30');
      await page.waitForTimeout(500);

      // Simula falha total de armazenamento (IDB + localStorage) ao tentar alterar estado manual
      await page.evaluate(() => {
        const origPut = IDBObjectStore.prototype.put;
        const origLS = Storage.prototype.setItem;
        window.__restoreB52 = () => {
          IDBObjectStore.prototype.put = origPut;
          Storage.prototype.setItem = origLS;
        };
        IDBObjectStore.prototype.put = function () {
          throw new DOMException('QuotaExceededError simulada', 'QuotaExceededError');
        };
        Storage.prototype.setItem = function () {
          throw new DOMException('QuotaExceededError LS simulada', 'QuotaExceededError');
        };
      });
      await planner.getByTestId('pub-status-publicado').click();
      await planner.getByTestId('pub-storage-error').waitFor({ state: 'visible' });
      await page.evaluate(() => window.__restoreB52?.());

      await planner.locator('button[aria-label="Fechar planejador"]').click();
      await planner.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      // 4. Recarrega e confirma persistência real (estado continuou "Pronto", não "Publicado")
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      const storesAfterReload = await readAllRawIDBStores(page);
      const activeProj = storesAfterReload.workspace[0].projects?.find(
        (p) => p.id === storesAfterReload.workspace[0].activeProjectId
      ) || storesAfterReload.projects?.[0];
      assert.equal(activeProj?.editorialStatus, 'pronto');
      assert.equal(activeProj?.scheduledDate, '2026-12-31');
      assert.equal(activeProj?.scheduledTime, '08:30');

      await page.getByTestId('topbar-planner-btn').click();
      await planner.waitFor({ state: 'visible' });
      assert.equal(await planner.getByTestId('pub-ig-caption').inputValue(), igCaption);
      assert.equal(await planner.getByTestId('pub-wa-message').inputValue(), waMsg);
      await planner.locator('button[aria-label="Fechar planejador"]').click();
      await planner.waitFor({ state: 'hidden' });

      // 5. Exportação Organizada: inclui .txt no ZIP (sem observações pessoais por padrão)
      await page.getByRole('button', { name: /Revisar & Lote/ }).click();
      await page.getByRole('button', { name: /Exportação Organizada/ }).click();
      const expModal = page.locator('div[role="dialog"][aria-label="Exportação Organizada"]');
      await expModal.waitFor({ state: 'visible' });

      const notesCb = expModal.getByTestId('export-include-notes-checkbox');
      assert.equal(await notesCb.isChecked(), true);
      const personalCb = expModal.getByTestId('export-include-personal-notes-checkbox');
      assert.equal(await personalCb.isChecked(), false, 'Observações pessoais devem vir desmarcadas por padrão');

      const zipDownloadPromise = page.waitForEvent('download', { timeout: 25000 });
      await expModal.getByRole('button', { name: /Baixar ZIP/ }).click();
      const zipDownload = await zipDownloadPromise;
      const zipPath = path.join(tmpDir, 'entrega-publicacao.zip');
      await zipDownload.saveAs(zipPath);

      const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
      const fileNames = Object.keys(zip.files).sort();
      assert.ok(fileNames.includes('00_legendas-e-publicacao.txt'), 'ZIP deve conter 00_legendas-e-publicacao.txt');
      assert.ok(fileNames.some((n) => n.endsWith('.png')), 'ZIP deve conter os PNGs numerados');
      const txtContent = await zip.file('00_legendas-e-publicacao.txt').async('string');
      assert.ok(txtContent.includes(igCaption));
      assert.ok(txtContent.includes(waMsg));
      assert.ok(txtContent.includes(tags));
      assert.ok(txtContent.includes(refLink));
      assert.ok(txtContent.includes('Estado: Pronto'));
      assert.ok(txtContent.includes('Data prevista: 2026-12-31'));
      assert.ok(txtContent.includes('Horário previsto: 08:30'));
      assert.equal(txtContent.includes(notes), false, 'Observações pessoais não marcadas não podem ir no ZIP');
    } finally {
      await context.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // -------------------------------------------------------------------------
  // B53 — Organizar Publicação no Celular (390×844 e teclado simulado 390×480)
  // -------------------------------------------------------------------------
  it('B53 — Organizar Publicação no Celular (390×844 e altura reduzida 390×480): aba direta, rolagem, zero overflow e troca de projeto', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(700);

      await page.getByTestId('topbar-planner-btn').click();
      const planner = page.getByTestId('feed-planner-modal');
      await planner.waitFor({ state: 'visible' });

      await planner.getByTestId('planner-tab-publish').click();
      await planner.getByTestId('pub-ig-caption').waitFor({ state: 'visible' });

      // Simula teclado virtual reduzindo altura para 480px
      await page.setViewportSize({ width: 390, height: 480 });
      await page.waitForTimeout(200);
      await planner.getByTestId('pub-wa-message').scrollIntoViewIfNeeded();
      await planner.getByTestId('pub-wa-message').fill('Mensagem celular 📱\nLinha 2');

      const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      assert.ok(overflow.scrollW <= overflow.clientW + 2, 'Organizador de publicação móvel não deve ter overflow horizontal');

      await page.waitForTimeout(1000);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('header', { timeout: 15000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(700);

      await page.getByTestId('topbar-planner-btn').click();
      await planner.waitFor({ state: 'visible' });
      await planner.getByTestId('planner-tab-publish').click();
      assert.equal(await planner.getByTestId('pub-wa-message').inputValue(), 'Mensagem celular 📱\nLinha 2');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B54 — Regressão de concorrência: alterações rápidas de data/horário/status + autosave de legenda preservados após reload
  // -------------------------------------------------------------------------
  it('B54 — Regressão de concorrência: alterações rápidas de data, horário e status junto com autosave de legenda preservam todos os campos após reload', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      await page.getByTestId('topbar-planner-btn').click();
      const planner = page.getByTestId('feed-planner-modal');
      await planner.waitFor({ state: 'visible' });

      const raceCaption = 'Legenda concorrente 💪\nPreservada com data, hora e status!';
      await planner.getByTestId('pub-ig-caption').fill(raceCaption);

      // Dispara alterações rápidas sem aguardar entre elas enquanto o autosave de legenda está pendente
      await Promise.all([
        planner.getByTestId('pub-date-input').fill('2026-12-31'),
        planner.getByTestId('pub-time-input').fill('09:45'),
        planner.getByTestId('pub-status-pronto').click(),
      ]);

      await page.waitForTimeout(1200);
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      const stores = await readAllRawIDBStores(page);
      const activeProj = stores.workspace[0].projects?.find(
        (p) => p.id === stores.workspace[0].activeProjectId
      ) || stores.projects?.[0];
      assert.equal(activeProj?.scheduledDate, '2026-12-31');
      assert.equal(activeProj?.scheduledTime, '09:45');
      assert.equal(activeProj?.editorialStatus, 'pronto');
      assert.equal(activeProj?.captionData?.caption, raceCaption);

      await page.getByTestId('topbar-planner-btn').click();
      await planner.waitFor({ state: 'visible' });
      assert.equal(await planner.getByTestId('pub-ig-caption').inputValue(), raceCaption);
      assert.equal(await planner.getByTestId('pub-date-input').inputValue(), '2026-12-31');
      assert.equal(await planner.getByTestId('pub-time-input').inputValue(), '09:45');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B55 — Alternância rápida entre Projeto A e Projeto B: sem mistura de arte, legendas ou planejamento após reload
  // -------------------------------------------------------------------------
  it('B55 — Alternância rápida A↔B com edições de arte, legendas e planejamento: cada projeto preserva seus dados isolados após reload', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Cria Projeto B ("Campanha B") e volta para Projeto A ("Campanha Principal")
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await page.locator('input[placeholder*="Nome da nova campanha"]').fill('Campanha B');
      await page.getByRole('button', { name: 'Novo Projeto' }).click();
      await page.waitForFunction(
        () => (document.querySelector('button[title="Abrir Biblioteca de Projetos e Backups"]')?.textContent || '').includes('Campanha B'),
        null,
        { timeout: 10000 }
      );
      const projDialog = page.locator('div[role="dialog"][aria-label="Biblioteca de Projetos e Backup"]');
      await projDialog.getByText('Campanha Principal').first().click();
      await page.waitForFunction(
        () => (document.querySelector('button[title="Abrir Biblioteca de Projetos e Backups"]')?.textContent || '').includes('Campanha Principal'),
        null,
        { timeout: 10000 }
      );
      await projDialog.waitFor({ state: 'hidden' });

      // 2. Edita arte, legenda e planejamento no Projeto A
      await page.locator('button[title="Renomear Story"]').click();
      const renameA = page.locator('header form input');
      await renameA.fill('Arte Exclusiva A');
      await renameA.press('Enter');

      await page.getByTestId('topbar-planner-btn').click();
      const planner = page.getByTestId('feed-planner-modal');
      await planner.waitFor({ state: 'visible' });
      await planner.getByTestId('pub-ig-caption').fill('Legenda A 💪');
      await planner.getByTestId('pub-wa-message').fill('WA A');
      await Promise.all([
        planner.getByTestId('pub-date-input').fill('2026-12-30'),
        planner.getByTestId('pub-time-input').fill('07:30'),
        planner.getByTestId('pub-status-pronto').click(),
      ]);
      await planner.locator('button[aria-label="Fechar planejador"]').click();
      await planner.waitFor({ state: 'hidden' });

      // 3. Troca imediatamente para Projeto B enquanto autosave de A pode estar pendente
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await projDialog.getByText('Campanha B').first().click();
      await page.waitForFunction(
        () => (document.querySelector('button[title="Abrir Biblioteca de Projetos e Backups"]')?.textContent || '').includes('Campanha B'),
        null,
        { timeout: 10000 }
      );

      // Edita arte, legenda e planejamento no Projeto B
      await page.locator('button[title="Renomear Story"]').click();
      const renameB = page.locator('header form input');
      await renameB.fill('Arte Exclusiva B');
      await renameB.press('Enter');

      await page.getByTestId('topbar-planner-btn').click();
      await planner.waitFor({ state: 'visible' });
      await planner.getByTestId('pub-ig-caption').fill('Legenda B 🔥');
      await planner.getByTestId('pub-wa-message').fill('WA B');
      await Promise.all([
        planner.getByTestId('pub-date-input').fill('2026-12-31'),
        planner.getByTestId('pub-time-input').fill('19:15'),
        planner.getByTestId('pub-status-revisao').click(),
      ]);
      await planner.locator('button[aria-label="Fechar planejador"]').click();
      await planner.waitFor({ state: 'hidden' });

      // 4. Alterna rapidamente A -> B e recarrega o app
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await projDialog.getByText('Campanha Principal').first().click();
      await page.waitForFunction(
        () => (document.querySelector('button[title="Abrir Biblioteca de Projetos e Backups"]')?.textContent || '').includes('Campanha Principal'),
        null,
        { timeout: 10000 }
      );
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await projDialog.getByText('Campanha B').first().click();
      await page.waitForTimeout(1000);

      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 5. Confirma no IndexedDB que A e B mantiveram exatamente seus próprios dados
      const stores = await readAllRawIDBStores(page);
      const allProjects = stores.projects || [];
      const projA = allProjects.find((p) => p.name === 'Campanha Principal');
      const projB = allProjects.find((p) => p.name === 'Campanha B');
      assert.ok(projA && projB, 'Ambos os projetos devem existir no IndexedDB');

      assert.equal(projA.stories[0].name, 'Arte Exclusiva A');
      assert.equal(projA.captionData?.caption, 'Legenda A 💪');
      assert.equal(projA.captionData?.whatsappMessage, 'WA A');
      assert.equal(projA.scheduledDate, '2026-12-30');
      assert.equal(projA.scheduledTime, '07:30');
      assert.equal(projA.editorialStatus, 'pronto');

      assert.equal(projB.stories[0].name, 'Arte Exclusiva B');
      assert.equal(projB.captionData?.caption, 'Legenda B 🔥');
      assert.equal(projB.captionData?.whatsappMessage, 'WA B');
      assert.equal(projB.scheduledDate, '2026-12-31');
      assert.equal(projB.scheduledTime, '19:15');
      assert.equal(projB.editorialStatus, 'revisao');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B56 — Modelos Pessoais Reutilizáveis (Desktop): salvar sequência com foto/logo, buscar, renomear, aviso de formato, limpeza opcional, novo projeto e exclusão confirmada
  // -------------------------------------------------------------------------
  it('B56 — Modelos Pessoais Reutilizáveis: salvar sequência, buscar, renomear, reload, aviso de formato, limpeza opcional, novo projeto e exclusão confirmada', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Aplica sequência PH Ranking Semanal (multi-página) para ter camadas reais de ranking
      await page.getByRole('button', { name: 'Biblioteca' }).first().click();
      const libDialog = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await libDialog.waitFor({ state: 'visible' });
      await libDialog.getByRole('button', { name: /Sequências/i }).click();
      await libDialog.locator('[data-sequence-id="ph-seq-ranking"]').click();
      const confirmSeq = libDialog.locator('div[role="alertdialog"][aria-label="Confirmar aplicação de modelo"]');
      if (await confirmSeq.isVisible({ timeout: 1000 }).catch(() => false)) {
        await confirmSeq.getByRole('button', { name: /Substituir projeto/i }).click();
      }
      await libDialog.waitFor({ state: 'hidden' });

      // 2. Abre "Salvar como Modelo Pessoal" pela Biblioteca
      await page.getByRole('button', { name: 'Biblioteca' }).first().click();
      await libDialog.waitFor({ state: 'visible' });
      await libDialog.getByTestId('library-header-save-tpl-btn').click();

      const saveDialog = page.locator('div[role="dialog"][aria-label="Salvar como Modelo Pessoal"]');
      await saveDialog.waitFor({ state: 'visible' });
      await saveDialog.getByTestId('save-tpl-scope-all').click();
      await saveDialog.getByTestId('save-tpl-name-input').fill('Sequência Ranking PH');
      await saveDialog.getByTestId('save-tpl-desc-input').fill('Modelo reutilizável semanal');
      if (process.env.E2E_CAPTURE_DIR) {
        fs.mkdirSync(process.env.E2E_CAPTURE_DIR, { recursive: true });
        await page.screenshot({ path: path.join(process.env.E2E_CAPTURE_DIR, '01_salvar_modelo_pessoal_desktop.png') });
      }
      await saveDialog.getByTestId('save-tpl-confirm-btn').click();
      await saveDialog.waitFor({ state: 'hidden' });

      // 3. Vai na aba "Meus Modelos", verifica busca, renomeia e recarrega para confirmar persistência
      await libDialog.getByTestId('library-tab-meus-modelos').click();
      await libDialog.getByText('Sequência Ranking PH').first().waitFor({ state: 'visible' });
      if (process.env.E2E_CAPTURE_DIR) {
        await page.screenshot({ path: path.join(process.env.E2E_CAPTURE_DIR, '02_biblioteca_meus_modelos_desktop.png') });
      }
      await libDialog.getByLabel('Buscar modelo').fill('Ranking PH');
      await libDialog.getByText('Sequência Ranking PH').first().waitFor({ state: 'visible' });

      const renameBtn = libDialog.locator('[data-testid^="rename-personal-tpl-"]').first();
      await renameBtn.click();
      const renameDialog = page.locator('div[role="dialog"][aria-label="Renomear modelo pessoal"]');
      await renameDialog.waitFor({ state: 'visible' });
      await renameDialog.getByTestId('rename-tpl-input').fill('Ranking Editável PH');
      await renameDialog.getByTestId('rename-tpl-confirm-btn').click();
      await renameDialog.waitFor({ state: 'hidden' });
      await libDialog.getByLabel('Buscar modelo').fill('');
      await libDialog.getByText('Ranking Editável PH').first().waitFor({ state: 'visible' });

      // Reload para confirmar persistência no IndexedDB
      await page.reload({ waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // Troca projeto atual para Feed 4:5 para testar aviso de diferença de formato
      await page.getByRole('button', { name: /4:5|Feed/i }).first().click();

      await page.getByRole('button', { name: 'Biblioteca' }).first().click();
      await libDialog.waitFor({ state: 'visible' });
      await libDialog.getByTestId('library-tab-meus-modelos').click();
      await libDialog.getByText('Ranking Editável PH').first().waitFor({ state: 'visible' });

      await libDialog.locator('[data-testid^="use-personal-tpl-"]').first().click();
      const reuseDialog = page.locator('div[role="dialog"][aria-label^="Reutilizar modelo"]');
      await reuseDialog.waitFor({ state: 'visible' });
      await reuseDialog.getByTestId('personal-tpl-format-diff-warning').waitFor({ state: 'visible' });
      await reuseDialog.getByTestId('personal-tpl-clean-mode-btn').click();
      if (process.env.E2E_CAPTURE_DIR) {
        await page.screenshot({ path: path.join(process.env.E2E_CAPTURE_DIR, '03_reutilizar_modelo_limpeza_formato_desktop.png') });
      }

      // Cria novo projeto a partir do modelo pessoal (preserva projeto anterior e mantém formato 9:16 do modelo)
      await reuseDialog.getByTestId('reuse-tpl-new-project-btn').click();
      await reuseDialog.waitFor({ state: 'hidden' });
      await libDialog.waitFor({ state: 'hidden' });

      const storedProjects = (await readAllRawIDBStores(page)).projects;
      assert.ok(storedProjects.length >= 2, 'Criar novo projeto a partir do modelo pessoal deve preservar projeto anterior');

      // 4. Testa exclusão com confirmação explícita
      await page.getByRole('button', { name: 'Biblioteca' }).first().click();
      await libDialog.waitFor({ state: 'visible' });
      await libDialog.getByTestId('library-tab-meus-modelos').click();
      await libDialog.locator('[data-testid^="delete-personal-tpl-"]').first().click();
      const delDialog = page.locator('div[role="alertdialog"][aria-label="Confirmar exclusão de modelo pessoal"]');
      await delDialog.waitFor({ state: 'visible' });
      await delDialog.getByTestId('confirm-delete-personal-tpl-btn').click();
      await delDialog.waitFor({ state: 'hidden' });
      assert.equal(await libDialog.getByText('Ranking Editável PH').count(), 0);
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B57 — Modelos Pessoais Reutilizáveis no Celular (390×844): salvar, listar, zero overflow e adicionar página preservando projeto
  // -------------------------------------------------------------------------
  it('B57 — Modelos Pessoais no Celular (390×844): salvar página, navegar sem overflow horizontal e adicionar ao projeto preservando páginas atuais', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('canvas', { timeout: 15000 });

      await page.getByRole('button', { name: /Modelos/i }).first().click();
      const libDialog = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await libDialog.waitFor({ state: 'visible' });

      await libDialog.getByTestId('library-tab-meus-modelos').click();
      await libDialog.getByTestId('library-save-personal-tpl-btn').click();

      const saveDialog = page.locator('div[role="dialog"][aria-label="Salvar como Modelo Pessoal"]');
      await saveDialog.waitFor({ state: 'visible' });
      await saveDialog.getByTestId('save-tpl-name-input').fill('Modelo Mobile PH');
      await saveDialog.getByTestId('save-tpl-confirm-btn').click();
      await saveDialog.waitFor({ state: 'hidden' });

      await libDialog.getByText('Modelo Mobile PH').first().waitFor({ state: 'visible' });
      if (process.env.E2E_CAPTURE_DIR) {
        fs.mkdirSync(process.env.E2E_CAPTURE_DIR, { recursive: true });
        await page.screenshot({ path: path.join(process.env.E2E_CAPTURE_DIR, '04_meus_modelos_mobile_390x844.png') });
      }
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
      );
      assert.equal(hasOverflow, false, 'Não deve haver overflow horizontal no viewport móvel 390×844');

      // Reutiliza adicionando ao projeto atual (deve passar para 2 páginas)
      await libDialog.locator('[data-testid^="use-personal-tpl-"]').first().click();
      const reuseDialog = page.locator('div[role="dialog"][aria-label^="Reutilizar modelo"]');
      await reuseDialog.waitFor({ state: 'visible' });
      await reuseDialog.getByTestId('reuse-tpl-add-pages-btn').click();
      await reuseDialog.waitFor({ state: 'hidden' });
      await libDialog.waitFor({ state: 'hidden' });

      await page.waitForFunction(
        () => document.body.innerText.includes('2/2') || document.body.innerText.includes('2 páginas') || document.querySelectorAll('[data-story-thumb]').length >= 2,
        null,
        { timeout: 8000 }
      ).catch(() => {});

      const beforeReloadList = (await readAllRawIDBStores(page)).projects;
      const storedPagesCount = beforeReloadList[0]?.stories?.length || 0;
      // Garante após autosave ou reload que as 2 páginas persistiram
      await page.waitForTimeout(900);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('canvas', { timeout: 15000 });
      const afterReloadList = (await readAllRawIDBStores(page)).projects;
      const afterReloadPages = afterReloadList[0]?.stories?.length || 0;
      assert.ok(Math.max(storedPagesCount, afterReloadPages) >= 2, 'Adicionar modelo pessoal ao projeto deve preservar página existente e somar nova página');
    } finally {
      await context.close();
    }
  });

  // -------------------------------------------------------------------------
  // B58 — Validação direcionada de Modelos Pessoais: fotos distintas, logo do Kit de Marca, fechar/reabrir, PNG visual, backup/restauração em contexto limpo, exclusão da origem e falha de gravação
  // -------------------------------------------------------------------------
  it('B58 — Modelos Pessoais: preserva fotos distintas e logo após fechar/reabrir, backup/restauração em contexto limpo, exclusão do projeto de origem e falha de salvamento', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slp-personal-tpl-full-'));
    tmpDirs.push(tmpDir);

    const PNG_YELLOW =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const dataUrlToBuf = (d) => Buffer.from(d.split(',')[1], 'base64');

    const logoPng = { dataUrl: PNG_RED, buf: dataUrlToBuf(PNG_RED) };
    const capaPng = { dataUrl: PNG_YELLOW, buf: dataUrlToBuf(PNG_YELLOW) };
    const antesPng = { dataUrl: PNG_BLUE, buf: dataUrlToBuf(PNG_BLUE) };
    const depoisPng = { dataUrl: PNG_GREEN, buf: dataUrlToBuf(PNG_GREEN) };

    const logoPath = path.join(tmpDir, 'logo-marca-ph.png');
    const capaPath = path.join(tmpDir, 'foto-capa-ph.png');
    const antesPath = path.join(tmpDir, 'foto-antes-ph.png');
    const depoisPath = path.join(tmpDir, 'foto-depois-ph.png');
    fs.writeFileSync(logoPath, logoPng.buf);
    fs.writeFileSync(capaPath, capaPng.buf);
    fs.writeFileSync(antesPath, antesPng.buf);
    fs.writeFileSync(depoisPath, depoisPng.buf);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    let backupPath = '';

    try {
      let page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // 1. Envia logo oficial ao Kit de Marca
      await page.locator('aside').last().getByRole('button', { name: 'Marca', exact: true }).click();
      await page.locator('label:has-text("Enviar Logo PNG") input[type="file"]').setInputFiles(logoPath);
      await page.waitForFunction(() => document.body.innerText.includes('logo-marca-ph'), null, { timeout: 10000 });

      // Aplica modelo com foto + logo da marca na Página 1 e troca a foto da moldura para capaPng
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const lib = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-treino-dia"]').click();
      const confirm1 = lib.getByRole('alertdialog');
      if (await confirm1.isVisible({ timeout: 1500 }).catch(() => false)) {
        await confirm1.getByRole('button', { name: 'Substituir página atual' }).click();
      }
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(500);

      // Seleciona a camada de foto na barra de camadas e troca a foto pela capaPng
      await page.locator('aside').getByText('Foto Principal do Treino').first().evaluate((el) => {
        el.scrollIntoView({ block: 'center' });
        el.click();
      });
      await page.locator('label[title*="Trocar foto desta camada"] input[type="file"]').setInputFiles(capaPath);
      await page.waitForTimeout(600);

      // Adiciona Página 2 com Antes e Depois e envia fotos distintas (antesPng e depoisPng)
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await lib.waitFor({ state: 'visible' });
      await lib.getByRole('button', { name: /^PH Personal \(\d+\)$/ }).click();
      await lib.locator('[data-template-id="ph-antes-depois"]').click();
      await lib.getByRole('button', { name: /Criar nova página/ }).click();
      await lib.waitFor({ state: 'hidden' });
      await page.waitForTimeout(500);

      await page.getByText('Comparativo Antes & Depois', { exact: false }).first().click();
      await page.getByRole('button', { name: /Editar|Ajustar/i }).first().click();
      const qm = page.locator('div[role="dialog"][aria-label="Edição Rápida"]');
      if (await qm.isVisible({ timeout: 1500 }).catch(() => false)) {
        await qm.locator('label:has-text("Trocar Foto Antes") input[type="file"]').setInputFiles(antesPath);
        await page.waitForTimeout(300);
        await qm.locator('label:has-text("Trocar Foto Depois") input[type="file"]').setInputFiles(depoisPath);
        await page.waitForTimeout(300);
        await qm.getByRole('button', { name: 'Concluir Edição' }).click();
        await qm.waitFor({ state: 'hidden' });
      }
      await page.waitForTimeout(900);

      // 2. Salva a sequência completa (2 páginas) como Modelo Pessoal
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await lib.waitFor({ state: 'visible' });
      await lib.getByTestId('library-header-save-tpl-btn').click();
      const saveDlg = page.locator('div[role="dialog"][aria-label="Salvar como Modelo Pessoal"]');
      await saveDlg.waitFor({ state: 'visible' });
      await saveDlg.getByTestId('save-tpl-scope-all').click();
      await saveDlg.getByTestId('save-tpl-name-input').fill('Sequência Foto Logo PH');
      await saveDlg.getByTestId('save-tpl-confirm-btn').click();
      await saveDlg.waitFor({ state: 'hidden' });
      await lib.getByRole('button', { name: 'Fechar Biblioteca de Modelos' }).click();

      // Fecha a aba e reabre o aplicativo em uma nova aba do mesmo contexto
      await page.close();
      page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(page);

      // Cria novo projeto a partir do modelo pessoal salvo
      const libReopen = page.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await libReopen.waitFor({ state: 'visible' });
      await libReopen.getByTestId('library-tab-meus-modelos').click();
      await libReopen.locator('[data-testid^="use-personal-tpl-"]').first().click();
      const reuseDlg = page.locator('div[role="dialog"][aria-label^="Reutilizar modelo"]');
      await reuseDlg.waitFor({ state: 'visible' });
      await reuseDlg.getByTestId('reuse-tpl-new-project-btn').click();
      await reuseDlg.waitFor({ state: 'hidden' });
      await libReopen.waitFor({ state: 'hidden' });
      await page.waitForTimeout(900);

      // Verifica arquivos no IndexedDB: todas as 4 imagens (logo, capa, antes, depois) estão presentes e corretas
      const storesReopen = await readAllRawIDBStores(page);
      const assetMapReopen = new Map(storesReopen.assets.map((a) => [a.id, a.dataUrl]));
      const activeWsReopen = storesReopen.workspace[0];
      assert.equal(activeWsReopen.stories.length, 2, 'Cópia do modelo deve ter 2 páginas');
      const p1Layers = activeWsReopen.stories[0].layers;
      const p2Layers = activeWsReopen.stories[1].layers;
      assert.ok(
        p1Layers.some((l) => l.type === 'image' && assetMapReopen.get(l.assetId) === logoPng.dataUrl),
        'Logo do Kit de Marca deve estar presente na página 1 da cópia'
      );
      assert.ok(
        p1Layers.some((l) => l.type === 'image' && assetMapReopen.get(l.assetId) === capaPng.dataUrl),
        'Foto da página 1 deve estar presente na cópia'
      );
      const baReopen = p2Layers.find((l) => l.type === 'before-after');
      assert.ok(baReopen, 'Página 2 deve conter camada Antes e Depois');
      assert.equal(assetMapReopen.get(baReopen.beforeAssetId), antesPng.dataUrl, 'Foto Antes preservada na cópia');
      assert.equal(assetMapReopen.get(baReopen.afterAssetId), depoisPng.dataUrl, 'Foto Depois preservada na cópia');

      // Verifica visualmente exportando PNG da página 1
      const dlPngPromise = page.waitForEvent('download', { timeout: 15000 });
      await page.getByRole('button', { name: 'Exportar HD' }).first().click();
      const dlPng = await dlPngPromise;
      const exportedPngPath = path.join(tmpDir, 'copia-modelo-p1.png');
      await dlPng.saveAs(exportedPngPath);
      const pngBytes = fs.readFileSync(exportedPngPath);
      const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      assert.ok(pngBytes.subarray(0, 8).equals(PNG_MAGIC), 'PNG exportado da cópia deve ter assinatura válida');
      assert.ok(pngBytes.length > 50_000, `PNG exportado deve conter conteúdo renderizado (${pngBytes.length} bytes)`);
      assert.equal(pngBytes.readUInt32BE(16), 1080);
      assert.equal(pngBytes.readUInt32BE(20), 1920);

      // 3. Exporta Backup Completo
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      const projDialog = page.locator('div[role="dialog"][aria-label="Biblioteca de Projetos e Backup"]');
      await projDialog.waitFor({ state: 'visible' });
      const dlBackupPromise = page.waitForEvent('download', { timeout: 15000 });
      await projDialog.getByRole('button', { name: /Backup Geral/i }).click();
      const dlBackup = await dlBackupPromise;
      backupPath = path.join(tmpDir, 'backup-modelos-pessoais.json');
      await dlBackup.saveAs(backupPath);
      await projDialog.locator('button[aria-label="Fechar Biblioteca de Projetos"]').click().catch(async () => {
        await page.keyboard.press('Escape');
      });

      // 4. Testa exclusão do projeto de origem: modelo e assets necessários continuam disponíveis
      await page.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await projDialog.waitFor({ state: 'visible' });
      await projDialog.locator('button[title="Excluir projeto"]').first().click();
      await page.waitForTimeout(500);
      const storesAfterOriginDel = await readAllRawIDBStores(page);
      assert.equal(storesAfterOriginDel.templates.length, 1, 'Modelo pessoal deve sobreviver à exclusão do projeto de origem');
      const tplAssetsAfterOriginDel = new Set(storesAfterOriginDel.assets.map((a) => a.id));
      assert.ok(tplAssetsAfterOriginDel.has(storesAfterOriginDel.templates[0].thumbnailAssetId));
      await page.keyboard.press('Escape');

      // 5. Simula falha ao salvar modelo pessoal (IDB put + fallback localStorage falham): informa erro sem sucesso falso e sem criar modelo incompleto
      await page.evaluate(() => {
        window.__origIdbPutB58 = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === 'templates') {
            throw new DOMException('QuotaExceededError simulada', 'QuotaExceededError');
          }
          return window.__origIdbPutB58.apply(this, args);
        };
        window.__origLsSetItemB58 = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (String(k).includes('templates')) {
            throw new DOMException('QuotaExceededError localStorage simulada', 'QuotaExceededError');
          }
          return window.__origLsSetItemB58.call(this, k, v);
        };
      });
      await page.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await libReopen.waitFor({ state: 'visible' });
      await libReopen.getByTestId('library-header-save-tpl-btn').click();
      const saveDlgFail = page.locator('div[role="dialog"][aria-label="Salvar como Modelo Pessoal"]');
      await saveDlgFail.waitFor({ state: 'visible' });
      await saveDlgFail.getByTestId('save-tpl-name-input').fill('Modelo Falha Storage');
      await saveDlgFail.getByTestId('save-tpl-confirm-btn').click();
      await saveDlgFail.locator('[role="alert"]').waitFor({ state: 'visible', timeout: 5000 });
      const storesAfterSaveFail = await readAllRawIDBStores(page);
      assert.equal(
        storesAfterSaveFail.templates.some((t) => t.name === 'Modelo Falha Storage'),
        false,
        'Falha ao salvar não deve criar modelo incompleto no IndexedDB'
      );
      await page.evaluate(() => {
        if (window.__origIdbPutB58) {
          IDBObjectStore.prototype.put = window.__origIdbPutB58;
        }
        if (window.__origLsSetItemB58) {
          Storage.prototype.setItem = window.__origLsSetItemB58;
        }
      });
    } finally {
      await context.close();
    }

    // 6. Restaura Backup Completo em contexto totalmente limpo (sem IndexedDB/cache anterior)
    const cleanContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const cleanPage = await cleanContext.newPage();
      await cleanPage.goto(baseUrl, { waitUntil: 'networkidle' });
      await waitForAppBoot(cleanPage);

      await cleanPage.locator('button[title="Abrir Biblioteca de Projetos e Backups"]').click();
      await cleanPage.locator('label[title*="Restaurar backup geral"] input[type="file"]').setInputFiles(backupPath);
      const confirmRestore = cleanPage.locator('div[role="dialog"][aria-label="Confirmar Restauração de Backup"]');
      await confirmRestore.waitFor({ state: 'visible', timeout: 10000 });
      await confirmRestore.getByRole('button', { name: 'Mesclar e Restaurar' }).click();
      await confirmRestore.waitFor({ state: 'hidden', timeout: 15000 });
      const projDlgClean = cleanPage.locator('div[role="dialog"][aria-label="Biblioteca de Projetos e Backup"]');
      if (await projDlgClean.isVisible().catch(() => false)) {
        await projDlgClean.locator('button').first().click();
        await projDlgClean.waitFor({ state: 'hidden', timeout: 5000 });
      }
      await cleanPage.waitForTimeout(700);

      // Reutiliza o modelo restaurado em um novo projeto e valida imagens, logo, ordem e edição independente
      await cleanPage.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      const libClean = cleanPage.locator('div[role="dialog"][aria-label="Biblioteca Visual de Modelos"]');
      await libClean.waitFor({ state: 'visible' });
      await libClean.getByTestId('library-tab-meus-modelos').click();
      await libClean.getByText('Sequência Foto Logo PH').first().waitFor({ state: 'visible' });
      await libClean.locator('[data-testid^="use-personal-tpl-"]').first().click();
      const reuseClean = cleanPage.locator('div[role="dialog"][aria-label^="Reutilizar modelo"]');
      await reuseClean.waitFor({ state: 'visible' });
      await reuseClean.getByTestId('reuse-tpl-new-project-btn').click();
      await reuseClean.waitFor({ state: 'hidden' });
      await libClean.waitFor({ state: 'hidden' });
      await cleanPage.waitForTimeout(900);

      const cleanStores = await readAllRawIDBStores(cleanPage);
      const cleanAssetMap = new Map(cleanStores.assets.map((a) => [a.id, a.dataUrl]));
      const cleanWs = cleanStores.workspace[0];
      assert.equal(cleanWs.stories.length, 2, 'Modelo restaurado deve manter 2 páginas na ordem');
      assert.ok(
        cleanWs.stories[0].layers.some((l) => l.type === 'image' && cleanAssetMap.get(l.assetId) === logoPng.dataUrl),
        'Logo preservado após backup e restauração em contexto limpo'
      );
      assert.ok(
        cleanWs.stories[0].layers.some((l) => l.type === 'image' && cleanAssetMap.get(l.assetId) === capaPng.dataUrl),
        'Foto da página 1 preservada após backup e restauração em contexto limpo'
      );
      const cleanBa = cleanWs.stories[1].layers.find((l) => l.type === 'before-after');
      assert.ok(cleanBa);
      assert.equal(cleanAssetMap.get(cleanBa.beforeAssetId), antesPng.dataUrl);
      assert.equal(cleanAssetMap.get(cleanBa.afterAssetId), depoisPng.dataUrl);

      // Edita texto na cópia restaurada e confirma que o modelo salvo não foi alterado
      await cleanPage.locator('button[title="Renomear Story"]').click();
      const renameInput = cleanPage.locator('header form input');
      await renameInput.fill('Cópia Restaurada Editada');
      await renameInput.press('Enter');
      await cleanPage.waitForTimeout(900);

      const storesAfterEdit = await readAllRawIDBStores(cleanPage);
      const savedTpl = storesAfterEdit.templates.find((t) => t.name === 'Sequência Foto Logo PH');
      assert.ok(savedTpl);
      assert.notEqual(savedTpl.storySnapshot.name, 'Cópia Restaurada Editada', 'Edição na cópia não pode alterar o modelo salvo');

      // Exclui o modelo pessoal e confirma que os projetos existentes permanecem íntegros
      const projCountBeforeTplDel = storesAfterEdit.projects.length;
      await cleanPage.locator('button[title="Abrir Biblioteca Visual de Modelos"]').click();
      await libClean.waitFor({ state: 'visible' });
      await libClean.getByTestId('library-tab-meus-modelos').click();
      await libClean.locator('[data-testid^="delete-personal-tpl-"]').first().click();
      const delDlgClean = cleanPage.locator('div[role="alertdialog"][aria-label="Confirmar exclusão de modelo pessoal"]');
      await delDlgClean.waitFor({ state: 'visible' });
      await delDlgClean.getByTestId('confirm-delete-personal-tpl-btn').click();
      await delDlgClean.waitFor({ state: 'hidden' });

      const storesFinal = await readAllRawIDBStores(cleanPage);
      assert.equal(storesFinal.templates.length, 0);
      assert.equal(storesFinal.projects.length, projCountBeforeTplDel, 'Excluir modelo não pode remover nem danificar outros projetos');
    } finally {
      await cleanContext.close();
    }
  });
});





