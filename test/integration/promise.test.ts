// These tests reach the network: they install real packages from the npm registry.
import assert from 'assert';
import fs from 'fs';
import { safeRm } from 'fs-remove-compat';
import installModule, { resolveSpecifier } from 'install-module-linked-compat';
import mkdirp from 'mkdirp-classic';
import path from 'path';
import Pinkie from 'pinkie-promise';
import Queue from 'queue-cb';
import url from 'url';
import cacheEntries from '../lib/cache-entries.ts';

const __dirname = path.dirname(typeof __filename !== 'undefined' ? __filename : url.fileURLToPath(import.meta.url));
const TMP_DIR = path.join(__dirname, '..', '..', '.tmp', 'promise');
const CACHE_DIR = path.join(TMP_DIR, 'cache');
const NODE_MODULES = path.join(TMP_DIR, 'node_modules');
const STRESS_COUNT = 10;

describe('install-module-linked-compat (promise)', () => {
  (() => {
    // patch and restore promise
    if (typeof global === 'undefined') return;
    const globalPromise = global.Promise;
    before(() => {
      global.Promise = Pinkie;
    });
    after(() => {
      global.Promise = globalPromise;
    });
  })();

  describe('setup tests', () => {
    beforeEach((cb) => {
      const queue = new Queue(1);
      queue.defer((cb) => safeRm(TMP_DIR, (err) => cb(err)));
      queue.defer((cb) => (mkdirp as unknown as (path: string, cb: (err?: Error | null) => void) => void)(NODE_MODULES, cb));
      queue.await(cb);
    });
    after((cb) => safeRm(TMP_DIR, cb));

    it('install exact version without a registry lookup', async () => {
      const fetchText = (_url: string, callback: (err: Error | null) => void) => callback(new Error('no registry lookup expected'));
      await installModule('resolve-once@1.0.0', NODE_MODULES, { cachePath: CACHE_DIR, fetchText });
      assert.equal(JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8')).version, '1.0.0');
    });

    it('install range resolves the matching version', async () => {
      await installModule('resolve-once@0.6.x', NODE_MODULES, { cachePath: CACHE_DIR });
      assert.equal(JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8')).version, '0.6.21');
      assert.deepEqual(cacheEntries(CACHE_DIR), ['resolve-once@0.6.21']);
    });

    it('install dist-tag resolves the tagged version', async () => {
      await installModule('resolve-once', NODE_MODULES, { cachePath: CACHE_DIR });
      await installModule('resolve-once@latest', path.join(TMP_DIR, 'tagged', 'node_modules'), { cachePath: CACHE_DIR });
      const latest = JSON.parse(fs.readFileSync(path.join(TMP_DIR, 'tagged', 'node_modules', 'resolve-once', 'package.json'), 'utf8')).version;
      assert.equal(latest, JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8')).version);
      assert.deepEqual(cacheEntries(CACHE_DIR), [`resolve-once@${latest}`]);
    });

    it('install prerelease range stays within its patch', async () => {
      await installModule('@sinonjs/commons@~4.0.0-alpha.0', NODE_MODULES, { cachePath: CACHE_DIR });
      const version = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, '@sinonjs', 'commons', 'package.json'), 'utf8')).version;
      assert.ok(/^4\.0\.0-alpha\.\d+$/.test(version));
      assert.deepEqual(cacheEntries(CACHE_DIR, '@sinonjs'), [`commons@${version}`]);
    });

    it('install exact replaces a link at another version', async () => {
      await installModule('resolve-once@0.6.21', NODE_MODULES, { cachePath: CACHE_DIR });
      await installModule('resolve-once@1.0.0', NODE_MODULES, { cachePath: CACHE_DIR, exact: true });
      assert.equal(JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8')).version, '1.0.0');
    });

    it('resolveSpecifier resolves a range to an exact version', async () => {
      assert.equal(await resolveSpecifier('resolve-once@0.6.x'), 'resolve-once@0.6.21');
    });

    it('install unmatched range fails naming it', async () => {
      let error: Error | undefined;
      try {
        await installModule('resolve-once@99.x', NODE_MODULES, { cachePath: CACHE_DIR });
      } catch (err) {
        error = err as Error;
      }
      assert.ok(error && /No matching version found for resolve-once@99\.x/.test(error.message));
    });

    it('install with version', async () => {
      await installModule('resolve-once@1.0.0', NODE_MODULES, { cachePath: CACHE_DIR });
      assert.ok(fs.existsSync(path.join(NODE_MODULES, 'resolve-once')));
      const packageJSON = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8'));
      assert.equal(packageJSON.name, 'resolve-once');
      assert.equal(packageJSON.version, '1.0.0');
    });

    it('install no version', async () => {
      await installModule('resolve-once', NODE_MODULES, { cachePath: CACHE_DIR });
      assert.ok(fs.existsSync(path.join(NODE_MODULES, 'resolve-once')));
      const packageJSON = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8'));
      assert.equal(packageJSON.name, 'resolve-once');
      assert.ok(packageJSON.version.length);
    });

    it('install scoped package', async () => {
      await installModule('@sinonjs/commons@1.8.0', NODE_MODULES, { cachePath: CACHE_DIR });
      assert.ok(fs.existsSync(path.join(NODE_MODULES, '@sinonjs', 'commons')));
      const packageJSON = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, '@sinonjs', 'commons', 'package.json'), 'utf8'));
      assert.equal(packageJSON.name, '@sinonjs/commons');
      assert.equal(packageJSON.version, '1.8.0');
    });

    it('install @types/estree with non-package tarball root', async () => {
      await installModule('@types/estree', NODE_MODULES, { cachePath: CACHE_DIR });
      assert.ok(fs.existsSync(path.join(NODE_MODULES, '@types', 'estree')));
      const packageJSON = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, '@types', 'estree', 'package.json'), 'utf8'));
      assert.equal(packageJSON.name, '@types/estree');
      assert.ok(packageJSON.version.length);
    });

    it('link multiple (serial)', async () => {
      for (let counter = 0; counter < STRESS_COUNT; counter++) {
        await installModule('resolve-once', NODE_MODULES, { cachePath: CACHE_DIR });
      }
      assert.ok(fs.existsSync(path.join(NODE_MODULES, 'resolve-once')));
      const packageJSON = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8'));
      assert.equal(packageJSON.name, 'resolve-once');
      assert.ok(packageJSON.version.length);
    });

    it('link multiple (parallel)', async () => {
      await Promise.all([...Array(STRESS_COUNT)].map((_) => installModule('resolve-once', NODE_MODULES, { cachePath: CACHE_DIR })));
      assert.ok(fs.existsSync(path.join(NODE_MODULES, 'resolve-once')));
      const packageJSON = JSON.parse(fs.readFileSync(path.join(NODE_MODULES, 'resolve-once', 'package.json'), 'utf8'));
      assert.equal(packageJSON.name, 'resolve-once');
      assert.ok(packageJSON.version.length);
    });

    it('link multiple (parallel) - cleans up temp directories', async () => {
      await Promise.all([...Array(STRESS_COUNT)].map((_) => installModule('resolve-once', NODE_MODULES, { cachePath: CACHE_DIR })));

      // A finished install leaves no staging or work folder behind: those are the dot-prefixed names in the entries folder
      const leftovers = fs.readdirSync(path.join(CACHE_DIR, 'v2')).filter((name) => name[0] === '.');
      assert.deepEqual(leftovers, [], `Staging folders should be cleaned up, but found: ${leftovers.join(', ')}`);
    });
  });
});
