"use client";

import { useEffect, useState } from "react";
import { AREA_GRID, canFindAreas, findAreas } from "@/lib/edgeDetection";
import { saveFrameAreas, type FrameAnalysisResult } from "@/lib/localDetection";
import styles from "@/styles/frameAnalysis.module.css";

interface FrameAnalysisPanelProps {
  detectionId: string;
  frameResults: FrameAnalysisResult[];
}

function thumbSrc(base64?: string) {
  return base64 ? `data:image/jpeg;base64,${base64}` : null;
}

// Changes smaller than this (percentage points) are shown as "little effect"
const SMALL = 0.5;

/** Strongest group of touching cells in the 7x7 grid, or null if no area clearly pushed to Deepfake. */
function strongestArea(areas: number[]) {
  const max = Math.max(...areas);
  if (max < SMALL) return null;
  const strong = (i: number) => areas[i] >= max * 0.6;
  const cells = new Set([areas.indexOf(max)]);
  for (const cell of cells) {
    const col = cell % AREA_GRID;
    const near = [
      cell - AREA_GRID,
      cell + AREA_GRID,
      ...(col > 0 ? [cell - 1] : []),
      ...(col < AREA_GRID - 1 ? [cell + 1] : []),
    ];
    near.filter((n) => n >= 0 && n < areas.length && strong(n)).forEach((n) => cells.add(n));
  }
  const rows = [...cells].map((c) => Math.floor(c / AREA_GRID));
  const cols = [...cells].map((c) => c % AREA_GRID);
  const top = Math.min(...rows);
  const left = Math.min(...cols);
  return {
    max,
    cells: [...cells],
    box: { top, left, rows: Math.max(...rows) - top + 1, cols: Math.max(...cols) - left + 1 },
  };
}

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
export default function FrameAnalysisPanel({
  detectionId,
  frameResults,
}: FrameAnalysisPanelProps) {
  // Start on the frame that pushed most towards Deepfake
  const [selectedIndex, setSelectedIndex] = useState(() =>
    frameResults.reduce(
      (best, f, i) => ((f.influence ?? 0) > (frameResults[best].influence ?? 0) ? i : best),
      0
    )
  );
  const [areasByFrame, setAreasByFrame] = useState<Record<number, number[]>>(() =>
    Object.fromEntries(frameResults.flatMap((f, i) => (f.areas ? [[i, f.areas]] : [])))
  );
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [imageSize, setImageSize] = useState({ width: 16, height: 9 });
  const [available, setAvailable] = useState(false);
  useEffect(() => setAvailable(canFindAreas(detectionId)), [detectionId]);

  const selected = frameResults[selectedIndex];

  if (!selected) return null;

  const hasInfluence = frameResults.some((f) => f.influence !== undefined);
  const selectedEffect = describe(selected.influence);
  const areas = areasByFrame[selectedIndex];
  const strongest = areas ? strongestArea(areas) : null;

  const handleFindAreas = async () => {
    const index = selectedIndex;
    setError("");
    setProgress(0);
    try {
      const found = await findAreas(detectionId, index, setProgress);
      setAreasByFrame((all) => ({ ...all, [index]: found }));
      saveFrameAreas(detectionId, index, found);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check this frame.");
    }
    setProgress(null);
  };

  const cellWidth = imageSize.width / AREA_GRID;
  const cellHeight = imageSize.height / AREA_GRID;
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
                onLoad={(e) =>
                  setImageSize({
                    width: e.currentTarget.naturalWidth,
                    height: e.currentTarget.naturalHeight,
                  })
                }
              />
            ) : (
              <span className={styles.previewPlaceholder}>No preview available</span>
            )}
            {selectedSrc && strongest && (
              // Same shape and fit as the picture, so the areas line up with it
              <svg
                className={styles.areaOverlay}
                viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
                role="img"
                aria-label="Area that pushed the result towards Deepfake"
              >
                {strongest.cells.map((cell) => (
                  <rect
                    key={cell}
                    x={(cell % AREA_GRID) * cellWidth}
                    y={Math.floor(cell / AREA_GRID) * cellHeight}
                    width={cellWidth}
                    height={cellHeight}
                    fill="#f87171"
                    fillOpacity={0.4 * (areas[cell] / strongest.max)}
                  />
                ))}
                <rect
                  x={strongest.box.left * cellWidth}
                  y={strongest.box.top * cellHeight}
                  width={strongest.box.cols * cellWidth}
                  height={strongest.box.rows * cellHeight}
                  fill="none"
                  stroke="#f87171"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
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
          {areas && (
            <div className={styles.metaRow}>
              <span className={styles.metaLabel}>Suspicious area</span>
              <span className={styles.metaValue}>
                {strongest
                  ? `Red box (up to +${strongest.max.toFixed(1)} points)`
                  : "No area clearly pushed towards Deepfake"}
              </span>
              {strongest && (
                <p className={styles.subtitle}>
                  Hiding the red area lowers the fake score. This is what the model reacted to, not
                  proof of editing.
                </p>
              )}
            </div>
          )}
          {!areas && available && (
            <button
              type="button"
              className={styles.areaButton}
              onClick={handleFindAreas}
              disabled={progress !== null}
            >
              {progress === null ? "Find suspicious area in this frame" : `Checking... ${progress}%`}
            </button>
          )}
          {!areas && !available && hasInfluence && (
            <p className={styles.subtitle}>
              To find suspicious areas, analyze this video again and open its new result.
            </p>
          )}
          {error && <p className={styles.fakeText}>{error}</p>}
        </div>
      </div>
    </section>
  );
}
