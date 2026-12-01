// src/services/webCodecsResilience.ts
// Pure helpers for WebCodecs VideoEncoder / AudioEncoder lifecycle resilience
// (Proposal 0016 / ISS-006: prevent & recover from "Codec reclaimed due to inactivity").

export const MAX_VIDEO_ENCODER_RECOVERIES = 3;

/**
 * Returns true when an error originates from browser/GPU codec reclamation
 * (e.g. Chromium "Codec reclaimed due to inactivity." or calling encode/flush
 * on an already-reclaimed closed VideoEncoder).
 */
export function isCodecReclaimedError(err: unknown): boolean {
  if (!err) return false;
  const name =
    typeof err === 'object' && 'name' in err && typeof (err as { name?: unknown }).name === 'string'
      ? (err as { name: string }).name
      : '';
  const message =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
        ? (err as { message: string }).message
        : String(err);

  const combined = `${name} ${message}`;
  return /reclaimed|inactivity|closed codec|codec is closed|state is ['"]?closed['"]?/i.test(combined);
}

/**
 * mp4-muxer v5.2.2+: decoderConfig.colorSpace === null crashes colr() box generation.
 * Normalizes null → undefined while leaving valid colorSpace objects untouched.
 */
export function normalizeVideoChunkMeta(
  meta?: EncodedVideoChunkMetadata
): EncodedVideoChunkMetadata | undefined {
  if (!meta?.decoderConfig) return meta;
  if (meta.decoderConfig.colorSpace === null) {
    return {
      ...meta,
      decoderConfig: {
        ...meta.decoderConfig,
        colorSpace: undefined,
      },
    };
  }
  return meta;
}
