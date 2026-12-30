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
    const body = await req.json().catch(() => null);
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required." },
        { status: 400 }
      );
    }

    const staff = await AdminStaff.findOne({ email });
    if (!staff) {
      return NextResponse.json(
        { success: false, error: "Invalid credentials." },
        { status: 401 }
      );
    }

    if (staff.lockUntil && new Date(staff.lockUntil) > new Date()) {
      return NextResponse.json(
        { success: false, error: "Account temporarily locked. Try again later." },
        { status: 429 }
      );
    }

    const passwordOk = await bcrypt.compare(password, staff.password);
    if (!passwordOk) {
      const nextAttempts = (staff.failedLoginAttempts || 0) + 1;
      staff.failedLoginAttempts = nextAttempts;
      if (nextAttempts >= 5) {
        staff.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        staff.failedLoginAttempts = 0;
      }
      await staff.save();
      return NextResponse.json(
        { success: false, error: "Invalid credentials." },
        { status: 401 }
      );
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const hashedOtp = hashOtp(otp);
    const otpExpires = new Date(Date.now() + 5 * 60 * 1000);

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
        step: "password_ok",
      },
      "10m"
    );

    const res = NextResponse.json({
      success: true,
      message: "OTP sent to registered email.",
    });
    res.cookies.set(PENDING_COOKIE, pendingToken, cookieOptions(60 * 10));
    return res;
  } catch (err) {
    console.error("[SEND-OTP ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to send OTP." },
      { status: 500 }
    );
  }
}