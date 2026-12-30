// src/models/AdminStaff.js
import mongoose from "mongoose";

const AdminStaffSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, select: false },
    mobile: { type: String, default: "" },
    role: {
      type: String,
      enum: ["admin", "delivery"],
      required: true,
    },
    isActive: { type: Boolean, default: true },
    isVerified: { type: Boolean, default: false },

    // Email OTP fields
    otp: { type: String, default: null },
    otpExpires: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0 },

    // Login & 2FA lockout fields
    failedLoginAttempts: { type: Number, default: 0 },
    totpAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },

    // Google Authenticator (TOTP) fields
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, default: null }, // AES-256-GCM encrypted
    twoFactorTempSecret: { type: String, default: null }, // AES-256-GCM encrypted
    lastTotpCounter: { type: Number, default: null }, // Anti-replay counter

    // Single-device / force-logout session rotation
    sessionVersion: { type: Number, default: 1 },
    activeSessionId: { type: String, default: null, index: true },
    activeDeviceHash: { type: String, default: null },
    activeSessionAt: { type: Date, default: null },
    activeSessionIp: { type: String, default: null },
  },
  { timestamps: true }
);

export default (
  mongoose.models.AdminStaff ||
  mongoose.model("AdminStaff", AdminStaffSchema)
);