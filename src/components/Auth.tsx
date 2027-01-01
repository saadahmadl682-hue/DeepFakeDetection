/* ============================================================
   components/Auth.tsx
   ============================================================ */
"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { safeJson } from "@/lib/safeJson";
import styles from "@/styles/auth.module.css";

type Mode = "login" | "signup";

export default function Auth() {
  return (
    <Suspense fallback={<main className={styles.wrapper}><p>Loading...</p></main>}>
      <AuthForm />
    </Suspense>
  );
}

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const isSignup = mode === "signup";

  useEffect(() => {
    const googleError = searchParams.get("error");
    if (googleError === "google_auth_cancelled") {
      setError("Google sign-in was cancelled.");
    } else if (googleError === "google_auth_failed") {
      setError("Google sign-in failed. Please try again.");
    }
  }, [searchParams]);

  const handleGoogleLogin = () => {
    window.location.href = "/api/auth/google";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (isSignup && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/login";
      const body = isSignup
        ? { name, email, password }
        : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await safeJson(res);

      if (!res.ok) {
        if (data?.requiresVerification && !isSignup) {
          setError(data.message);
        } else {
          throw new Error(data?.message || "Something went wrong.");
        }
        return;
      }

      if (isSignup && data.requiresVerification) {
        setSuccess(data.message);
        setMode("login");
        return;
      }

      router.push("/home");
    } catch (err: any) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await safeJson(res);
      setSuccess(data.message);
    } catch {
      setError("Could not resend verification email.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.wrapper}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <Link href="/" className={styles.brandLink}>
            DeepFake Face <span className={styles.brandAccent}>Detection</span>
          </Link>
        </div>

        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tab} ${mode === "login" ? styles.tabActive : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Log In
          </button>
          <button
            type="button"
            className={`${styles.tab} ${mode === "signup" ? styles.tabActive : ""}`}
            onClick={() => {
              setMode("signup");
              setError("");
            }}
          >
            Sign Up
          </button>
        </div>

        <h1 className={styles.title}>
          {isSignup ? "Create your account" : "Welcome back"}
        </h1>
        <p className={styles.subtitle}>
          {isSignup
            ? "Sign up to start verifying media with AI."
            : "Log in to continue to DeepFake Face Detection."}
        </p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {isSignup && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="name">
                Full Name
              </label>
              <input
                id="name"
                type="text"
                className={styles.input}
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label} htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              className={styles.input}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="password">
              Password
            </label>
            <PasswordInput id="password" value={password} onChange={setPassword} />
          </div>

          {isSignup && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="confirmPassword">
                Confirm Password
              </label>
              <PasswordInput id="confirmPassword" value={confirmPassword} onChange={setConfirmPassword} />
            </div>
          )}

          {!isSignup && (
            <div className={styles.rowBetween}>
              <label className={styles.checkboxLabel}>
                <input type="checkbox" className={styles.checkbox} />
                Remember me
              </label>
              <Link href="/forgot-password" className={styles.linkSmall}>
                Forgot password?
              </Link>
            </div>
          )}

          {error && <p className={styles.error}>{error}</p>}
          {success && <p className={styles.subtitle} style={{ color: "#16a34a" }}>{success}</p>}
          {error.includes("verify your email") && (
            <button type="button" className={styles.linkSmall} onClick={handleResend} disabled={loading}>
              Resend verification email
            </button>
          )}

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading
              ? "Please wait..."
              : isSignup
              ? "Create Account"
              : "Log In"}
            <span className={styles.arrow}>→</span>
          </button>
        </form>

        <div className={styles.divider}>
          <span className={styles.dividerLine} />
          <span className={styles.dividerText}>or</span>
          <span className={styles.dividerLine} />
        </div>

        <button type="button" className={styles.googleBtn} onClick={handleGoogleLogin} disabled={loading}>
          <GoogleIcon />
          Continue with Google
        </button>

        <p className={styles.switchText}>
          {isSignup ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            type="button"
            className={styles.switchLink}
            onClick={() => {
              setMode(isSignup ? "login" : "signup");
              setError("");
            }}
          >
            {isSignup ? "Log In" : "Sign Up"}
          </button>
        </p>
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg className="googleIcon" width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#EA4335"
        d="M12 10.8v3.6h5.1c-.2 1.3-1.6 3.9-5.1 3.9-3.1 0-5.6-2.5-5.6-5.6s2.5-5.6 5.6-5.6c1.8 0 3 .8 3.6 1.5l2.5-2.4C16.6 4.7 14.5 3.7 12 3.7 7.4 3.7 3.6 7.4 3.6 12s3.8 8.3 8.4 8.3c4.8 0 8-3.4 8-8.2 0-.6-.1-1-.1-1.3H12z"
      />
    </svg>
  );
}
