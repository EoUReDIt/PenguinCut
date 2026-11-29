# GPU Hardware Acceleration in PenguinCut

PenguinCut avoids slow CPU/WASM video transcoding (such as `ffmpeg.wasm`) and instead offloads video decoding, frame compositing, and H.264 encoding directly to the device's **GPU hardware media engines** (Apple VideoToolbox on macOS/iOS, NVIDIA NVENC/NVDEC, Intel Quick Sync, AMD VCN, and Android MediaCodec) through the browser's **WebCodecs API**.

This document explains how each stage of the pipeline uses GPU hardware acceleration, how GPU memory and pipelines are kept leak-free, what intentionally runs on CPU, and how automatic fallbacks work.

---

## High-Level Pipeline Comparison

| Stage | Traditional CPU / WASM Editor | PenguinCut (WebCodecs GPU) | Source File |
| :--- | :--- | :--- | :--- |
| **AI frame extraction** | Full-stream CPU decode | Byte-sliced MP4 keyframe read + `VideoDecoder` (`prefer-hardware`) | `src/services/mp4KeyframeDecoder.ts` |
| **Desktop export decode** | CPU decode or real-time 1x playback | Deterministic offline `VideoDecoder` (`prefer-hardware`) | `src/services/offlineFrameDecoder.ts` |
| **Frame & overlay compositing** | CPU pixel buffer loops | GPU-backed 2D `<canvas>` with single reused overlay surface | `src/services/previewCompositorBase.ts`, `src/services/videoStitcherWebCodecs.ts` |
| **MP4 H.264 encoding** | CPU `libx264` in WASM | Hardware `VideoEncoder` (`prefer-hardware`, 30fps CFR) | `src/services/videoStitcherWebCodecs.ts` |
| **Audio mixing & muxing** | Single-threaded WASM | `OfflineAudioContext` + `AudioEncoder` (AAC-LC) + `mp4-muxer` (OPFS) | `src/services/videoStitcherWebCodecs.ts`, `src/services/exportMuxerTarget.ts` |

---

## 1. GPU-Accelerated Keyframe Decoding (AI Analysis)

**Files:** `reportist-video/src/services/mp4KeyframeDecoder.ts`, `reportist-video/src/services/videoCompressor.ts`

Before sending sample frames to the AI vision model, PenguinCut extracts keyframes without decoding the whole video:

1. **Container-level byte slicing:** Parses the MP4/MOV `moov`/`stbl` sample tables and reads only the exact byte ranges of the required keyframe (I-frame) samples via `File.slice()` (a few megabytes instead of gigabytes).
2. **Hardware-first codec probing:** Builds codec configuration candidates—including full iPhone 10-bit HEVC (`hvcC`) strings (such as `hvc1.2.4.L123.B0`) and Dolby Vision (`dvh1` → `hvc1`) normalization—and probes `VideoDecoder.isConfigSupported()` with `hardwareAcceleration: 'prefer-hardware'` before `'prefer-software'`.
3. **Zero GPU surface starvation:** Inside the `VideoDecoder` `output` callback, each decoded `VideoFrame` is immediately rasterized to a JPEG data URL and released via `frame.close()` inside a `finally` block. Holding zero `VideoFrame` references prevents exhausting small hardware decoder output-surface pools.
4. **Hardware stall recovery:** Hardware decoders are guarded by an idle progress timeout (`6,000 ms` budget). If a GPU driver stalls, the decoder is closed cleanly and immediately retried with `'prefer-software'`, or falls back to `<video>` decoding.

---

## 2. Deterministic Offline GPU Decoding (Desktop Export & Shot Snapping)

**Files:** `reportist-video/src/services/offlineFrameDecoder.ts`, `reportist-video/src/services/shotBoundary.ts`

During desktop MP4 export and on-device shot-boundary snapping (`±1.5 s` around cut edges):

- Instead of real-time 1x `<video>.play()` screen-capture (which drops or duplicates frames whenever rendering takes longer than 33 ms), PenguinCut feeds raw MP4/MOV samples directly into `VideoDecoder` configured with `hardwareAcceleration: 'prefer-hardware'`.
- `optimizeForLatency` is intentionally left **off** during offline decoding so the hardware decoder's B-frame reorder buffer (DPB) stays intact and frames are emitted in accurate presentation order without drops or inversions.
- QuickTime `.MOV` negative `ctts` offsets, `edts`/`elst` presentation offsets, and `tkhd` rotation matrices are normalized so hardware-decoded frames match `<video>` preview orientation pixel-for-pixel.
- Decoded `VideoFrame` instances are drawn onto a single reused display canvas and immediately closed (`frame.close()`).

*(On mobile devices, `OFFLINE_DECODE_ENABLED` is disabled so mobile exports use the proven hardware `<video>` sequential playback path with `requestVideoFrameCallback` to stay within strict mobile memory and thermal budgets.)*

---

## 3. GPU-Backed Compositing & VRAM Discipline

