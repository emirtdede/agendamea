/**
 * Zero-dependency browser WebAudio 16kHz Mono 16-bit PCM WAV recorder for offline local ASR
 * (whisper.cpp & sherpa-onnx Meta Omnilingual ASR). Zero audio leaves the local device.
 */

export interface RecordedWavAudio {
  wavBase64: string;
  durationMs: number;
  /** False when the recording contained only ambient silence (prevents Whisper hallucinations). */
  hadSpeech: boolean;
}

export interface VoiceCaptureSession {
  stop: () => Promise<RecordedWavAudio>;
  cancel: () => void;
}

/**
 * Windowed-sinc (Blackman-Harris) low-pass anti-aliasing downsampler to 16 kHz.
 * Used as fallback whenever browser OfflineAudioContext is unavailable (e.g. unit tests)
 * so high-frequency sibilants (s/ş/k/t) never alias into the speech band.
 */
export function windowedSincDownsampleTo16k(input: Float32Array, sampleRate: number): Float32Array {
  const targetRate = 16_000;
  if (input.length === 0 || sampleRate <= 0) return new Float32Array(0);
  if (sampleRate === targetRate) return new Float32Array(input);

  const ratio = sampleRate / targetRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);

  // Cutoff at 0.45 * targetRate (7.2 kHz) to prevent aliasing below 8 kHz Nyquist
  const cutoff = Math.min(0.45, 0.45 / ratio);
  const halfWidth = Math.min(32, Math.max(12, Math.ceil(6 * ratio)));

  for (let i = 0; i < outLength; i++) {
    const center = i * ratio;
    const centerIdx = Math.floor(center);
    let acc = 0;
    let weightSum = 0;
    const start = Math.max(0, centerIdx - halfWidth);
    const end = Math.min(input.length - 1, centerIdx + halfWidth);
    for (let j = start; j <= end; j++) {
      const x = j - center;
      const sincArg = 2 * cutoff * x;
      const sinc = Math.abs(sincArg) < 1e-6 ? 1 : Math.sin(Math.PI * sincArg) / (Math.PI * sincArg);
      const u = (x + halfWidth) / (2 * halfWidth);
      // 4-term Blackman-Harris window (>92 dB stopband attenuation)
      const win =
        0.35875 -
        0.48829 * Math.cos(2 * Math.PI * u) +
        0.14128 * Math.cos(4 * Math.PI * u) -
        0.01168 * Math.cos(6 * Math.PI * u);
      const w = sinc * win;
      acc += (input[j] ?? 0) * w;
      weightSum += w;
    }
    out[i] = weightSum > 1e-6 ? acc / weightSum : 0;
  }
  return out;
}

async function resampleTo16k(input: Float32Array, sampleRate: number): Promise<Float32Array> {
  const targetRate = 16_000;
  if (input.length === 0 || sampleRate === targetRate) {
    return input;
  }
  const OfflineCtx =
    typeof window !== 'undefined'
      ? window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext
      : undefined;

  if (OfflineCtx) {
    try {
      const targetLen = Math.max(1, Math.ceil((input.length * targetRate) / sampleRate));
      const offline = new OfflineCtx(1, targetLen, targetRate);
      const buffer = offline.createBuffer(1, input.length, sampleRate);
      buffer.copyToChannel(new Float32Array(input), 0);
      const src = offline.createBufferSource();
      src.buffer = buffer;
      src.connect(offline.destination);
      src.start(0);
      const rendered = await offline.startRendering();
      return new Float32Array(rendered.getChannelData(0));
    } catch {
      // Fall back to deterministic windowed-sinc resampler
    }
  }
  return windowedSincDownsampleTo16k(input, sampleRate);
}

/**
 * Removes sub-audible DC offset / 50 Hz desk rumble via a gentle 1-pole high-pass filter,
 * trims leading/trailing silence (preserving a 200ms margin around speech), and linearly
 * normalizes quiet captures up to -2.8 dBFS (peak 0.72, max 6x gain) for optimal Whisper accuracy.
 */
