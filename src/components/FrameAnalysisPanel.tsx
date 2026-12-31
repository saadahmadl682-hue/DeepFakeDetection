"use client";

import { useState } from "react";
import type { FrameAnalysisResult } from "@/lib/localDetection";
import styles from "@/styles/frameAnalysis.module.css";

interface FrameAnalysisPanelProps {
  frameResults: FrameAnalysisResult[];
}

function thumbSrc(base64?: string) {
  return base64 ? `data:image/jpeg;base64,${base64}` : null;
}

// Changes smaller than this (percentage points) are shown as "little effect"
const SMALL = 0.5;

function describe(influence?: number) {
  if (influence === undefined) return null;
  const points = `${influence > 0 ? "+" : ""}${influence.toFixed(1)}`;
  if (Math.abs(influence) < SMALL) {
    return { points, short: "Little effect", chip: "", text: "" };
  }
  return influence > 0
    ? { points, short: "Towards Deepfake", chip: styles.frameFake, text: styles.fakeText }
    : { points, short: "Towards Real", chip: styles.frameReal, text: styles.realText };
}

/** Shows the frames the model looked at and how much each one changed the video's score.
    The model scores the whole video, so this is influence, not a real/fake label per frame. */
export default function FrameAnalysisPanel({ frameResults }: FrameAnalysisPanelProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selected = frameResults[selectedIndex];

  if (!selected) return null;

  const hasInfluence = frameResults.some((f) => f.influence !== undefined);
  const selectedEffect = describe(selected.influence);
  const selectedSrc = thumbSrc(selected.thumbnailBase64);

  return (
    <section className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title}>{hasInfluence ? "Frame Influence" : "Frames Checked"}</h2>
        <p className={styles.subtitle}>
          The model looked at these {frameResults.length} frames together and gave one result for
          the whole video.
          {hasInfluence &&
            " Red frames pushed the result towards Deepfake, green frames towards Real. This shows influence. It does not prove that a single frame is fake."}
        </p>
      </div>

      <div className={styles.strip}>
        {frameResults.map((frame, index) => {
          const src = thumbSrc(frame.thumbnailBase64);
          const effect = describe(frame.influence);
          return (
            <button
              key={frame.frameIndex}
              type="button"
              className={`${styles.frameChip} ${effect?.chip ?? ""} ${selectedIndex === index ? styles.frameSelected : ""}`}
              onClick={() => setSelectedIndex(index)}
              title={`Frame ${index + 1}${effect ? `: ${effect.short} (${effect.points})` : ""}`}
            >
              {src ? (
                <img src={src} alt={`Frame ${index + 1}`} className={styles.chipThumb} />
              ) : (
                <span className={styles.chipIndex}>{index + 1}</span>
              )}
              <span className={styles.chipLabel}>{effect ? effect.points : `${frame.timestampSec.toFixed(1)}s`}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.detail}>
        <div className={styles.preview}>
          <div className={styles.previewInner}>
            {selectedSrc ? (
              <img
                src={selectedSrc}
                alt={`Frame ${selectedIndex + 1} preview`}
                className={styles.previewImage}
              />
            ) : (
              <span className={styles.previewPlaceholder}>No preview available</span>
            )}
          </div>
        </div>

        <div className={styles.meta}>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>Frame</span>
            <span className={styles.metaValue}>
              {selectedIndex + 1} of {frameResults.length}
            </span>
          </div>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>Timestamp</span>
            <span className={styles.metaValue}>{selected.timestampSec.toFixed(2)}s</span>
          </div>
          {selectedEffect && (
            <div className={styles.metaRow}>
              <span className={styles.metaLabel}>Effect on the result</span>
              <span className={`${styles.metaValue} ${selectedEffect.text}`}>
                {selectedEffect.short} ({selectedEffect.points} points)
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
