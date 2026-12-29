#!/usr/bin/env node

import exit from 'exit-compat';
import fs from 'fs';
import getopts from 'getopts-compat';
import path from 'path';
import url from 'url';
import { clear } from './index.ts';

// `node -e`, `node -p` and stdin scripts define require and __filename as globals, so a typeof check alone
// sends the ESM build down the CJS branch there; only the CJS build has module-scoped bindings that differ from the globals.
const __dirname = path.dirname(typeof __filename !== 'undefined' && __filename !== global.__filename ? __filename : url.fileURLToPath(import.meta.url));

const ERROR_CODE = 7;

function getVersion(): string {
  const packageJsonPath = path.join(__dirname, '..', '..', 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  return packageJson.version;
}

function printHelp(name: string): void {
  const version = getVersion();
  console.log(`${name} v${version}`);
  console.log('');
  console.log(`Usage: ${name} [options] [command]`);
  console.log('');
  console.log('Commands:');
  console.log('  clear    Clear the module cache');
  console.log('');
  console.log('Options:');
  console.log('  -v, --version    Print version number');
  console.log('  -h, --help       Print this help message');
}

export default (argv: string[], name?: string): void => {
  name = name || 'iml-compat';
  const options = getopts(argv, {
    alias: { version: 'v', help: 'h' },
    boolean: ['version', 'help'],
    stopEarly: true,
  });

  if (options.version) {
    console.log(getVersion());
    exit(0);
    return;
  }

  if (options.help) {
    printHelp(name);
    exit(0);
    return;
  }

  const args = options._;
  if (!args.length) {
    console.error(`Missing command. Example usage: ${name} [command]`);
    console.error(`Run "${name} --help" for more information.`);
    exit(ERROR_CODE);
    return;
  }

  if (args[0] === 'clear') {
    clear();
    exit(0);
    return;
  }

  console.error(`Unrecognized command: ${args[0]}. Example usage: ${name} [command]`);
  console.error(`Run "${name} --help" for more information.`);
  exit(ERROR_CODE);
};
