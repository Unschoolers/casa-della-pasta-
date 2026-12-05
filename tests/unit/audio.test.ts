import assert from 'node:assert/strict';
import { test } from 'node:test';
import { soundData, type SoundKind } from '../../src/audio.ts';
test('all eight sound effects are valid PCM wave buffers', () => {
  const kinds: SoundKind[] = ['ambience','step','heart','clang','paper','click','sting','electric'];
  for (const kind of kinds) {
    const url = soundData(kind);
    assert.ok(url.startsWith('data:audio/wav;base64,'));
    const wav = Buffer.from(url.split(',')[1], 'base64');
    assert.equal(wav.toString('ascii',0,4), 'RIFF');
    assert.equal(wav.toString('ascii',8,12), 'WAVE');
    assert.equal(wav.readUInt32LE(4), wav.length - 8);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.equal(wav.readUInt32LE(24), 16000);
    assert.ok(wav.subarray(44).some(x => x !== 0));
  }
});
