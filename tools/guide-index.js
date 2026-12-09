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
  for (const entry of entries) {
    assert.ok(!entry.anchor || entry.anchor.startsWith('#'), 'Malformed search link for ' + entry.id);
  }
} else {
  throw new Error('Use --write, --android or --check');
}
