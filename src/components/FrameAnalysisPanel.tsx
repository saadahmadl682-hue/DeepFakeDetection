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

/** Shows the frames the model looked at. The model scores the whole video, not single frames. */
export default function FrameAnalysisPanel({ frameResults }: FrameAnalysisPanelProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selected = frameResults[selectedIndex];

  if (!selected) return null;

  const selectedSrc = thumbSrc(selected.thumbnailBase64);

  return (
    <section className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title}>Frames Checked</h2>
        <p className={styles.subtitle}>
          The model looked at these {frameResults.length} frames together and gave one result for
          the whole video.
        </p>
      </div>

      <div className={styles.strip}>
        {frameResults.map((frame, index) => {
          const src = thumbSrc(frame.thumbnailBase64);
          return (
            <button
              key={frame.frameIndex}
              type="button"
              className={`${styles.frameChip} ${selectedIndex === index ? styles.frameSelected : ""}`}
              onClick={() => setSelectedIndex(index)}
              title={`Frame ${index + 1}`}
            >
              {src ? (
                <img src={src} alt={`Frame ${index + 1}`} className={styles.chipThumb} />
              ) : (
                <span className={styles.chipIndex}>{index + 1}</span>
              )}
              <span className={styles.chipLabel}>{frame.timestampSec.toFixed(1)}s</span>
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
        </div>
      </div>
    </section>
  );
}
