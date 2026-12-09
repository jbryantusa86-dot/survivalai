'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { entries, visibleInEdition } = require('../assets/js/search.js');
const file = path.join(__dirname, '../search/search-index.json');
const mode = process.argv[2];

function serialize(rows) {
  return JSON.stringify({
    version: '1.0.0',
    note: 'Generated from assets/js/search.js by tools/guide-index.js.',
    entries: rows
  }, null, 2) + '\n';
}

if (mode === '--android') {
  process.stdout.write(serialize(entries.filter(entry => visibleInEdition(entry, true))));
} else if (mode === '--write') {
  fs.writeFileSync(file, serialize(entries));
} else if (mode === '--check') {
  assert.equal(fs.readFileSync(file, 'utf8') === serialize(entries), true,
    'Stale guide search index. Run node tools/guide-index.js --write.');
  // Gear category IDs are created by gear.html after load; browser tests exercise them.
  const dynamicGear = new Set(['#cat-water', '#cat-medical', '#cat-bob']);
  for (const entry of entries) {
    assert.ok(!entry.anchor || entry.anchor.startsWith('#'), 'Malformed search link for ' + entry.id);
    const target = path.join(__dirname, '..', entry.file);
    assert.ok(fs.existsSync(target), 'Missing search page for ' + entry.id + ': ' + entry.file);
    if (!entry.anchor || !entry.file.endsWith('.html')) continue;
    const html = fs.readFileSync(target, 'utf8');
    if (entry.file === 'gear.html' && dynamicGear.has(entry.anchor)) {
      const category = entry.anchor.slice(5);
      assert.ok(html.includes("id: '" + category + "'"), 'Missing dynamic gear category: ' + category);
      continue;
    }
    const ids = new Set([...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map(m => m[1]));
    assert.ok(ids.has(entry.anchor.slice(1)), 'Missing search destination for ' + entry.id + ': ' + entry.file + entry.anchor);
  }
} else {
  throw new Error('Use --write, --android or --check');
}
