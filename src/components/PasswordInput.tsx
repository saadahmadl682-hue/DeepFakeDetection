"use client";

import { useState } from "react";
import styles from "@/styles/auth.module.css";

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

/** Password box with a Show / Hide button. */
export default function PasswordInput({ id, value, onChange }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.passwordWrap}>
      <input
        id={id}
        type={visible ? "text" : "password"}
        className={`${styles.input} ${styles.passwordInput}`}
        placeholder="••••••••"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        minLength={6}
      />
      <button
        type="button"
        className={styles.passwordToggle}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={id}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}
