// src/app/api/admin/auth/verify-otp/route.js
import { NextResponse } from "next/server";
import speakeasy from "speakeasy";
import connectDB from "@/lib/db";
import AdminStaff from "@/models/AdminStaff";
import {
  PENDING_COOKIE,
  cookieOptions,
  decryptSecret,
  encryptSecret,
  hashOtp,
  safeEqualHex,
  signToken,
  verifyToken,
} from "@/lib/adminAuth";

const MAX_OTP_ATTEMPTS = 5;
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(req) {
  try {
    await connectDB();

    const pendingRaw = req.cookies.get(PENDING_COOKIE)?.value;
    const pending = await verifyToken(pendingRaw);

    if (!pending?.sub || pending.step !== "password_ok") {
      return NextResponse.json(
        {
          success: false,
          error: "Login session expired or invalid. Please sign in again.",
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const otp = String(body?.otp || "").trim();

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { success: false, error: "Enter a valid 6-digit OTP." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const staff = await AdminStaff.findById(pending.sub);
    if (!staff) {
      const res = NextResponse.json(
        { success: false, error: "Staff account not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
      res.cookies.set(PENDING_COOKIE, "", cookieOptions(0));
      return res;
    }

    if (staff.lockUntil && new Date(staff.lockUntil) > new Date()) {
      return NextResponse.json(
        {
          success: false,
          error: "Account temporarily locked. Try again later.",
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    if (!staff.otp || !staff.otpExpires) {
      return NextResponse.json(
        { success: false, error: "No active OTP found. Request a new OTP." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (new Date(staff.otpExpires) <= new Date()) {
      staff.otp = null;
      staff.otpExpires = null;
      staff.otpAttempts = 0;
      await staff.save();

      return NextResponse.json(
        { success: false, error: "OTP has expired. Request a new OTP." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const currentAttempts = staff.otpAttempts || 0;
    if (currentAttempts >= MAX_OTP_ATTEMPTS) {
      staff.otp = null;
      staff.otpExpires = null;
      staff.otpAttempts = 0;
      staff.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      await staff.save();

      const res = NextResponse.json(
        {
          success: false,
          error: "Too many invalid OTP attempts. Account locked for 15 minutes.",
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
      res.cookies.set(PENDING_COOKIE, "", cookieOptions(0));
      return res;
    }

    const submittedHash = hashOtp(otp);
    const isOtpValid = safeEqualHex(submittedHash, staff.otp);

    if (!isOtpValid) {
      const nextAttempts = currentAttempts + 1;
      staff.otpAttempts = nextAttempts;

      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        staff.otp = null;
        staff.otpExpires = null;
        staff.otpAttempts = 0;
        staff.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        await staff.save();

        const res = NextResponse.json(
          {
            success: false,
            error: "Too many invalid OTP attempts. Account locked for 15 minutes.",
          },
          { status: 429, headers: NO_STORE_HEADERS }
        );
        res.cookies.set(PENDING_COOKIE, "", cookieOptions(0));
        return res;
      }

      await staff.save();
      return NextResponse.json(
        {
          success: false,
          error: `Invalid OTP. ${MAX_OTP_ATTEMPTS - nextAttempts} attempts remaining.`,
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Consume OTP immediately so it cannot be replayed
    staff.otp = null;
    staff.otpExpires = null;
    staff.otpAttempts = 0;

    const needsTotpSetup = !staff.twoFactorEnabled || !staff.twoFactorSecret;
    let qrPayload = null;

    if (needsTotpSetup) {
      let base32Secret = null;
      if (staff.twoFactorTempSecret) {
        try {
          base32Secret = decryptSecret(staff.twoFactorTempSecret);
        } catch {
          base32Secret = null;
        }
      }

      if (!base32Secret) {
        const generated = speakeasy.generateSecret({
          name: `Caseo Admin (${staff.email})`,
          issuer: "Caseo",
          length: 20,
        });
        base32Secret = generated.base32;
        staff.twoFactorTempSecret = encryptSecret(base32Secret);
      }

      qrPayload = {
        otpauthUrl: speakeasy.otpauthURL({
          secret: base32Secret,
          label: `Caseo Admin (${staff.email})`,
          issuer: "Caseo",
          encoding: "base32",
        }),
        manualKey: base32Secret,
      };
    }

    await staff.save();

    const nextPendingToken = await signToken(
      {
        sub: String(staff._id),
        role: staff.role,
        step: "email_otp_ok",
      },
      "10m"
    );

    const res = NextResponse.json(
      {
        success: true,
        nextStep: "totp",
        requiresTotpSetup: needsTotpSetup,
        ...(qrPayload ? { totpSetup: qrPayload } : {}),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    res.cookies.set(PENDING_COOKIE, nextPendingToken, cookieOptions(60 * 10));
    return res;
  } catch (err) {
    console.error("[VERIFY-OTP ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to verify OTP." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}