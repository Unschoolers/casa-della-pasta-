import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildVersion } from '../../build-version.ts';

const ci = {
  GITHUB_ACTIONS: 'true',
  GITHUB_RUN_NUMBER: '123',
  GITHUB_RUN_ATTEMPT: '1',
  GITHUB_SHA: 'abcdef0123456789abcdef0123456789abcdef01',
};

test('CI label identifies the run, attempt and checked-out commit', () => {
  assert.equal(buildVersion('0.14.0', ci), 'v0.14.0 · build 123.1 · abcdef0');
  assert.equal(buildVersion('0.14.0', {...ci, GITHUB_RUN_NUMBER:'124'}), 'v0.14.0 · build 124.1 · abcdef0');
  assert.equal(buildVersion('0.14.0', {...ci, GITHUB_RUN_ATTEMPT:'2'}), 'v0.14.0 · build 123.2 · abcdef0');
});

test('local builds are distinguishable and incomplete CI metadata fails explicitly', () => {
  assert.equal(buildVersion('0.14.0', {}), 'v0.14.0 · local');
  assert.throws(() => buildVersion('0.14.0', {...ci, GITHUB_SHA:undefined}), /build metadata/);
  assert.throws(() => buildVersion('0.14.0', {...ci, GITHUB_RUN_NUMBER:'<invalid>'}), /build metadata/);
});
