// src/app/api/admin/auth/verify-totp/route.js
import crypto from "crypto";
import { NextResponse } from "next/server";
import speakeasy from "speakeasy";
import connectDB from "@/lib/db";
import AdminStaff from "@/models/AdminStaff";
import {
  ONE_DAY_SECONDS,
  PENDING_COOKIE,
  STAFF_COOKIE,
  cookieOptions,
  decryptSecret,
  signToken,
  verifyToken,
} from "@/lib/adminAuth";

const MAX_TOTP_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const TOTP_STEP_SECONDS = 30;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

function clearPendingResponse(payload, status) {
  const res = NextResponse.json(payload, { status, headers: NO_STORE_HEADERS });
  res.cookies.set(PENDING_COOKIE, "", {
    ...cookieOptions(0),
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return res;
}

function getClientIp(req) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req) {
  try {
    await connectDB();

    const pendingRaw = req.cookies.get(PENDING_COOKIE)?.value;
    const pending = await verifyToken(pendingRaw);

    if (!pending?.sub || pending.step !== "email_otp_ok") {
      return clearPendingResponse(
        {
          success: false,
          error: "Email OTP step not completed. Please sign in again.",
        },
        401
      );
    }

    if (pending.typ && pending.typ !== "pending_login") {
      return clearPendingResponse(
        {
          success: false,
          error: "Invalid login token type. Please sign in again.",
        },
        401
      );
    }

    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        { success: false, error: "Unsupported content type." },
        { status: 415, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const token = String(body?.token || "").trim();

    if (!/^\d{6}$/.test(token)) {
      return NextResponse.json(
        { success: false, error: "Enter a valid 6-digit authenticator code." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const staff = await AdminStaff.findById(pending.sub);
    if (!staff) {
      return clearPendingResponse(
        { success: false, error: "Staff account not found." },
        404
      );
    }

    if (staff.isActive === false) {
      return clearPendingResponse(
        { success: false, error: "Staff account is disabled." },
        403
      );
    }

    if (
      typeof pending.sv === "number" &&
      pending.sv !== (staff.sessionVersion || 1)
    ) {
      return clearPendingResponse(
        { success: false, error: "Session invalidated. Please sign in again." },
        401
      );
    }

    const now = new Date();
    if (staff.lockUntil && new Date(staff.lockUntil) > now) {
      return NextResponse.json(
        {
          success: false,
          error: "Account temporarily locked. Try again later.",
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    // Database is the sole source of truth for setup vs enrolled TOTP
    const isSetup = !staff.twoFactorEnabled || !staff.twoFactorSecret;
    const encryptedSecret = isSetup
      ? staff.twoFactorTempSecret
      : staff.twoFactorSecret;

    let base32Secret = null;
    try {
      base32Secret = decryptSecret(encryptedSecret);
    } catch {
      base32Secret = null;
    }

    if (!base32Secret) {
      return clearPendingResponse(
        { success: false, error: "2FA configuration missing. Restart login." },
        400
      );
    }

    const verified = speakeasy.totp.verifyDelta({
      secret: base32Secret,
      encoding: "base32",
      token,
      step: TOTP_STEP_SECONDS,
      window: 1,
    });

    if (!verified) {
      const nextAttempts = (staff.totpAttempts || 0) + 1;

      if (nextAttempts >= MAX_TOTP_ATTEMPTS) {
        staff.totpAttempts = 0;
        staff.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        await staff.save();

        return clearPendingResponse(
          {
            success: false,
            error: "Too many invalid 2FA codes. Account locked for 15 minutes.",
          },
          429
        );
      }

      staff.totpAttempts = nextAttempts;
      await staff.save();

      return NextResponse.json(
        {
          success: false,
          error: `Invalid Google Authenticator code. ${MAX_TOTP_ATTEMPTS - nextAttempts} attempts left.`,
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Prevent reusing the same TOTP time-step counter
    const currentCounter =
      Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS) + verified.delta;

    if (
      typeof staff.lastTotpCounter === "number" &&
      currentCounter <= staff.lastTotpCounter
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Authenticator code already used. Wait for the next code.",
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (isSetup) {
      staff.twoFactorSecret = staff.twoFactorTempSecret;
      staff.twoFactorTempSecret = null;
      staff.twoFactorEnabled = true;
    }

    // Single-device session rotation: invalidates any prior device token
    const sessionId = crypto.randomUUID();
    const userAgent = req.headers.get("user-agent") || "unknown";
    const deviceHash = crypto
      .createHash("sha256")
      .update(userAgent)
      .digest("hex");
    const clientIp = getClientIp(req);

    staff.lastTotpCounter = currentCounter;
    staff.totpAttempts = 0;
    staff.failedLoginAttempts = 0;
    staff.lockUntil = null;
    staff.lastLoginAt = now;
    staff.sessionVersion = (staff.sessionVersion || 1) + 1;
    staff.activeSessionId = sessionId;
    staff.activeDeviceHash = deviceHash;
    staff.activeSessionAt = now;
    staff.activeSessionIp = clientIp;
    await staff.save();

    const staffToken = await signToken(
      {
        sub: String(staff._id),
        role: staff.role,
        sv: staff.sessionVersion,
        sid: sessionId,
        typ: "staff_session",
      },
      "24h"
    );

    const res = NextResponse.json(
      {
        success: true,
        role: staff.role,
        expiresInSeconds: ONE_DAY_SECONDS,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    const secureCookieOpts = {
      ...cookieOptions(ONE_DAY_SECONDS),
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    };

    res.cookies.set(STAFF_COOKIE, staffToken, secureCookieOpts);
    res.cookies.set(PENDING_COOKIE, "", {
      ...cookieOptions(0),
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });

    return res;
  } catch (err) {
    console.error("[VERIFY-TOTP ERROR]", err);
    return NextResponse.json(
      { success: false, error: "2FA verification failed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}