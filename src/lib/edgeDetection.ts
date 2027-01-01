/* Runs the InceptionV3 + BiLSTM model inside the browser (ONNX Runtime Web).
   The video is only read from the user's device. It is never sent to a server. */
import type { FrameAnalysisResult, LocalDetectionResult } from "@/lib/localDetection";

const FRAME_COUNT = 30;
const SIZE = 224;
const FEATURES = 2048;
const FRAME_VALUES = SIZE * SIZE * 3;

// Model versions that have browser model files in public/edge/<version>/
const EDGE_MODELS: Record<string, { cnn: string; head: string }> = {
  "v1.0": { cnn: "/edge/v1.0/cnn_v2.onnx", head: "/edge/v1.0/head.onnx" },
};

interface OrtTensor {
  data: Float32Array;
}
interface OrtSession {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
}
interface Ort {
  env: { wasm: { wasmPaths: string; proxy: boolean } };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => OrtTensor;
  InferenceSession: {
    create(url: string, options: { executionProviders: string[] }): Promise<OrtSession>;
  };
}

declare global {
  interface Window {
    ort?: Ort;
  }
}

let ortPromise: Promise<Ort> | null = null;
const sessions = new Map<string, Promise<{ cnn: OrtSession; head: OrtSession }>>();

function loadOrt(): Promise<Ort> {
  ortPromise ??= new Promise<Ort>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/edge/ort/ort.wasm.min.js";
    script.onload = () => {
      if (!window.ort) return reject(new Error("The model runner did not start."));
      window.ort.env.wasm.wasmPaths = `${window.location.origin}/edge/ort/`;
      window.ort.env.wasm.proxy = true; // run in a worker so the page does not freeze
      resolve(window.ort);
    };
    script.onerror = () => reject(new Error("Could not load the model runner."));
    document.head.append(script);
  }).catch((err) => {
    ortPromise = null; // allow another try
    throw err;
  });
  return ortPromise;
}

function loadModel(ort: Ort, version: string) {
  let loading = sessions.get(version);
  if (!loading) {
    const files = EDGE_MODELS[version];
    const options = { executionProviders: ["wasm"] };
    loading = (async () => ({
      cnn: await ort.InferenceSession.create(files.cnn, options),
      head: await ort.InferenceSession.create(files.head, options),
    }))().catch((err) => {
      sessions.delete(version); // allow another try
      console.error("[Edge model]", err);
      throw new Error("Could not load the detection model. Check your connection and try again.");
    });
    sessions.set(version, loading);
  }
  return loading;
}

function waitFor(video: HTMLVideoElement, event: string, start: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: string) => {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener("error", onError);
      if (error) reject(new Error(error));
      else resolve();
    };
    const onEvent = () => finish();
    const onError = () =>
      finish("This browser cannot read the video. Please use an MP4 (H.264) file.");
    const timer = setTimeout(() => finish("Reading the video took too long."), 20_000);
    video.addEventListener(event, onEvent);
    video.addEventListener("error", onError);
    start();
  });
}

/** Browsers do not give the FPS, so play a moment and measure the time between frames. */
async function measureFps(video: HTMLVideoElement): Promise<number> {
  if (!("requestVideoFrameCallback" in video)) return 0;
  const times: number[] = [];
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 1500);
    const onFrame = (_now: number, meta: { mediaTime: number }) => {
      times.push(meta.mediaTime);
      if (times.length < 20) video.requestVideoFrameCallback(onFrame);
      else {
        clearTimeout(timer);
        resolve();
      }
    };
    video.requestVideoFrameCallback(onFrame);
    video.play().catch(() => resolve());
  });
  video.pause();
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((g) => g > 0)
    .sort((a, b) => a - b);
  return gaps.length >= 5 ? Math.round(100 / gaps[gaps.length >> 1]) / 100 : 0;
}

/** Same maths as cv2.resize (INTER_LINEAR), which the Python service uses. */
function resizeLikeOpenCV(src: Uint8ClampedArray, width: number, height: number, out: Float32Array) {
  for (let y = 0; y < SIZE; y++) {
    const fy = Math.max(0, ((y + 0.5) * height) / SIZE - 0.5);
    const y0 = Math.min(height - 1, Math.floor(fy));
    const y1 = Math.min(height - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < SIZE; x++) {
      const fx = Math.max(0, ((x + 0.5) * width) / SIZE - 0.5);
      const x0 = Math.min(width - 1, Math.floor(fx));
      const x1 = Math.min(width - 1, x0 + 1);
      const wx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const top = src[(y0 * width + x0) * 4 + c] * (1 - wx) + src[(y0 * width + x1) * 4 + c] * wx;
        const bottom = src[(y1 * width + x0) * 4 + c] * (1 - wx) + src[(y1 * width + x1) * 4 + c] * wx;
        out[(y * SIZE + x) * 3 + c] = Math.round(top * (1 - wy) + bottom * wy) / 255;
      }
    }
  }
}