export function trimAndNormalizePcm(
  samples: Float32Array,
  sampleRate = 16_000,
  noiseFloorRms = 0.006,
): { pcm16: Int16Array; hadSpeech: boolean } {
  if (samples.length === 0) {
    return { pcm16: new Int16Array(0), hadSpeech: false };
  }

  // 1-pole DC / sub-50 Hz rumble blocker (preserves 100% of human speech band cleanly)
  const filtered = new Float32Array(samples.length);
  const hpAlpha = Math.exp((-2 * Math.PI * 50) / Math.max(1, sampleRate));
  let prevIn = samples[0] ?? 0;
  let prevOut = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i] ?? 0;
    const y = hpAlpha * (prevOut + x - prevIn);
    filtered[i] = y;
    prevIn = x;
    prevOut = y;
  }

  // Frame-wise RMS (20ms frames) to detect speech boundaries cleanly
  const frameLen = Math.max(1, Math.round(sampleRate * 0.02));
  const frameCount = Math.ceil(filtered.length / frameLen);
  const frameRms = new Float32Array(frameCount);
  let maxPeak = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * frameLen;
    const end = Math.min(filtered.length, start + frameLen);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const v = filtered[i] ?? 0;
      const av = Math.abs(v);
      if (av > maxPeak) maxPeak = av;
      sumSq += v * v;
    }
    frameRms[f] = Math.sqrt(sumSq / Math.max(1, end - start));
  }

  const clampedFloor = Math.max(0.003, Math.min(0.025, noiseFloorRms));
  const speechThreshold = Math.max(0.012, Math.min(0.055, clampedFloor * 2.3));
  let firstSpeechFrame = -1;
  let lastSpeechFrame = -1;
  for (let f = 0; f < frameCount; f++) {
    if ((frameRms[f] ?? 0) >= speechThreshold) {
      if (firstSpeechFrame === -1) firstSpeechFrame = f;
      lastSpeechFrame = f;
    }
  }

  if (firstSpeechFrame === -1 || maxPeak < 0.015) {
    return { pcm16: new Int16Array(0), hadSpeech: false };
  }

  // Keep 200ms (10 frames) leading and trailing pad so word onsets/endings are never clipped
  const padFrames = 10;
  const startSample = Math.max(0, (firstSpeechFrame - padFrames) * frameLen);
  const endSample = Math.min(filtered.length, (lastSpeechFrame + padFrames + 1) * frameLen);
  const slice = filtered.subarray(startSample, endSample);

  // Measure peak inside the speech slice and gently normalize quiet speech (capped at 6x gain)
  let slicePeak = 0;
  for (let i = 0; i < slice.length; i++) {
    const av = Math.abs(slice[i] ?? 0);
    if (av > slicePeak) slicePeak = av;
  }
  const targetPeak = 0.72;
  const gain =
    slicePeak > 0.012 && slicePeak < targetPeak ? Math.min(6, targetPeak / slicePeak) : 1;

  const pcm16 = new Int16Array(slice.length);
  for (let i = 0; i < slice.length; i++) {
    const scaled = Math.max(-1, Math.min(1, (slice[i] ?? 0) * gain));
    pcm16[i] = scaled < 0 ? Math.round(scaled * 0x8000) : Math.round(scaled * 0x7fff);
  }
  return { pcm16, hadSpeech: true };
}

