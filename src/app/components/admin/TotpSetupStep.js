// src/components/admin/TotpSetupStep.js
"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function TotpSetupStep({ totpSetup, onVerified }) {
  const [qrSrc, setQrSrc] = useState("");
  const [token, setToken] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const otpauthUrl = totpSetup?.otpauthUrl || "";
  const manualKey = totpSetup?.manualKey || "";

  useEffect(() => {
    let active = true;
    if (!otpauthUrl) {
      setQrSrc("");
      return;
    }

    QRCode.toDataURL(otpauthUrl, { width: 184, margin: 1 })
      .then((url) => {
        if (active) setQrSrc(url);
      })
      .catch(() => {
        if (active) setError("QR code generate nahi ho paya; manual key use karo.");
      });

    return () => {
      active = false;
    };
  }, [otpauthUrl]);

  async function handleCopyKey() {
    if (!manualKey) return;
    try {
      await navigator.clipboard.writeText(manualKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard access fail hua; key manually copy karo.");
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/admin/auth/verify-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: token.trim() }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || "Invalid authenticator code.");
        return;
      }

      onVerified?.(data);
    } catch {
      setError("Network error while verifying 2FA code.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-950 p-5 text-white">
      <div>
        <h2 className="text-lg font-semibold">Set up Google Authenticator</h2>
        <p className="text-sm text-neutral-400">
          QR scan karo ya manual key daalo, phir 6-digit code enter karo.
        </p>
      </div>

      {qrSrc && (
        <div className="flex justify-center rounded-lg bg-white p-4">
          <img
            src={qrSrc}
            alt="Google Authenticator QR code"
            width={184}
            height={184}
          />
        </div>
      )}

      {manualKey && (
        <div className="space-y-1.5">
          <span className="text-xs uppercase tracking-wider text-neutral-400">
            Manual Setup Key
          </span>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 font-mono text-xs text-amber-300">
            <span className="break-all select-all">{manualKey}</span>
            <button
              type="button"
              onClick={handleCopyKey}
              className="shrink-0 rounded-md bg-amber-400 px-2.5 py-1 font-sans text-xs font-medium text-black hover:bg-amber-300"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-3">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={token}
          onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
          placeholder="Enter 6-digit code"
          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-center font-mono text-lg tracking-widest text-white"
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={loading || token.length !== 6}
          className="w-full rounded-lg bg-amber-400 py-2 font-medium text-black disabled:opacity-50"
        >
          {loading ? "Verifying..." : "Verify & Continue"}
        </button>
      </form>
    </div>
  );
}