function getContext(width: number, height: number, willReadFrequently = false) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently });
  if (!ctx) throw new Error("This browser cannot read video frames.");
  return { canvas, ctx };
}

async function readVideo(file: File, onFrame: (done: number) => void) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file); // local address, not an upload
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  try {
    await waitFor(video, "loadeddata", () => {
      video.src = url;
    });
    const { duration, videoWidth: width, videoHeight: height } = video;
    if (!Number.isFinite(duration) || !width || !height) {
      throw new Error("This file has no readable video.");
    }

    const fps = await measureFps(video);
    const sourceFrameCount = Math.round(duration * fps);
    const full = getContext(width, height, true);
    const thumb = getContext(240, Math.max(1, Math.round((240 * height) / width)));
    const pixels: Float32Array[] = [];
    const frameResults: FrameAnalysisResult[] = [];

    for (let i = 0; i < FRAME_COUNT; i++) {
      const start = (i * duration) / FRAME_COUNT;
      await waitFor(video, "seeked", () => {
        video.currentTime = Math.min(start + 0.001, Math.max(0, duration - 0.001));
      });
      full.ctx.drawImage(video, 0, 0);
      const frame = new Float32Array(FRAME_VALUES);
      resizeLikeOpenCV(full.ctx.getImageData(0, 0, width, height).data, width, height, frame);
      pixels.push(frame);

      thumb.ctx.drawImage(video, 0, 0, thumb.canvas.width, thumb.canvas.height);
      frameResults.push({
        frameIndex: i,
        sourceFrameIndex: Math.floor((i * sourceFrameCount) / FRAME_COUNT),
        timestampSec: Math.round(start * 100) / 100,
        thumbnailBase64: thumb.canvas.toDataURL("image/jpeg", 0.6).split(",")[1],
      });
      onFrame(i + 1);
    }

    return { pixels, frameResults, fps, sourceFrameCount, duration, width, height };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

async function scoreSequence(ort: Ort, head: OrtSession, sequence: Float32Array) {
  const input = new ort.Tensor("float32", sequence, [1, FRAME_COUNT, FEATURES]);
  return (await head.run({ [head.inputNames[0]]: input }))[head.outputNames[0]].data[0];
}

// The last analyzed video, kept in this tab's memory only, so its frames can be checked further.
let lastVideo: {
  id: string;
  modelVersion: string;
  pixels: Float32Array[];
  features: Float32Array;
  score: number;
} | null = null;

export const AREA_GRID = 7;
const AREA_CELL = SIZE / AREA_GRID; // 32 pixels

export function canFindAreas(id: string) {
  return lastVideo?.id === id;
}

function gaussian(sigma: number) {
  const radius = Math.ceil(sigma * 3);
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) =>
    Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma))
  );
  const total = weights.reduce((a, b) => a + b, 0);
  return { radius, weights: weights.map((w) => w / total) };
}

const mirror = (i: number) => (i < 0 ? -i : i >= SIZE ? 2 * SIZE - 2 - i : i);

function blurFrame(src: Float32Array, sigma: number): Float32Array {
  const { radius, weights } = gaussian(sigma);
  const pass = (from: Float32Array, step: number, lineStep: number) => {
    const to = new Float32Array(FRAME_VALUES);
    for (let line = 0; line < SIZE; line++) {
      for (let i = 0; i < SIZE; i++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = -radius; k <= radius; k++) {
            sum += weights[k + radius] * from[line * lineStep + mirror(i + k) * step + c];
          }
          to[line * lineStep + i * step + c] = sum;
        }
      }
    }
    return to;
  };
  return pass(pass(src, 3, SIZE * 3), SIZE * 3, 3);
}

/** 1 inside [start, end), 0 outside, with a soft edge so the edge itself does not affect the model. */
function softRange(start: number, end: number): Float32Array {
  const { radius, weights } = gaussian(6);
  return Float32Array.from({ length: SIZE }, (_, i) => {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      const p = mirror(i + k);
      if (p >= start && p < end) sum += weights[k + radius];
    }
    return sum;
  });
}

/** Blur one part of a frame at a time and score the video again. If the fake score drops,
    that part pushed the result towards Deepfake. Returns a 7x7 grid in percentage points. */