function encodePcm16Wav(samples: Int16Array, sampleRate = 16_000): Uint8Array {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(offset, samples[i] ?? 0, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export interface VoiceCaptureOptions {
  /** Automatic safety cap in milliseconds (default 60s) so RAM never grows unbounded. */
  maxDurationMs?: number;
  /** Auto-stop after this many ms of continuous silence once speech has occurred (default 1600ms; 0 disables). */
  silenceStopMs?: number;
  /** Auto-stop after this many ms if no speech is detected at all (default 8000ms; 0 disables). */
  noSpeechTimeoutMs?: number;
  /** Invoked automatically when silence auto-stop or `maxDurationMs` triggers. */
  onAutoStop?: () => void;
}

const GET_USER_MEDIA_TIMEOUT_MS = 10_000;

async function acquireMicrophoneStreamWithFallback(): Promise<MediaStream> {
  const acquireWithTimeout = async (constraints: MediaStreamConstraints): Promise<MediaStream> => {
    let timedOut = false;
    let timerId: number | null = null;
    try {
      const stream = await new Promise<MediaStream>((resolve, reject) => {
        timerId = window.setTimeout(() => {
          timedOut = true;
          reject(new Error('Microphone initialization timed out. Please check your audio device.'));
        }, GET_USER_MEDIA_TIMEOUT_MS);

        navigator.mediaDevices
          .getUserMedia(constraints)
          .then((mediaStream) => {
            if (timedOut) {
              for (const track of mediaStream.getTracks()) {
                try {
                  track.stop();
                } catch {
                  /* ignore late track stop errors */
                }
              }
              return;
            }
            resolve(mediaStream);
          })
          .catch(reject);
      });
      return stream;
    } finally {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    }
  };

  try {
    // Bypass Chromium's WebRTC VoIP Audio Processing Module (AEC/NS/AGC) for desktop dictation:
    // WebRTC APM applies narrowband phone-call spectral subtraction that distorts crisp fricatives
    // and consonant clusters (e.g. Turkish s/ş/kl/t). Whisper large-v3-turbo is trained on natural
    // raw audio, and our local high-pass + linear peak normalizer keeps quiet mics crystal-clear.
    return await acquireWithTimeout({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    // Virtual audio devices (e.g. NVIDIA Broadcast) or mono USB mics can reject strict constraints;
    // retry once with basic { audio: true } before surfacing an error.
    if (name === 'OverconstrainedError' || name === 'NotReadableError' || name === 'AbortError') {
      return await acquireWithTimeout({ audio: true });
    }
    throw err;
  }
}

export async function startOfflineVoiceCapture(
  options?: VoiceCaptureOptions,
): Promise<VoiceCaptureSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is not available in this environment.');
  }
  const stream = await acquireMicrophoneStreamWithFallback();

  let ctx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  const chunks: Float32Array[] = [];
  let totalSamples = 0;
  const startedAt = Date.now();
  let stopped = false;
  let cleanedUp = false;
  let maxTimer: number | null = null;

  // Adaptive RMS Voice Activity Detection (auto-stop on silence after user stops speaking)
  const silenceStopMs = options?.silenceStopMs ?? 1_600;
  const noSpeechTimeoutMs = options?.noSpeechTimeoutMs ?? 8_000;
  let noiseFloorRms = 0.008;
  let calibrationFrames = 0;
  let hasSpoken = false;
  let speechRunMs = 0;
  let silenceRunMs = 0;
  let autoStopTriggered = false;

  const stopTracks = () => {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        /* ignore track stop errors */
      }
    }
  };

  const cleanup = () => {
    stopped = true;
    if (cleanedUp) return;
    cleanedUp = true;
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    try {
      if (processor) {
        processor.onaudioprocess = null;
        processor.disconnect();
      }
      source?.disconnect();
    } catch {
      /* ignore disconnect errors */
    }
    stopTracks();
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {
        /* ignore close errors */
      });
    }
  };

  const triggerAutoStop = () => {
    if (stopped || autoStopTriggered) return;
    autoStopTriggered = true;
    stopped = true;
    if (options?.onAutoStop) {
      window.setTimeout(() => {
        options.onAutoStop?.();
        window.setTimeout(() => {
          if (!cleanedUp) cleanup();
        }, 0);
      }, 0);
    } else {
      cleanup();
    }
  };

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      await ctx.resume();
    }
    const activeSampleRate = ctx.sampleRate || 48_000;
    source = ctx.createMediaStreamSource(stream);
    processor = ctx.createScriptProcessor(4096, 1, 1);

    processor.onaudioprocess = (ev) => {
      if (stopped) return;
      const ch = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(ch.length);
      copy.set(ch);
      chunks.push(copy);
      totalSamples += copy.length;

      // Compute DC-removed frame RMS energy for adaptive silence auto-stop
      let mean = 0;
      for (let i = 0; i < copy.length; i++) {
        mean += copy[i] ?? 0;
      }
      mean /= Math.max(1, copy.length);
      let sumSq = 0;
      for (let i = 0; i < copy.length; i++) {
        const s = (copy[i] ?? 0) - mean;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, copy.length));
      const frameMs = (copy.length / activeSampleRate) * 1000;
      const elapsedMs = Date.now() - startedAt;

      // Calibrate ambient noise floor over the first ~260ms ONLY if the frame is quiet;
      // if the user begins speaking immediately, keep the safe baseline and enter VAD directly.
      if (calibrationFrames < 3 && !hasSpoken && rms < 0.04) {
        calibrationFrames += 1;
        const clampedSample = Math.max(0.003, Math.min(0.025, rms));
        noiseFloorRms =
          calibrationFrames === 1 ? clampedSample : noiseFloorRms * 0.6 + clampedSample * 0.4;
        return;
      }

      const speechThreshold = Math.max(0.014, Math.min(0.065, noiseFloorRms * 2.5));
      const silenceThreshold = speechThreshold * 0.72;

      if (rms >= speechThreshold) {
        speechRunMs += frameMs;
        silenceRunMs = 0;
        // Require >= 140ms of energy so brief mouse-click thumps don't register as speech
        if (speechRunMs >= 140) {
          hasSpoken = true;
        }
      } else {
        speechRunMs = 0;
        if (!hasSpoken) {
          if (rms < silenceThreshold) {
            // Gently track slow ambient floor drift while waiting for speech
            noiseFloorRms = Math.max(0.003, Math.min(0.025, noiseFloorRms * 0.92 + rms * 0.08));
          }
          if (noSpeechTimeoutMs > 0 && elapsedMs >= noSpeechTimeoutMs) {
            triggerAutoStop();
          }
        } else {
          // Full silence advances timer 1:1; borderline decay advances 0.6x so steady hum never hangs
          silenceRunMs += rms < silenceThreshold ? frameMs : frameMs * 0.6;
          if (silenceStopMs > 0 && silenceRunMs >= silenceStopMs) {
            triggerAutoStop();
          }
        }
      }
    };

    source.connect(processor);
    processor.connect(ctx.destination);
  } catch (err) {
    cleanup();
    throw err;
  }

  const maxDurationMs = Math.max(5_000, Math.min(options?.maxDurationMs ?? 60_000, 180_000));
  maxTimer = window.setTimeout(() => {
    maxTimer = null;
    triggerAutoStop();
  }, maxDurationMs);

  return {
    stop: async () => {
      const sampleRate = ctx?.sampleRate || 48_000;
      const durationMs = Math.max(0, Date.now() - startedAt);
      cleanup();
      const merged = new Float32Array(totalSamples);
      let pos = 0;
      for (const c of chunks) {
        merged.set(c, pos);
        pos += c.length;
      }
      const resampled = await resampleTo16k(merged, sampleRate);
      const { pcm16, hadSpeech } = trimAndNormalizePcm(resampled, 16_000, noiseFloorRms);
      if (!hadSpeech || pcm16.length === 0) {
        return {
          wavBase64: '',
          durationMs,
          hadSpeech: false,
        };
      }
      const wavBytes = encodePcm16Wav(pcm16, 16_000);
      return {
        wavBase64: uint8ToBase64(wavBytes),
        durationMs,
        hadSpeech: true,
      };
    },
    cancel: () => {
      cleanup();
    },
  };
}
