"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Loader2,
  ShieldCheck,
  Mail,
  Lock,
  KeyRound,
  ArrowRight,
  RefreshCw,
  QrCode,
  Copy,
  Check,
} from "lucide-react";

export default function AdminLoginPage() {
  // 1: Credentials, 2: Email OTP, 3: Google Authenticator (Setup QR or Verify)
  const [step, setStep] = useState(1);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");

  // 2FA state
  const [needs2FASetup, setNeeds2FASetup] = useState(false);
  const [qrCode, setQrCode] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [copiedKey, setCopiedKey] = useState(false);
  const [role, setRole] = useState("");

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const isCredentialsValid = email.trim() !== "" && password.trim() !== "";

  const redirectByRole = (userRole) => {
    const cleanRole = String(userRole || "")
      .toLowerCase()
      .trim();
    if (cleanRole === "admin") {
      window.location.href = "/admin/dashboard";
    } else if (cleanRole === "delivery") {
      window.location.href = "/delivery";
    } else {
      window.location.href = "/";
    }
  };

  // Step 1: Verify Credentials & Send Email OTP
  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    if (!isCredentialsValid || loading) return;

    setLoading(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/admin/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        setOtp("");
        setStep(2);
        setSuccessMsg("Credentials verified. OTP sent to your email.");
      } else {
        setError(data?.error || "Invalid credentials.");
      }
    } catch (err) {
      console.error("Credentials submit error:", err);
      setError("Network error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify Email OTP -> Move to Step 3 (QR Setup or TOTP Verify)
  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/admin/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        setError(data?.error || "Invalid or expired OTP.");
        return;
      }

      const needsSetup = Boolean(data.requiresTotpSetup ?? data.needs2FASetup);
      const setupPayload = data.totpSetup || {};
      const otpauthUrl = setupPayload.otpauthUrl || data.qrCode || "";
      const manualKeyVal = setupPayload.manualKey || data.manualKey || "";

      setRole(data.role || "");
      setTotpCode("");

      if (needsSetup) {
        setNeeds2FASetup(true);
        setQrCode(otpauthUrl);
        setManualKey(manualKeyVal);
        setSuccessMsg(
          "Scan the QR code in Google Authenticator, then enter the 6-digit code."
        );
      } else {
        setNeeds2FASetup(false);
        setQrCode("");
        setManualKey("");
        setSuccessMsg(
          "Email OTP verified. Enter your 6-digit Google Authenticator code."
        );
      }

      setStep(3);
    } catch (err) {
      console.error("OTP verification error:", err);
      setError("Network error during OTP verification.");
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Verify Google Authenticator TOTP -> Issue 24h staff_token cookie
  const handleTotpSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/admin/auth/verify-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          token: totpCode.trim(),
          isSetup: needs2FASetup,
        }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        redirectByRole(data.role || role);
      } else {
        setError(data?.error || "Invalid 6-digit authenticator code.");
        setLoading(false);
      }
    } catch (err) {
      console.error("TOTP verification error:", err);
      setError("Network error during 2FA verification.");
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resending) return;
    setResending(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/admin/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setSuccessMsg("A new OTP has been sent.");
      } else {
        setError(data?.error || "Failed to resend OTP.");
      }
    } catch {
      setError("Failed to resend OTP.");
    } finally {
      setResending(false);
    }
  };

  const handleCopyKey = async () => {
    if (!manualKey) return;
    try {
      await navigator.clipboard.writeText(manualKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const isDataUrlQr =
    typeof qrCode === "string" && qrCode.startsWith("data:image/");

  return (
    <div className="min-h-screen bg-[#0B0B0B] text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-[#121212] rounded-3xl border border-neutral-800 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-[10px] font-bold uppercase tracking-wider text-amber-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Step {step} of 3 • Restricted Staff Portal</span>
          </div>

          <h1 className="text-2xl font-black tracking-tight text-white">
            {step === 1
              ? "Admin & Staff Login"
              : step === 2
              ? "Enter Email OTP"
              : needs2FASetup
              ? "Setup Google Authenticator"
              : "2FA Authenticator Code"}
          </h1>

          <p className="text-xs text-neutral-400">
            {step === 1
              ? "Provide your database staff credentials"
              : step === 2
              ? `OTP sent to ${email}`
              : "Session expires automatically after 24 hours"}
          </p>
        </div>

        {error && (
          <div className="p-3.5 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-2xl text-xs font-semibold text-center leading-relaxed">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-emerald-950/60 border border-emerald-800 text-emerald-300 rounded-2xl text-xs font-semibold text-center">
            {successMsg}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-amber-400" />
                <span>Staff Email</span>
              </label>
              <input
                type="email"
                placeholder="admin@caseo.in"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                required
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>Password</span>
              </label>
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                required
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !isCredentialsValid}
              className="w-full flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-500 text-neutral-950 font-bold py-3.5 rounded-xl text-xs transition-all shadow-lg cursor-pointer mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-neutral-950" />
              ) : (
                <>
                  <span>Verify Credentials & Send OTP</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleOtpSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300 flex items-center justify-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Enter 6-Digit Email OTP</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ""));
                  setError("");
                }}
                required
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 text-lg font-bold font-mono text-white tracking-[0.5em] text-center focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="w-full flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-500 text-neutral-950 font-bold py-3.5 rounded-xl text-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-neutral-950" />
              ) : (
                <span>Verify OTP & Continue</span>
              )}
            </button>

            <div className="flex items-center justify-between text-[11px] text-neutral-400 pt-2 border-t border-neutral-800/80">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setOtp("");
                  setError("");
                }}
                className="hover:text-amber-400 cursor-pointer"
              >
                ← Back to Credentials
              </button>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resending}
                className="flex items-center gap-1 hover:text-amber-400 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${resending ? "animate-spin" : ""}`}
                />
                <span>{resending ? "Sending..." : "Resend OTP"}</span>
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleTotpSubmit} className="space-y-5">
            {needs2FASetup && (qrCode || manualKey) && (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-center">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scan Once With Google Authenticator</span>
                </div>

                {qrCode && (
                  <div className="w-44 h-44 mx-auto rounded-xl bg-white p-2 flex items-center justify-center">
                    {isDataUrlQr ? (
                      <img
                        src={qrCode}
                        alt="Google Authenticator QR Code"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <QRCodeSVG value={qrCode} size={160} level="M" />
                    )}
                  </div>
                )}

                {manualKey && (
                  <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-neutral-300">
                    <span className="truncate max-w-[220px]">{manualKey}</span>
                    <button
                      type="button"
                      onClick={handleCopyKey}
                      className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
                      aria-label="Copy setup key"
                    >
                      {copiedKey ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300 flex items-center justify-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Enter 6-Digit Authenticator Code</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={totpCode}
                onChange={(e) => {
                  setTotpCode(e.target.value.replace(/\D/g, ""));
                  setError("");
                }}
                required
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 text-lg font-bold font-mono text-white tracking-[0.5em] text-center focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading || totpCode.length < 6}
              className="w-full flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-500 text-neutral-950 font-bold py-3.5 rounded-xl text-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-neutral-950" />
              ) : (
                <span>
                  {needs2FASetup
                    ? "Enable 2FA & Login (24h)"
                    : "Verify & Access Dashboard (24h)"}
                </span>
              )}
            </button>

            <div className="flex items-center justify-between text-[11px] text-neutral-400 pt-2 border-t border-neutral-800/80">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setOtp("");
                  setTotpCode("");
                  setError("");
                }}
                className="hover:text-amber-400 cursor-pointer"
              >
                ← Start Over
              </button>
              <span className="text-neutral-500">Strict 24h session</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}