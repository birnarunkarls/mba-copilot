import assert from 'node:assert/strict';
import { test } from 'node:test';

import { documentPath, needsUpload, siteOrigin } from './sync-lib.mjs';

const documents = [{ id: '1', filename: 'MBA/a.pdf' }];

test('a synced file is skipped until it changes or leaves the site', () => {
  const record = { hash: 'x', id: '1' };
  assert.equal(needsUpload({ path: 'MBA/a.pdf', hash: 'x', record }, documents), false);
  assert.equal(needsUpload({ path: 'MBA/a.pdf', hash: 'y', record }, documents), true);
  assert.equal(needsUpload({ path: 'MBA/a.pdf', hash: 'x', record }, []), true);
});

test('a never-synced file is skipped when the site has its path', () => {
  assert.equal(needsUpload({ path: 'MBA/a.pdf', hash: 'x' }, documents), false);
  assert.equal(needsUpload({ path: 'MBA/b.pdf', hash: 'x' }, documents), true);
});

test('paths sit under the folder name, and the password only goes over https', () => {
  assert.equal(documentPath('MBA', 'Week 1/a.pdf'), 'MBA/Week 1/a.pdf');
  assert.equal(siteOrigin('https://x.vercel.app/auth/signin'), 'https://x.vercel.app');
  assert.throws(() => siteOrigin('http://x.vercel.app'));
});
