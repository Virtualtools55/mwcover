import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import dbConnect from "@/lib/db";
import Order from "@/models/order";
import Product from "@/models/Product";
import User from "@/models/User";

const CANCEL_WINDOW_MS = 30 * 60 * 1000;
const CANCEL_POLICY_MESSAGE =
  "Orders can only be cancelled within 30 minutes of placing the order.";

const TERMINAL_STATUSES = [
  "Cancelled",
  "Delivered",
  "Refunded",
  "Refund Initiated",
  "Refund Failed",
  "Shipped",
  "Out for Delivery",
];

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

function buildOwnerFilter(user) {
  const userId = String(user._id);
  const clauses = [{ userId }, { user: user._id }];
  if (user.email) {
    clauses.push({ email: String(user.email).trim().toLowerCase() });
  }
  return { $or: clauses };
}

export async function POST(req) {
  try {
    // 1. Reject unexpected content types
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json(
        { success: false, error: "Unsupported content type." },
        { status: 415, headers: NO_STORE_HEADERS }
      );
    }

    // 2. Authenticate from HttpOnly cookie only (never trust body userId/email)
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Not authenticated." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error("[ORDER CANCEL] JWT_SECRET missing");
      return NextResponse.json(
        { success: false, error: "Server configuration error." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    let decoded;
    try {
      decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid or expired session." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const decodedUserId = String(decoded?.userId || "").trim();
    if (!mongoose.Types.ObjectId.isValid(decodedUserId)) {
      return NextResponse.json(
        { success: false, error: "Invalid session." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // 3. Validate request payload strictly (reject extra/unexpected keys if needed)
    const body = await req.json().catch(() => null);
    const orderId = String(body?.orderId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json(
        { success: false, error: "Invalid order ID." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();

    // 4. Verify customer account exists and is not disabled
    const currentUser = await User.findById(decodedUserId)
      .select("_id email isActive sessionVersion")
      .lean();

    if (!currentUser || currentUser.isActive === false) {
      return NextResponse.json(
        { success: false, error: "Account not authorized." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (
      typeof decoded?.sv === "number" &&
      typeof currentUser.sessionVersion === "number" &&
      decoded.sv !== currentUser.sessionVersion
    ) {
      return NextResponse.json(
        { success: false, error: "Session revoked. Please sign in again." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const ownerFilter = buildOwnerFilter(currentUser);

    // 5. Fetch order scoped to the authenticated customer
    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(orderId),
      ...ownerFilter,
    }).lean();

    if (!order) {
      // 404 prevents leaking whether an order ID belongs to another customer
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (TERMINAL_STATUSES.includes(order.status)) {
      return NextResponse.json(
        {
          success: false,
          error: `Order cannot be cancelled in "${order.status}" status.`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const createdMs = new Date(order.createdAt).getTime();
    if (!Number.isFinite(createdMs) || Date.now() - createdMs > CANCEL_WINDOW_MS) {
      return NextResponse.json(
        { success: false, error: CANCEL_POLICY_MESSAGE },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const cutoffDate = new Date(Date.now() - CANCEL_WINDOW_MS);

    // 6. Atomic state transition + idempotent stock-restoration claim
    const cancelledOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        ...ownerFilter,
        status: { $nin: TERMINAL_STATUSES },
        createdAt: { $gte: cutoffDate },
      },
      {
        $set: {
          status: "Cancelled",
          cancelledAt: new Date(),
          cancelledBy: currentUser._id,
        },
      },
      { new: true }
    );

    if (!cancelledOrder) {
      return NextResponse.json(
        { success: false, error: CANCEL_POLICY_MESSAGE },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    // 7. Restore stock once using an atomic claim flag so retries never double-restock
    const claimStockRestore = await Order.findOneAndUpdate(
      {
        _id: cancelledOrder._id,
        stockRestored: { $ne: true },
      },
      {
        $set: { stockRestored: true },
      },
      { new: true }
    );

    if (claimStockRestore) {
      const products = Array.isArray(cancelledOrder.products)
        ? cancelledOrder.products
        : [];

      const bulkOps = [];
      for (const item of products) {
        const rawId = item?.productId || item?._id;
        const qty = Math.floor(Number(item?.quantity) || 0);
        if (rawId && mongoose.Types.ObjectId.isValid(String(rawId)) && qty > 0) {
          bulkOps.push({
            updateOne: {
              filter: { _id: new mongoose.Types.ObjectId(String(rawId)) },
              update: { $inc: { quantity: qty } },
            },
          });
        }
      }

      if (bulkOps.length > 0) {
        await Product.bulkWrite(bulkOps, { ordered: false });
      }
    }

    return NextResponse.json(
      {
        success: true,
        status: cancelledOrder.status,
        message: "Order cancelled and stock restored.",
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[ORDER CANCEL ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to cancel order." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}