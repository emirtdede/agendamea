import assert from 'node:assert/strict';
import test from 'node:test';
import { trimAndNormalizePcm, windowedSincDownsampleTo16k } from '../../src/utils/audioRecorder';

test('windowedSincDownsampleTo16k returns copy for 16 kHz and handles empty input', () => {
  assert.equal(windowedSincDownsampleTo16k(new Float32Array(0), 48_000).length, 0);

  const src = new Float32Array([0.1, -0.25, 0.5, 0]);
  const out = windowedSincDownsampleTo16k(src, 16_000);
  assert.equal(out.length, src.length);
  assert.notEqual(out, src);
  for (let i = 0; i < src.length; i++) {
    assert.ok(Math.abs((out[i] ?? 0) - (src[i] ?? 0)) < 1e-6);
  }
});

test('windowedSincDownsampleTo16k preserves 1 kHz speech tone and rejects 14 kHz alias', () => {
  const srIn = 48_000;
  const durationSec = 0.2;
  const nIn = Math.round(srIn * durationSec);

  // 1 kHz speech-band tone should survive downsampling with near-unity amplitude
  const speechTone = new Float32Array(nIn);
  for (let i = 0; i < nIn; i++) {
    speechTone[i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / srIn);
  }
  const downSpeech = windowedSincDownsampleTo16k(speechTone, srIn);
  assert.equal(downSpeech.length, Math.round(16_000 * durationSec));

  let speechPeak = 0;
  for (let i = 64; i < downSpeech.length - 64; i++) {
    const v = downSpeech[i] ?? 0;
    assert.ok(Number.isFinite(v));
    speechPeak = Math.max(speechPeak, Math.abs(v));
  }
  assert.ok(speechPeak > 0.45 && speechPeak < 0.55, `Expected ~0.5 peak, got ${speechPeak}`);

  // 14 kHz ultrasonic/sibilant tone exceeds 8 kHz Nyquist and must be strongly attenuated
  const aliasTone = new Float32Array(nIn);
  for (let i = 0; i < nIn; i++) {
    aliasTone[i] = 0.5 * Math.sin((2 * Math.PI * 14_000 * i) / srIn);
  }
  const downAlias = windowedSincDownsampleTo16k(aliasTone, srIn);
  let aliasPeak = 0;
  for (let i = 64; i < downAlias.length - 64; i++) {
    aliasPeak = Math.max(aliasPeak, Math.abs(downAlias[i] ?? 0));
  }
  assert.ok(aliasPeak < 0.02, `Expected strong anti-aliasing rejection (<0.02), got ${aliasPeak}`);
});

test('trimAndNormalizePcm rejects pure silence, ambient floor, and DC offset', () => {
  const silence = new Float32Array(16_000);
  const resSilence = trimAndNormalizePcm(silence, 16_000, 0.006);
  assert.equal(resSilence.hadSpeech, false);
  assert.equal(resSilence.pcm16.length, 0);

  // Constant DC offset without AC speech should be stripped by the 50 Hz high-pass blocker
  const dcOnly = new Float32Array(16_000).fill(0.12);
  const resDc = trimAndNormalizePcm(dcOnly, 16_000, 0.006);
  assert.equal(resDc.hadSpeech, false);
  assert.equal(resDc.pcm16.length, 0);
});

test('trimAndNormalizePcm trims outer silence and normalizes quiet speech cleanly', () => {
  const sr = 16_000;
  // 1.0s silence + 0.5s quiet 440 Hz speech burst (peak 0.12) + 1.5s trailing silence
  const total = sr * 3;
  const buf = new Float32Array(total);
  const speechStart = sr;
  const speechEnd = Math.round(sr * 1.5);
  for (let i = speechStart; i < speechEnd; i++) {
    buf[i] = 0.12 * Math.sin((2 * Math.PI * 440 * i) / sr);
  }

  const res = trimAndNormalizePcm(buf, sr, 0.006);
  assert.equal(res.hadSpeech, true);

  // Expect ~0.5s speech + 0.2s leading pad + 0.2s trailing pad = ~0.9s (far shorter than 3.0s)
  assert.ok(
    res.pcm16.length >= Math.round(sr * 0.8) && res.pcm16.length <= Math.round(sr * 1.05),
    `Unexpected trimmed length: ${res.pcm16.length} samples`,
  );

  // Quiet 0.12 peak should be boosted up toward target peak 0.72 (~23,500 in Int16) without clipping
  let maxInt16 = 0;
  for (let i = 0; i < res.pcm16.length; i++) {
    maxInt16 = Math.max(maxInt16, Math.abs(res.pcm16[i] ?? 0));
  }
  assert.ok(
    maxInt16 > 20_000 && maxInt16 < 26_000,
    `Expected normalized Int16 peak, got ${maxInt16}`,
  );
});
