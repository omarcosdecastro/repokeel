/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs/promises';
import path from 'node:path';

export function isProjectLicenseName(name) {
  return /^(?:licen[sc]e|copying)(?:\.md|\.txt)?$/i.test(name);
}

/** Return the original license for the preview. Keep external link targets off the page. */
export async function readProjectLicense(root, rootFiles) {
  const names = rootFiles.filter(isProjectLicenseName);
  const ordered = names.includes('LICENSE') ? ['LICENSE', ...names.filter((n) => n !== 'LICENSE')] : names;
  for (const name of ordered) {
    const filename = path.join(root, name);
    const stat = await fs.lstat(filename);
    if (stat.isSymbolicLink()) return { path: name };
    if (!stat.isFile()) continue;
    const content = await fs.readFile(filename, 'utf8');
    let type = 'Custom';
    if (/^\s*(?:the\s+)?MIT License\b/i.test(content)) type = 'MIT';
    else if (/^\s*Apache License\s+Version 2\.0\b/i.test(content)) type = 'Apache-2.0';
    else if (/^\s*GNU General Public License\b/i.test(content)) type = 'GPL';
    else if (/^\s*BSD\b/i.test(content)) type = 'BSD';
    return { type, path: name, content };
  }
}