export async function findAreas(
  id: string,
  frameIndex: number,
  onProgress: (pct: number) => void
): Promise<number[]> {
  const video = lastVideo;
  if (video?.id !== id) throw new Error("Analyze this video again to check its areas.");

  const ort = await loadOrt();
  const { cnn, head } = await loadModel(ort, video.modelVersion);
  const frame = video.pixels[frameIndex];
  const blurred = blurFrame(frame, 20);
  const windows = AREA_GRID - 1; // each window covers 2x2 cells and overlaps its neighbours
  const ranges = Array.from({ length: windows }, (_, i) =>
    softRange(i * AREA_CELL, (i + 2) * AREA_CELL)
  );
  const sums = new Array<number>(AREA_GRID * AREA_GRID).fill(0);
  const counts = new Array<number>(AREA_GRID * AREA_GRID).fill(0);

  for (let row = 0; row < windows; row++) {
    for (let col = 0; col < windows; col++) {
      const hidden = new Float32Array(FRAME_VALUES);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const m = ranges[row][y] * ranges[col][x];
          for (let c = 0; c < 3; c++) {
            const p = (y * SIZE + x) * 3 + c;
            hidden[p] = frame[p] * (1 - m) + blurred[p] * m;
          }
        }
      }
      const input = new ort.Tensor("float32", hidden, [1, SIZE, SIZE, 3]);
      const output = await cnn.run({ [cnn.inputNames[0]]: input });
      const sequence = video.features.slice();
      sequence.set(output.features_app.data, frameIndex * FEATURES);
      const change = (video.score - (await scoreSequence(ort, head, sequence))) * 100;
      for (const cell of [0, 1, AREA_GRID, AREA_GRID + 1]) {
        sums[row * AREA_GRID + col + cell] += change;
        counts[row * AREA_GRID + col + cell]++;
      }
      onProgress(Math.round(((row * windows + col + 1) / (windows * windows)) * 100));
    }
  }
  return sums.map((sum, i) => Math.round((sum / counts[i]) * 100) / 100);
}

/** Copy of the features where one frame is replaced by the average of the other frames. */
function hideFrame(features: Float32Array, hidden: number): Float32Array {
  const copy = features.slice();
  for (let f = 0; f < FEATURES; f++) {
    let sum = 0;
    for (let i = 0; i < FRAME_COUNT; i++) if (i !== hidden) sum += features[i * FEATURES + f];
    copy[hidden * FEATURES + f] = sum / (FRAME_COUNT - 1);
  }
  return copy;
}

export async function analyzeVideoInBrowser(
  file: File,
  modelVersion: string,
  onProgress: (pct: number) => void
): Promise<LocalDetectionResult> {
  if (!EDGE_MODELS[modelVersion]) {
    throw new Error(`Model ${modelVersion} is not available in the browser yet. Please use v1.0.`);
  }

  const started = performance.now();
  onProgress(2);
  const video = await readVideo(file, (done) => onProgress(2 + done)); // up to 32%

  const ort = await loadOrt();
  const { cnn, head } = await loadModel(ort, modelVersion);
  onProgress(40);

  const features = new Float32Array(FRAME_COUNT * FEATURES);
  for (let i = 0; i < FRAME_COUNT; i++) {
    // slice(): the worker takes the data it is given, and findAreas() needs the frame later
    const input = new ort.Tensor("float32", video.pixels[i].slice(), [1, SIZE, SIZE, 3]);
    const output = await cnn.run({ [cnn.inputNames[0]]: input });
    // "features_app" gives the same result as model.predict() in the Python service.
    features.set(output.features_app.data, i * FEATURES);
    onProgress(40 + Math.round(((i + 1) / FRAME_COUNT) * 58));
  }

  const scoreOf = (sequence: Float32Array) => scoreSequence(ort, head, sequence);
  const score = await scoreOf(features.slice()); // copy: the worker takes the data it is given
  if (!Number.isFinite(score)) throw new Error("The model did not return a valid score.");
  const isFake = score >= 0.5;

  // How much did each frame matter? Hide one frame at a time and score the video again.
  for (let i = 0; i < FRAME_COUNT; i++) {
    const change = score - (await scoreOf(hideFrame(features, i)));
    video.frameResults[i].influence = Math.round(change * 10_000) / 100;
  }
  onProgress(100);

  const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  lastVideo = { id, modelVersion, pixels: video.pixels, features, score };

  return {
    id,
    uploadedFileName: file.name,
    status: "completed",
    predictionResult: isFake ? "Deepfake" : "Real",
    confidenceScore: Math.round((isFake ? score : 1 - score) * 10_000) / 100,
    framesProcessed: FRAME_COUNT,
    processingTime: Math.round((performance.now() - started) / 10) / 100,
    createdAt: new Date().toISOString(),
    modelVersion: { version: modelVersion },
    frameResults: video.frameResults,
    videoMetadata: {
      fps: video.fps,
      sourceFrameCount: video.sourceFrameCount,
      framesGenerated: FRAME_COUNT,
      durationSec: Math.round(video.duration * 100) / 100,
      width: video.width,
      height: video.height,
      fileFormat: file.type || "video/mp4",
      fileSizeBytes: file.size,
    },
  };
}
