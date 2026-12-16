// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
// A read-only view for the shared audit engine. Its file references come from the checkout.
import fs from 'node:fs';
import path from 'node:path';

let root;
let refused = false;
export function setAuditRoot(directory) { root = directory; }
export function assertAuditComplete() {
  if (refused) throw new Error('Incomplete audit');
}
export function refuse() {
  refused = true; // Some core detectors intentionally tolerate absent optional files.
  throw new Error('Unsupported audit input');
}

export function contains(directory, file) {
  const rel = path.relative(directory, file);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

function checked(file) {
  if (!contains(root, file)) refuse();
  const real = fs.realpathSync.native(file);
  if (!contains(root, real)) refuse();
  return real;
}

function lstat(file, options) {
  if (file !== root) checked(path.dirname(file));
  const stat = fs.lstatSync(file, options);
  // The bounded manifest reader can skip an unsafe entry before openRead sees it.
  if (stat && file === path.join(root, 'package.json') && (!stat.isFile() || stat.size > maxBytes)) refuse();
  return stat;
}

const maxBytes = 32 * 1024 * 1024; // Same ceiling as core codemap artifacts.
function openRead(file, flags = fs.constants.O_RDONLY) {
  if (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC)) refuse();
  const real = checked(file);
  if (!fs.statSync(real).isFile()) refuse();
  const fd = fs.openSync(real, flags | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) refuse();
    return fd;
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
}

function readFile(file, options) {
  if (typeof file === 'number') return fs.readFileSync(file, options);
  const fd = openRead(file);
  try { return fs.readFileSync(fd, options); }
  finally { fs.closeSync(fd); }
}

function trackErrors(operation) {
  return (...args) => {
    try { return operation(...args); }
    catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') refused = true;
      throw error;
    }
  };
}

export const sync = {
  constants: fs.constants,
  opendirSync: trackErrors(file => fs.opendirSync(checked(file))),
  lstatSync: trackErrors(lstat),
  realpathSync: trackErrors(checked),
  statSync: trackErrors(file => fs.statSync(checked(file))),
  existsSync(file) {
    try { sync.realpathSync(file); return true; }
    catch { return false; }
  },
  openSync: trackErrors(openRead),
  fstatSync: fs.fstatSync,
  closeSync: fs.closeSync,
  readSync: trackErrors(fs.readSync),
  readFileSync: trackErrors(readFile)
};

export const asyncReads = {
  lstat: sync.lstatSync,
  readFile: sync.readFileSync,
  stat: sync.statSync,
  access: trackErrors(file => fs.accessSync(checked(file))),
  readdir: trackErrors((file, options) => fs.readdirSync(checked(file), options)),
  // The tooling detector uses this only for a prefix read of a large lockfile.
  async open(file, flags) {
    if (flags !== 'r') refuse();
    const handle = await fs.promises.open(checked(file), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    if ((await handle.stat()).isFile()) return handle;
    await handle.close();
    refuse();
  }
};
