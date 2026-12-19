import { NextResponse } from "next/server";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import connectDB from "@/lib/db";
import Order from "@/models/order";
import Cart from "@/models/Cart";
import Product from "@/models/Product";

function verifySignatureTimingSafe(expectedHex, actualHex) {
  if (typeof expectedHex !== "string" || typeof actualHex !== "string") return false;
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(actualHex, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function POST(req) {
  try {
    await connectDB();
    const body = await req.json();

    const {
      razorpayPaymentId,
      razorpayOrderId,
      razorpaySignature,
      dbOrderId,
      status,
    } = body || {};

    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;
    let authUserId = null;

    if (token && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        authUserId = decoded.userId || decoded.id || decoded._id || null;
      } catch {
        return NextResponse.json(
          { success: false, error: "Invalid session token." },
          { status: 401 }
        );
      }
    }

    if (status === "Failed") {
      const filter = dbOrderId ? { _id: dbOrderId } : { razorpayOrderId };
      if (dbOrderId || razorpayOrderId) {
        const existing = await Order.findOne(filter);
        if (existing && existing.status !== "Paid") {
          if (authUserId && existing.userId && existing.userId !== String(authUserId)) {
            return NextResponse.json({ success: false, error: "Forbidden." }, { status: 403 });
          }
          await Order.updateOne({ _id: existing._id }, { $set: { status: "Failed" } });
        }
      }
      return NextResponse.json({ success: true, message: "Order marked as failed" });
    }

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { success: false, error: "Missing payment verification parameters" },
        { status: 400 }
      );
    }

    if (!process.env.RAZORPAY_KEY_SECRET) {
      return NextResponse.json(
        { success: false, error: "Payment gateway secret not configured." },
        { status: 500 }
      );
    }

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    if (!verifySignatureTimingSafe(generatedSignature, razorpaySignature)) {
      if (dbOrderId) {
        await Order.findByIdAndUpdate(dbOrderId, { status: "Failed" });
      }
      return NextResponse.json(
        { success: false, error: "Invalid payment signature" },
        { status: 400 }
      );
    }

    const order = dbOrderId
      ? await Order.findById(dbOrderId)
      : await Order.findOne({ razorpayOrderId });

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order record not found for this payment session." },
        { status: 400 }
      );
    }

    if (order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId) {
      return NextResponse.json(
        { success: false, error: "Order ID mismatch." },
        { status: 400 }
      );
    }

    if (authUserId && order.userId && order.userId !== String(authUserId)) {
      return NextResponse.json({ success: false, error: "Forbidden." }, { status: 403 });
    }

    const wasAlreadyPaid = order.status === "Paid";

    // Atomic claim to prevent double stock deduction on retries/webhooks
    const claimedOrder = await Order.findOneAndUpdate(
      { _id: order._id, stockDeducted: { $ne: true } },
      {
        $set: {
          razorpayPaymentId,
          status: "Paid",
          stockDeducted: true,
        },
      },
      { new: true }
    );

    const appliedUpdates = [];

    if (claimedOrder) {
      for (const item of claimedOrder.products || []) {
        const qty = Number(item.quantity) || 1;
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: item.productId, quantity: { $gte: qty } },
          { $inc: { quantity: -qty } },
          { new: true }
        );

        if (!updatedProduct) {
          // Fallback clamp to 0 if concurrent order already depleted stock
          const clamped = await Product.findOneAndUpdate(
            { _id: item.productId },
            { $set: { quantity: 0 } },
            { new: true }
          );
          appliedUpdates.push({
            productId: item.productId,
            requestedQty: qty,
            shortfall: true,
            remainingQuantity: clamped?.quantity ?? 0,
          });
        } else {
          appliedUpdates.push({
            productId: item.productId,
            requestedQty: qty,
            shortfall: false,
            remainingQuantity: updatedProduct.quantity,
          });
        }
      }
    } else {
      order.razorpayPaymentId = razorpayPaymentId;
      order.status = "Paid";
      await order.save();
    }

    if (!wasAlreadyPaid && order.userId && order.userId !== "guest_user") {
      await Cart.deleteMany({ userId: order.userId });
    }

    return NextResponse.json({
      success: true,
      order: claimedOrder || order,
      stockUpdates: appliedUpdates,
    });
  } catch (err) {
    console.error("Secure payment verification error:", err);
    return NextResponse.json(
      { success: false, error: "Internal server error during verification." },
      { status: 500 }
    );
  }
}