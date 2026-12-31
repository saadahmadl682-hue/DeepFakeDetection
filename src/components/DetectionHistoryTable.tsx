"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getLocalDetections, deleteLocalDetection } from "@/lib/localDetection";
import styles from "@/styles/detectionHistory.module.css";

export default function DetectionHistoryTable() {
  const [detections, setDetections] = useState(getLocalDetections());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setDetections(getLocalDetections());
    setLoading(false);
  }, []);

  const handleDelete = (id: string) => {
    if (!confirm("Delete this detection record from your device?")) return;
    deleteLocalDetection(id);
    setDetections(getLocalDetections());
  };

  if (loading) {
    return <p className={styles.loading}>Loading detection history...</p>;
  }

  if (detections.length === 0) {
    return (
      <p className={styles.empty}>
        No detections yet. Upload a video to analyze it locally on your device.
      </p>
    );
  }

  return (
    <div className={styles.tableWrap}>
      <p className={styles.empty} style={{ marginBottom: "12px", fontSize: "13px" }}>
        This history is stored in this browser. Your videos never leave your device.
      </p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>File</th>
            <th>Model</th>
            <th>Result</th>
            <th>Confidence</th>
            <th>Status</th>
            <th>Date</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {detections.map((d) => (
            <tr key={d.id}>
              <td className={styles.fileCell}>{d.uploadedFileName}</td>
              <td>{d.modelVersion.version}</td>
              <td>
                {d.predictionResult ? (
                  <span className={d.predictionResult === "Deepfake" ? styles.fake : styles.real}>
                    {d.predictionResult}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td>{d.confidenceScore ? `${d.confidenceScore.toFixed(1)}%` : "—"}</td>
              <td>
                <span className={`${styles.badge} ${styles[d.status]}`}>{d.status}</span>
              </td>
              <td>{new Date(d.createdAt).toLocaleDateString()}</td>
              <td className={styles.actions}>
                <Link href={`/dashboard/${d.id}`} className={styles.viewLink}>
                  View
                </Link>
                <button className={styles.deleteBtn} onClick={() => handleDelete(d.id)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
