/**
 * Zero-dependency browser WebAudio 16kHz Mono 16-bit PCM WAV recorder for offline local ASR
 * (whisper.cpp & sherpa-onnx Meta Omnilingual ASR). Zero audio leaves the local device.
 */

export interface RecordedWavAudio {
  wavBase64: string;
  durationMs: number;
}

export interface VoiceCaptureSession {
  stop: () => Promise<RecordedWavAudio>;
  cancel: () => void;
}

function downsampleTo16k(input: Float32Array, sampleRate: number): Int16Array {
  const targetRate = 16_000;
  if (sampleRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i] ?? 0));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = sampleRate / targetRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < newLength) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += input[i] ?? 0;
      count++;
    }
    const avg = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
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
  /** Invoked automatically when `maxDurationMs` is reached. */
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
    return await acquireWithTimeout({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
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

  const stopTracks = () => {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        /* ignore track stop errors */
      }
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
    source = ctx.createMediaStreamSource(stream);
    processor = ctx.createScriptProcessor(4096, 1, 1);

    processor.onaudioprocess = (ev) => {
      if (stopped) return;
      const ch = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(ch.length);
      copy.set(ch);
      chunks.push(copy);
      totalSamples += copy.length;
    };

    source.connect(processor);
    processor.connect(ctx.destination);
  } catch (err) {
    try {
      if (processor) {
        processor.onaudioprocess = null;
        processor.disconnect();
      }
      source?.disconnect();
    } catch {
      /* ignore teardown errors */
    }
    stopTracks();
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {
        /* ignore */
      });
    }
    throw err;
  }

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

  const maxDurationMs = Math.max(5_000, Math.min(options?.maxDurationMs ?? 60_000, 180_000));
  maxTimer = window.setTimeout(() => {
    maxTimer = null;
    if (!stopped) {
      stopped = true;
      if (options?.onAutoStop) {
        options.onAutoStop();
        // Guarantee mic tracks & AudioContext are released even if caller's callback omits stop().
        window.setTimeout(() => {
          if (!cleanedUp) cleanup();
        }, 0);
      } else {
        cleanup();
      }
    }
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
      const pcm16 = downsampleTo16k(merged, sampleRate);
      const wavBytes = encodePcm16Wav(pcm16, 16_000);
      return {
        wavBase64: uint8ToBase64(wavBytes),
        durationMs,
      };
    },
    cancel: () => {
      cleanup();
    },
  };
}
