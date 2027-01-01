"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { safeJson } from "@/lib/safeJson";
import styles from "@/styles/auth.module.css";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!token) {
      setError("Invalid reset link. Please request a new one.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Reset failed");
      setSuccess(data.message);
      setTimeout(() => router.push("/"), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <main className={styles.wrapper}>
        <div className={styles.card}>
          <h1 className={styles.title}>Reset Password</h1>
          <p className={styles.error}>Invalid or missing reset token.</p>
          <Link href="/forgot-password" className={styles.linkSmall}>
            Request a new reset link
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.wrapper}>
      <div className={styles.card}>
        <h1 className={styles.title}>Reset Password</h1>
        <p className={styles.subtitle}>Enter your new password below.</p>

        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="password">
              New Password
            </label>
            <PasswordInput id="password" value={password} onChange={setPassword} />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="confirmPassword">
              Confirm Password
            </label>
            <PasswordInput id="confirmPassword" value={confirmPassword} onChange={setConfirmPassword} />
          </div>

          {error && <p className={styles.error}>{error}</p>}
          {success && (
            <p className={styles.subtitle} style={{ color: "#16a34a" }}>
              {success} Redirecting to login...
            </p>
          )}

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading ? "Saving..." : "Reset Password"}
            <span className={styles.arrow}>→</span>
          </button>
        </form>

        <p className={styles.switchText}>
          <Link href="/" className={styles.switchLink}>
            Back to login
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className={styles.wrapper}><p>Loading...</p></main>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