**Files:** `reportist-video/src/services/videoStitcherWebCodecs.ts`, `reportist-video/src/services/previewCompositorBase.ts`

- **Hardware 2D canvas compositor:** Frames, aspect-ratio cover crops (16:9 / 9:16), rotation, title/date/location/caption overlays, and HyperFrames intros/outros/chapter bridges are composited onto a `<canvas>` backed by the browser's GPU graphics pipeline (Metal / Direct3D / Vulkan / Skia).
- **Single reused overlay canvas:** Rather than allocating one offscreen canvas per cut (which could allocate ~1.6 GB of GPU/RAM textures on a 100-cut timeline), a single `sharedOverlayCanvas` is cleared and overwritten per segment.
- **No `desynchronized: true` tearing:** Uses a standard 2D context (`{ alpha: false }`) because `desynchronized: true` can cause GPU texture synchronization tearing on iOS/WebKit when copying into a `VideoFrame`.

---

## 4. GPU-Accelerated H.264 Video Encoding (MP4 Export)

**File:** `reportist-video/src/services/videoStitcherWebCodecs.ts`

When exporting an MP4, `videoStitcher.ts` routes directly to `stitchVideosWebCodecs()` whenever `VideoEncoder` and `VideoFrame` are available:

1. **Hardware H.264 profile probing:** Tests `VideoEncoder.isConfigSupported()` with `hardwareAcceleration: 'prefer-hardware'` across H.264 profiles:
   - **1080p:** `avc1.64002a` → `avc1.640028` (High Profile Level 4.0/4.2) → `avc1.4d4028` → `avc1.420028` → `avc1.42001f`
   - **720p:** `avc1.640028` → `avc1.4d401f` (Main Profile Level 3.1) → `avc1.42001f`
2. **Constant Frame Rate (30fps CFR) bitrates:**
   - Desktop: **18 Mbps** (1080p) / **10 Mbps** (720p)
   - Mobile: **9 Mbps** (1080p) / **4.5 Mbps** (720p)
3. **Zero-copy `VideoFrame` handoff & immediate cleanup:**
   - Each composited frame is wrapped in `new VideoFrame(canvas, { timestamp, duration })`, submitted to `videoEncoder.encode(frame, { keyFrame })` (keyframe every 2 seconds or on scene boundaries), and **immediately closed (`frame.close()`)** to prevent GPU texture leaks.
4. **Non-blocking backpressure (no mid-stream `flush()`):**
   - Calling `videoEncoder.flush()` mid-export forces hardware H.264 reference/B-frame pipelines to drain, causing 20–50 ms stalls per flush.
   - Instead, PenguinCut monitors `videoEncoder.encodeQueueSize` and awaits the `dequeue` event only when queued frames exceed the threshold (**24** on desktop, **10** on mobile), draining down to half the threshold so the GPU stays saturated without overflowing VRAM.
5. **Streaming MP4 muxing:** Encoded H.264 chunks and AAC-LC audio chunks (`AudioEncoder`, 48 kHz stereo at 256 kbps or 192 kbps) are written directly into an MP4 container via `mp4-muxer`, streaming to the Origin Private File System (OPFS) when available to avoid holding large exports in RAM.

---

## 5. What Still Runs on CPU (By Design)

GPU media engines accelerate video codec math and compositing, while lightweight control and audio tasks stay on CPU:

- **MP4 container parsing & muxing:** Reading `moov`/`stbl` metadata (`mp4KeyframeDecoder.ts`) and packaging final H.264/AAC chunks into MP4 boxes (`mp4-muxer`).
- **Audio DSP & mixing:** Mixing original clip audio + BGM + fades/limiting in Web Audio `OfflineAudioContext`, plus on-device beat/energy-peak detection (`musicBeatAnalysis.ts`) and silence/speech detection (`audioCutAnalysis.ts`).
- **AI highlight selection:** Runs remotely on the configured cloud AI gateway / BYOK provider, or locally on your Ollama server (which uses your GPU if Ollama is GPU-enabled).

---

## 6. Automatic Fallback Hierarchy

If a browser, GPU driver, or codec does not support hardware WebCodecs, PenguinCut automatically degrades without failing the user's export:

1. **Decoding (analysis & desktop export):**
   `WebCodecs VideoDecoder (prefer-hardware)` → `WebCodecs VideoDecoder (prefer-software)` → `<video>` element + `requestVideoFrameCallback`
2. **Encoding (MP4 export):**
   `WebCodecs VideoEncoder (prefer-hardware)` + `mp4-muxer` → `MediaRecorder` real-time canvas stream (`src/services/videoStitcher.ts`)

---

## Related Verification Scripts

Deterministic checks for the offline WebCodecs GPU decoder (HEVC Main 10, QuickTime `ctts`, `edts`/`elst`, Dolby Vision, surface pool exhaustion, reorder-buffer deadlocks, and hardware-stall software fallback) are verified via:

```bash
npm run verify:frame-drop --workspace=reportist-video
npm run verify:preview-fallback --workspace=reportist-video
```
