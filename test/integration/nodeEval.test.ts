import assert from 'assert';
import { execFile } from 'child_process';
import fs from 'fs';
import installModule from 'install-module-linked-compat';
import os from 'os';
import path from 'path';
import url from 'url';
import { mkdirRecursive, rmRecursive, tmpdir } from '../lib/compat.ts';

// `node -e` defines require and __filename as globals, which a dual build must not mistake for its own CJS module scope
const __dirname = path.dirname(typeof __filename !== 'undefined' ? __filename : url.fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..', '..');
const nodeVersion = process.versions.node.split('.');
const major = +nodeVersion[0];
const minor = +nodeVersion[1];
const canImportESM = major > 13 || (major === 13 && minor >= 2) || (major === 12 && minor >= 17);

function freshEnv(): { env: NodeJS.ProcessEnv; base: string } {
  const base = path.join(tmpdir(), 'node-eval');
  mkdirRecursive(path.join(base, 'node_modules'));
  return { env: { ...process.env, PB_NODE_MODULES: path.join(base, 'node_modules'), PB_CACHE: path.join(base, 'cache') }, base };
}

function expectedValue(callback: (err: Error | null, value?: string) => void) {
  const base = path.join(tmpdir(), 'node-eval-expected');
  mkdirRecursive(base);
  installModule('resolve-once@1.0.0', path.join(base, 'node_modules'), { cachePath: path.join(base, 'cache') }, (err) => {
    const version = err ? undefined : JSON.parse(fs.readFileSync(path.join(base, 'node_modules', 'resolve-once', 'package.json'), 'utf8')).version;
    rmRecursive(base);
    callback(err || null, version);
  });
}

function evalScript(script: string, cwd: string, callback: (err?: Error) => void, cleanup?: () => void) {
  expectedValue((err, expected) => {
    if (err) return callback(err);
    const { env, base } = freshEnv();
    execFile(process.execPath, ['-e', script], { cwd, env, encoding: 'utf8' } as object, (execErr, stdout, stderr) => {
      try {
        if (execErr) return callback(new Error(`${execErr.message}\n${stderr}`));
        assert.equal(String(stdout).trim().split('\n').pop(), expected);
        callback();
      } catch (e) {
        callback(e as Error);
      } finally {
        rmRecursive(base);
        if (cleanup) cleanup();
      }
    });
  });
}

const BODY =
  "var install = m.default || m; install('resolve-once@1.0.0', process.env.PB_NODE_MODULES, { cachePath: process.env.PB_CACHE }, function (err) { if (err) throw err; console.log(JSON.parse(require('fs').readFileSync(require('path').join(process.env.PB_NODE_MODULES, 'resolve-once', 'package.json'), 'utf8')).version); });";

describe('node -e', () => {
  it('cjs build by name', (done) => {
    evalScript(`var m = require('install-module-linked-compat'); ${BODY}`, root, done);
  });

  if (!canImportESM) return;

  it('esm build by name', (done) => {
    evalScript(`import('install-module-linked-compat').then(function (m) { ${BODY} })`, root, done);
  });

  it('esm build from a directory with no node_modules above it', (done) => {
    // the eval's global require resolves from the cwd, so the cwd must be outside this repository
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'install-module-linked-compat-'));
    const specifier = url.pathToFileURL(path.join(root, 'dist/esm/index.js')).href;
    evalScript(`import(${JSON.stringify(specifier)}).then(function (m) { ${BODY} })`, cwd, done, () => {
      fs.rmdirSync(cwd);
    });
  });
});
