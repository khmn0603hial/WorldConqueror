import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  });
}
let maximum = 0;
for (const file of files('src').filter((file) => /\.(ts|css)$/.test(file))) {
  const source = fs.readFileSync(file, 'utf8');
  const lines = source.trimEnd().split(/\r?\n/).length;
  const limit = file.startsWith(path.join('src', 'types') + path.sep) ? 150 : 300;
  assert.ok(lines <= limit, `${file}: ${lines} lines exceeds ${limit}; split by responsibility.`);
  maximum = Math.max(maximum, lines);
  if (file.startsWith(path.join('src', 'engine') + path.sep)) {
    assert.ok(
      !/\b(document|window|localStorage|requestAnimationFrame|setInterval)\b/.test(source),
      `${file}: engine must be independent of the browser.`,
    );
    assert.ok(
      !/from ['"][^'"]*(ui|render|store)[/\\]/.test(source),
      `${file}: engine must not import presentation/store code.`,
    );
  }
}
console.log(`Architecture check passed: source files <= 300 lines, types <= 150; maximum ${maximum}.`);
