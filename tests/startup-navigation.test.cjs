const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
const start = source.indexOf('  function restoreSessionPage(){');
const end = source.indexOf('\n  topNavFoodBtn.addEventListener', start);
assert.ok(start >= 0 && end > start);
const fn = source.slice(start, end);

function restore({ saved = '', active = 'restaurants', guest = false, locked = false } = {}) {
  const calls = [];
  const record = name => page => calls.push([name, page]);
  const context = {
    readSessionPage: () => saved,
    document: { querySelector: () => active ? { id: 'page-' + active } : null },
    NAV_SESSION_PAGES: new Set(['restaurants','dishes','photos','hikes','trips','settings']),
    guestViewEnabled: guest, isLockedGuestAccount: locked,
    switchTopPage: record('page'), switchGuestPage: record('guest'),
    switchFoodSubPage: record('food'), switchTopGroup: record('group'),
    switchPhotosSubPage: record('photos'), switchNatureSubPage: record('nature'),
    switchToolsSubPage: record('tools')
  };
  vm.runInNewContext(fn + '\nrestoreSessionPage();', context);
  return calls;
}
test('fresh session renders the default page after data loads', () => {
  assert.deepEqual(restore(), [['page','restaurants']]);
});
test('no remembered tab preserves an already active page', () => {
  assert.deepEqual(restore({active:'photos'}), [['page','photos']]);
});
test('missing or invalid active page falls back to restaurants', () => {
  assert.deepEqual(restore({active:null}), [['page','restaurants']]);
  assert.deepEqual(restore({active:'unknown'}), [['page','restaurants']]);
});
test('saved tabs keep existing restoration behavior', () => {
  assert.deepEqual(restore({saved:'dishes'}), [['food','dishes'],['group','food']]);
  assert.deepEqual(restore({saved:'trips'}), [['group','trips']]);
  assert.deepEqual(restore({saved:'settings',guest:true,locked:true}), [['guest','restaurants']]);
});
