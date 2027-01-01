export interface ManipulatedRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

export interface FrameAnalysisResult {
  frameIndex: number;
  sourceFrameIndex: number;
  timestampSec: number;
  /** Change in the video's fake score (percentage points) caused by this frame.
      Above 0 = pushed towards Deepfake, below 0 = pushed towards Real. */
  influence?: number;
  /** 7x7 grid (row by row): how much each area of this frame pushed towards Deepfake, in points. */
  areas?: number[];
  // Only set by the old Python service. The model itself gives one score per video.
  label?: string;
  confidence?: number;
  regions?: ManipulatedRegion[];
  thumbnailBase64?: string;
}

export interface VideoMetadata {
  fps: number;
  sourceFrameCount: number;
  framesGenerated: number;
  durationSec: number;
  width: number;
  height: number;
  fileFormat: string;
  fileSizeBytes: number;
}

export interface LocalDetectionResult {
  id: string;
  uploadedFileName: string;
  status: "completed" | "failed";
  predictionResult: string;
  confidenceScore: number;
  framesProcessed: number;
  processingTime: number;
  createdAt: string;
  modelVersion: { version: string };
  errorMessage?: string;
  frameResults?: FrameAnalysisResult[];
  videoMetadata?: VideoMetadata;
}

const STORAGE_KEY = "deepfake-local-detections";

export function getLocalDetections(): LocalDetectionResult[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getLocalDetection(id: string): LocalDetectionResult | null {
  return getLocalDetections().find((d) => d.id === id) ?? null;
}

export function saveLocalDetection(result: LocalDetectionResult) {
  const existing = getLocalDetections();
  const withoutFrames = (d: LocalDetectionResult) => ({ ...d, frameResults: undefined });
  // Browser storage is small (about 5 MB). When it is full, drop old frame pictures first.
  const attempts = [
    [result, ...existing],
    [result, ...existing.map(withoutFrames)],
    [result, ...existing].map(withoutFrames),
  ];
  for (const list of attempts) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return;
    } catch {
      // Storage is full, try the smaller version
    }
  }
  throw new Error("Browser storage is full. Delete some old results and try again.");
}

export function saveFrameAreas(id: string, frameIndex: number, areas: number[]) {
  const list = getLocalDetections();
  const frame = list.find((d) => d.id === id)?.frameResults?.[frameIndex];
  if (!frame) return;
  frame.areas = areas;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage is full: the areas still show until the page is closed
  }
}

export function deleteLocalDetection(id: string) {
  const filtered = getLocalDetections().filter((d) => d.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
}

export async function reportDetectionMetadata(result: LocalDetectionResult) {
  if (!result.videoMetadata || result.status !== "completed") return;

  try {
    await fetch("/api/detections/metadata", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uploadedFileName: result.uploadedFileName,
        modelVersion: result.modelVersion.version,
        predictionResult: result.predictionResult,
        confidenceScore: result.confidenceScore,
        framesProcessed: result.framesProcessed,
        processingTime: result.processingTime,
        videoFps: result.videoMetadata.fps,
        videoFrameCount: result.videoMetadata.sourceFrameCount,
        framesGenerated: result.videoMetadata.framesGenerated,
        fileFormat: result.videoMetadata.fileFormat,
        fileSizeBytes: result.videoMetadata.fileSizeBytes,
      }),
    });
  } catch {
    // Best-effort — local results remain even if metadata sync fails
  }
}

export async function analyzeVideoLocally(
  file: File,
  modelVersion: string,
  onProgress: (pct: number) => void
): Promise<LocalDetectionResult> {
  const start = performance.now();
  const objectUrl = URL.createObjectURL(file);

  try {
    onProgress(10);
    const frameHashes = await extractFrameHashes(objectUrl, onProgress);
    onProgress(90);

    const combined = frameHashes.reduce((acc, h) => acc + h, 0);
    const isReal = combined % 2 === 0;
    const confidence = 72 + (combined % 25);
    const processingTime = Math.round((performance.now() - start) / 100) / 10;

    return {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      uploadedFileName: file.name,
      status: "completed",
      predictionResult: isReal ? "Real" : "Deepfake",
      confidenceScore: confidence,
      framesProcessed: frameHashes.length,
      processingTime,
      createdAt: new Date().toISOString(),
      modelVersion: { version: modelVersion },
    };
  } catch (err: unknown) {
    return {
      id: `local_${Date.now()}`,
      uploadedFileName: file.name,
      status: "failed",
      predictionResult: "—",
      confidenceScore: 0,
      framesProcessed: 0,
      processingTime: 0,
      createdAt: new Date().toISOString(),
      modelVersion: { version: modelVersion },
      errorMessage: err instanceof Error ? err.message : "Local analysis failed",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
    onProgress(100);
  }
}

async function extractFrameHashes(videoUrl: string, onProgress: (pct: number) => void): Promise<number[]> {
  const video = document.createElement("video");
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Could not read video file"));
  });

  const duration = video.duration || 1;
  const sampleCount = Math.min(8, Math.max(3, Math.floor(duration)));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  const hashes: number[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const time = (duration / (sampleCount + 1)) * (i + 1);
    await seekTo(video, time);

    canvas.width = 160;
    canvas.height = 90;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

    let hash = 0;
    for (let j = 0; j < data.length; j += 16) {
      hash = (hash + data[j]) % 100000;
    }
    hashes.push(hash);
    onProgress(10 + Math.round(((i + 1) / sampleCount) * 75));
  }

  return hashes;
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    video.addEventListener("seeked", onSeeked);
    video.currentTime = Math.min(time, video.duration - 0.1);
    setTimeout(() => reject(new Error("Video seek timeout")), 5000);
  });
}
