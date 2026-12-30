import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import dbConnect from "@/lib/db";
import User from "@/models/User";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(req) {
  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error("[AUTH ME] JWT_SECRET missing");
      return NextResponse.json(
        { success: false, error: "Server configuration error" },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const decoded = jwt.verify(token, secret);
    if (!decoded?.userId) {
      return NextResponse.json(
        { success: false, error: "Invalid session" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();
    const user = await User.findById(decoded.userId)
      .select("-password -__v")
      .lean();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "User not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, user },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error?.name === "TokenExpiredError" || error?.name === "JsonWebTokenError") {
      return NextResponse.json(
        { success: false, error: "Invalid session" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    console.error("[AUTH ME ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Unable to verify session" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}