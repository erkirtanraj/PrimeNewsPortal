import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNonPersonalizedMode,
  isValidAdSensePublisherId,
  isValidGamAdUnitPath,
  resolveAdSensePublisherId,
  resolveGptSizesForPreset,
  shouldLoadAdScripts,
} from './ad-networks';

test('AdSense Publisher ID and GAM Ad Unit Path validators enforce strict formats', () => {
  assert.equal(isValidAdSensePublisherId('ca-pub-1234567890123456'), true);
  assert.equal(isValidAdSensePublisherId('ca-pub-123'), false);
  assert.equal(isValidAdSensePublisherId('<script>alert(1)</script>'), false);

  assert.equal(isValidGamAdUnitPath('/12345678/samacharsetu_home_top'), true);
  assert.equal(isValidGamAdUnitPath('12345678/no-leading-slash'), false);
  assert.equal(isValidGamAdUnitPath('/12/too-short'), false);

  assert.equal(resolveAdSensePublisherId('ca-pub-9876543210123456'), 'ca-pub-9876543210123456');
  assert.equal(
    resolveAdSensePublisherId({ adsensePublisherId: 'ca-pub-9876543210123456' }),
    'ca-pub-9876543210123456'
  );
  assert.equal(resolveAdSensePublisherId('invalid-id'), '');
});

test('Consent gating blocks third-party ad scripts in essential_only or undecided required mode', () => {
  const undecided = { decided: false, mode: 'non_personalized' as const, updatedAt: '' };
  const essential = { decided: true, mode: 'essential_only' as const, updatedAt: '' };
  const nonPersonalized = { decided: true, mode: 'non_personalized' as const, updatedAt: '' };
  const personalized = { decided: true, mode: 'personalized' as const, updatedAt: '' };

  assert.equal(shouldLoadAdScripts(undecided, true), false);
  assert.equal(shouldLoadAdScripts(undecided, false), true);
  assert.equal(shouldLoadAdScripts(essential, true), false);
  assert.equal(shouldLoadAdScripts(nonPersonalized, true), true);
  assert.equal(shouldLoadAdScripts(personalized, true), true);

  assert.equal(isNonPersonalizedMode(nonPersonalized, false), true);
  assert.equal(isNonPersonalizedMode(personalized, true), false);
  assert.equal(isNonPersonalizedMode(undecided, true), true);
});

test('resolveGptSizesForPreset returns accurate IAB dimension matrices', () => {
  assert.deepEqual(resolveGptSizesForPreset('728x90'), [[728, 90]]);
  assert.deepEqual(resolveGptSizesForPreset('300x250'), [[300, 250]]);
  assert.deepEqual(resolveGptSizesForPreset('320x50'), [[320, 50]]);
  assert.equal(resolveGptSizesForPreset('fluid').length >= 3, true);
});
