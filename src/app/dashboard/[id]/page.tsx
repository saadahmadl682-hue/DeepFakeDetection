"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getLocalDetection } from "@/lib/localDetection";
import ResultsCard from "@/components/ResultsCard";
import FrameAnalysisPanel from "@/components/FrameAnalysisPanel";
import styles from "@/styles/dashboard.module.css";

export default function DetectionDetailPage() {
const params = useParams();
const router = useRouter();
const id = params.id as string;

const [isCheckingAuth, setIsCheckingAuth] = useState(true);
const [detection, setDetection] = useState(() => getLocalDetection(id));

useEffect(() => {
let cancelled = false;

async function checkAuth() {
  try {
    const response = await fetch("/api/auth/me", {
      cache: "no-store",
    });

    if (!response.ok) {
      router.replace("/");
      return;
    }

    if (cancelled) return;

    const result = getLocalDetection(id);

    if (!result) {
      router.replace("/dashboard");
      return;
    }

    setDetection(result);
    setIsCheckingAuth(false);
  } catch {
    router.replace("/");
  }
}

checkAuth();

return () => {
  cancelled = true;
};

}, [id, router]);

if (isCheckingAuth || !detection) {
return ( <main className={styles.wrapper}> <p>Loading...</p> </main>
);
}

return ( <main className={styles.wrapper}> <h1 className={styles.title}>Detection Result</h1>

  <p
    className={styles.sectionTitle}
    style={{ fontSize: "14px", marginBottom: "16px" }}
  >
    Your video was not uploaded. Only the result and file details are reported to the server for
    admin analytics.
  </p>

  <ResultsCard detection={detection} />

  {detection.frameResults && detection.frameResults.length > 0 && (
    <FrameAnalysisPanel detectionId={detection.id} frameResults={detection.frameResults} />
  )}
</main>

);
}
