
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BuyModelButton from "@/components/BuyModelButton";
import { analyzeVideoInBrowser } from "@/lib/edgeDetection";
import { reportDetectionMetadata, saveLocalDetection } from "@/lib/localDetection";
import { safeJson } from "@/lib/safeJson";
import styles from "@/styles/uploadForm.module.css";

interface ModelInfo {
  version: string;
  price: number;
  description: string | null;
  hasAccess: boolean;
}

const loadingMessages = [
  "Preparing your video for analysis...",
  "Extracting important video frames...",
  "Running deepfake detection...",
  "Analysing visual patterns...",
  "Checking video frames for manipulation...",
  "Finalising detection results...",
];

export default function UploadForm() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelVersion, setModelVersion] = useState("v1.0");
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<"idle" | "processing" | "error">("idle");
  const [error, setError] = useState("");
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);

  useEffect(() => {
    fetch("/api/models")
      .then((res) => (res.ok ? safeJson(res) : { models: [] }))
      .then((data) => {
        setModels(data.models ?? []);
        if (data.models?.length) {
          const firstAccessible = data.models.find((m: ModelInfo) => m.hasAccess);
          if (firstAccessible) setModelVersion(firstAccessible.version);
        }
      })
      .catch(() => setModels([]));
  }, []);

  useEffect(() => {
    if (stage !== "processing") return;

    const interval = setInterval(() => {
      setLoadingMessageIndex(
        (previous) => (previous + 1) % loadingMessages.length
      );
    }, 2500);

    return () => clearInterval(interval);
  }, [stage]);

  const selectedModel = models.find((m) => m.version === modelVersion);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!file) {
      setError("Please select a video file.");
      return;
    }

    if (selectedModel && !selectedModel.hasAccess) {
      setError("You need to purchase this model before analyzing.");
      return;
    }

    setError("");
    setLoadingMessageIndex(0);
    setStage("processing");
    setProgress(0);

    try {
      const result = await analyzeVideoInBrowser(file, modelVersion, setProgress);
      saveLocalDetection(result);
      await reportDetectionMetadata(result);
      router.push(`/dashboard/${result.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStage("error");
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <p className={styles.statusText}>
        Your video is analyzed inside this browser. The video is never uploaded.
        Only the result and file details (name, size, FPS) are saved on our server.
      </p>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="model">
          Model Version
        </label>

        <select
          id="model"
          className={styles.select}
          value={modelVersion}
          onChange={(e) => setModelVersion(e.target.value)}
          disabled={stage === "processing"}
        >
          {models.map((m) => (
            <option key={m.version} value={m.version}>
              {m.version}
              {m.price === 0 ? " (Free)" : ` ($${m.price})`}
              {!m.hasAccess ? " — Locked" : ""}
            </option>
          ))}
        </select>

        {selectedModel?.description && (
          <p className={styles.statusText}>{selectedModel.description}</p>
        )}

        {selectedModel && !selectedModel.hasAccess && (
          <div style={{ marginTop: "12px" }}>
            <BuyModelButton modelVersion={selectedModel.version} />
          </div>
        )}
      </div>

      <div className={styles.dropzone}>
        <input
          id="file"
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          onChange={handleFileChange}
          disabled={stage === "processing"}
          className={styles.fileInput}
        />

        <label htmlFor="file" className={styles.dropzoneLabel}>
          {file ? file.name : "Click to choose a video file (MP4 works best, MOV, WebM)"}
        </label>
      </div>

      {stage === "processing" && (
        <div className={styles.progressWrap}>
          <div className={styles.progressBar}>
            <div
              className={styles.progressFill}
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className={styles.statusText}>
            <span className={styles.spinner} />
            {loadingMessages[loadingMessageIndex]} {progress}%
          </p>
        </div>
      )}

      {error && <p className={styles.error}>{error}</p>}

      <button
        type="submit"
        className={styles.submitBtn}
        disabled={
          stage === "processing" ||
          (selectedModel !== undefined && !selectedModel.hasAccess)
        }
      >
        {stage === "idle" || stage === "error"
          ? "Analyze Video Locally"
          : "Processing..."}
        <span className={styles.arrow}>→</span>
      </button>
    </form>
  );
}
