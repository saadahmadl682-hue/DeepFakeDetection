/* ============================================================
   components/PrivacyPolicy.tsx
   ============================================================ */
"use client";

import styles from "@/styles/privacyPolicy.module.css";

export default function PrivacyPolicy() {
  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <h1 className={styles.heading}>Privacy Policy</h1>
        <p className={styles.lead}>
          Your privacy is our priority. DeepFakeDetection is built so your videos
          stay on your device — not on our servers.
        </p>

        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>What We Do Not Collect</h2>
          <p className={styles.para}>
            We do not collect, upload, or store your videos on our servers. When
            you run a detection, your file is processed inside your browser. We
            save only the result and file details: file name, size, format, FPS,
            frame counts, prediction, confidence and processing time.
          </p>
          <ul className={styles.list}>
            <li>Videos are never uploaded to our servers</li>
            <li>Video frames and previews stay in your browser only</li>
            <li>We do not sell or share your media or detection data</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>How Detection Works</h2>
          <p className={styles.para}>
            The detection model is downloaded to your browser and runs there.
            Your video never leaves your device for processing. When it is done,
            the result and file details listed above are saved to your account.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>Account Information</h2>
          <p className={styles.para}>
            If you create an account, we only store basic login details (such as
            your email and name) so you can sign in. This information is separate
            from video detection and is not used to process or store your uploads.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>Your Rights</h2>
          <p className={styles.para}>
            You can clear your local detection history at any time by removing
            data from your browser. For account-related requests, contact us at
            the email below.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>Contact Us</h2>
          <p className={styles.para}>
            For questions regarding this Privacy Policy, please reach out at:{" "}
            <a className={styles.link} href="mailto:imahnoor32@gmail.com">
              imahnoor32@gmail.com
            </a>
          </p>
        </section>

        <p className={styles.finalText}>
          ©2025 DeepFakeDetection. All rights reserved.
        </p>
      </div>
    </div>
  );
}
