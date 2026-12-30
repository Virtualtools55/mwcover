// src/lib/verifyStaff.js
import { cookies } from "next/headers";
import connectDB from "@/lib/db";
import AdminStaff from "@/models/AdminStaff";
import { STAFF_COOKIE, verifyToken } from "@/lib/adminAuth";

/**
 * Verifies the HttpOnly `staff_token` cookie (JWT signature + expiry)
 * and confirms `sv` matches the latest `sessionVersion` in MongoDB.
 *
 * @param {object} [options]
 * @param {string[]} [options.allowedRoles] - e.g. ["admin"] or ["admin", "delivery"]
 * @returns {Promise<{ ok: true, staff: object, payload: object } | { ok: false, status: number, error: string }>}
 */
export async function getVerifiedStaff(options = {}) {
  const { allowedRoles = [] } = options;

  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(STAFF_COOKIE)?.value;

    if (!rawToken) {
      return { ok: false, status: 401, error: "Authentication required." };
    }

    const payload = await verifyToken(rawToken);
    if (!payload?.sub || typeof payload.sv !== "number") {
      return { ok: false, status: 401, error: "Invalid or expired session." };
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(payload.role)) {
      return { ok: false, status: 403, error: "Insufficient permissions." };
    }

    await connectDB();

    const staff = await AdminStaff.findById(payload.sub)
      .select("_id name email role isVerified twoFactorEnabled sessionVersion lockUntil")
      .lean();

    if (!staff) {
      return { ok: false, status: 401, error: "Staff account not found." };
    }

    if (staff.lockUntil && new Date(staff.lockUntil) > new Date()) {
      return { ok: false, status: 423, error: "Account is temporarily locked." };
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(staff.role)) {
      return { ok: false, status: 403, error: "Insufficient permissions." };
    }

    // Revokes old 24h tokens immediately after logout or re-login
    if (staff.sessionVersion !== payload.sv) {
      return { ok: false, status: 401, error: "Session revoked. Please log in again." };
    }

    return { ok: true, staff, payload };
  } catch (err) {
    console.error("[GET_VERIFIED_STAFF ERROR]", err);
    return { ok: false, status: 500, error: "Failed to verify staff session." };
  }
}