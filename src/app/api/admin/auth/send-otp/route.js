// src/app/api/admin/auth/send-otp/route.js
import crypto from "crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import connectDB from "@/lib/db";
import AdminStaff from "@/models/AdminStaff";
import {
  PENDING_COOKIE,
  cookieOptions,
  hashOtp,
  signToken,
} from "@/lib/adminAuth";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const OTP_TTL_MS = 5 * 60 * 1000;
const PENDING_TTL_SECONDS = 60 * 10;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

function clearPendingCookie(res) {
  res.cookies.set(PENDING_COOKIE, "", {
    ...cookieOptions(0),
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return res;
}

async function sendOtpEmail(to, otp) {
  const user =
    process.env.SMTP_USER ||
    process.env.EMAIL_USER ||
    process.env.GMAIL_USER;
  const pass =
    process.env.SMTP_PASS ||
    process.env.EMAIL_PASS ||
    process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error("Email credentials are missing in environment variables.");
  }

  const transporter = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user, pass },
      })
    : nodemailer.createTransport({
        service: "gmail",
        auth: { user, pass },
      });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.EMAIL_FROM || user,
    to,
    subject: "Caseo Admin Login OTP",
    text: `Your Caseo staff login OTP is ${otp}. It expires in 5 minutes.`,
  });
}

export async function POST(req) {
  try {
    await connectDB();

    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        { success: false, error: "Unsupported content type." },
        { status: 415, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Explicitly include password because AdminStaff schema sets select: false
    const staff = await AdminStaff.findOne({ email }).select("+password");
    if (!staff || !staff.password) {
      return NextResponse.json(
        { success: false, error: "Invalid credentials." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (staff.isActive === false) {
      const res = NextResponse.json(
        { success: false, error: "Staff account is disabled." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
      return clearPendingCookie(res);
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

    const passwordOk = await bcrypt.compare(password, staff.password);
    if (!passwordOk) {
      const nextAttempts = (staff.failedLoginAttempts || 0) + 1;
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        staff.failedLoginAttempts = 0;
        staff.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      } else {
        staff.failedLoginAttempts = nextAttempts;
      }
      await staff.save();

      return NextResponse.json(
        { success: false, error: "Invalid credentials." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const hashedOtp = hashOtp(otp);
    const otpExpires = new Date(Date.now() + OTP_TTL_MS);

    staff.failedLoginAttempts = 0;
    staff.lockUntil = null;
    staff.otp = hashedOtp;
    staff.otpExpires = otpExpires;
    staff.otpAttempts = 0;
    await staff.save();

    try {
      await sendOtpEmail(staff.email, otp);
    } catch (mailErr) {
      // Roll back unverified OTP if email dispatch fails
      staff.otp = null;
      staff.otpExpires = null;
      staff.otpAttempts = 0;
      await staff.save();
      throw mailErr;
    }

    const pendingToken = await signToken(
      {
        sub: String(staff._id),
        role: staff.role,
        sv: staff.sessionVersion || 1,
        step: "password_ok",
        typ: "pending_login",
      },
      "10m"
    );

    const res = NextResponse.json(
      {
        success: true,
        message: "OTP sent to registered email.",
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    res.cookies.set(PENDING_COOKIE, pendingToken, {
      ...cookieOptions(PENDING_TTL_SECONDS),
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });

    return res;
  } catch (err) {
    console.error("[SEND-OTP ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to send OTP." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}