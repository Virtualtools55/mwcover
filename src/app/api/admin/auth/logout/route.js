// src/app/api/admin/auth/logout/route.js
import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import AdminStaff from "@/models/AdminStaff";
import {
  PENDING_COOKIE,
  STAFF_COOKIE,
  cookieOptions,
  verifyToken,
} from "@/lib/adminAuth";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

function clearAuthCookies(res) {
  const expiredOpts = {
    ...cookieOptions(0),
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  };

  res.cookies.set(STAFF_COOKIE, "", expiredOpts);
  res.cookies.set(PENDING_COOKIE, "", expiredOpts);
  return res;
}

export async function POST(req) {
  try {
    const tokenRaw = req.cookies.get(STAFF_COOKIE)?.value;
    const payload = tokenRaw ? await verifyToken(tokenRaw) : null;

    if (payload?.sub && payload.typ === "staff_session") {
      await connectDB();

      const filter = { _id: payload.sub };
      if (typeof payload.sv === "number") {
        filter.sessionVersion = payload.sv;
      }
      if (payload.sid) {
        filter.activeSessionId = payload.sid;
      }

      // Only revoke if this token matches the active session (prevents stale/forged replay)
      await AdminStaff.updateOne(filter, {
        $inc: { sessionVersion: 1 },
        $set: {
          activeSessionId: null,
          activeDeviceHash: null,
          activeSessionIp: null,
        },
      });
    }

    const res = NextResponse.json(
      { success: true, message: "Logged out and session revoked." },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    return clearAuthCookies(res);
  } catch (err) {
    console.error("[ADMIN LOGOUT ERROR]", err);
    const res = NextResponse.json(
      { success: true, message: "Logged out." },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    return clearAuthCookies(res);
  }
}