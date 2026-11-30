// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import fs from 'node:fs';
import path from 'node:path';
import { contains } from './checkout.mjs';

export function commandFile(name, workspace) {
  const file = process.env[name];
  if (!file || !path.isAbsolute(file) || !fs.lstatSync(file).isFile()) throw new Error();
  if (contains(workspace, fs.realpathSync.native(file))) throw new Error();
  const fd = fs.openSync(file, fs.constants.O_APPEND | fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  const stat = fs.fstatSync(fd);
  if (!stat.isFile() || stat.nlink !== 1) {
    fs.closeSync(fd);
    throw new Error();
  }
  return fd;
}
