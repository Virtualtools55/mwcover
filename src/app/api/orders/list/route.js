// app/api/delivery/orders/route.js
import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Order from "@/models/order";
import User from "@/models/User";
import DeliveryOtp from "@/models/DeliveryOtp";
import nodemailer from "nodemailer";
import mongoose from "mongoose";
import Razorpay from "razorpay";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sanitizeString = (val) => {
  if (typeof val !== "string") return "";
  return val.replace(/<[^>]*>?/gm, "").trim();
};

const VISIBLE_STATUSES = [
  "Paid",
  "Delivered",
  "Cancelled",
  "Refund Initiated",
  "Refunded",
  "Refund Failed",
];

export async function GET() {
  try {
    await connectDB();
    const orders = await Order.find({ status: { $in: VISIBLE_STATUSES } })
      .sort({ createdAt: -1 })
      .lean();

    for (const order of orders) {
      if (order.userId) {
        try {
          let userDoc = null;
          if (mongoose.Types.ObjectId.isValid(order.userId)) {
            userDoc = await User.findById(order.userId).lean();
          } else {
            userDoc =
              (await User.findOne({ _id: order.userId }).lean()) ||
              (order.email ? await User.findOne({ email: order.email }).lean() : null);
          }

          if (userDoc) {
            order.userId = {
              _id: userDoc._id,
              name: userDoc.name,
              email: userDoc.email,
              phone: userDoc.phone || order.phone,
              address: userDoc.address || order.address,
              pincode: userDoc.pincode || order.pincode,
            };
          }
        } catch (err) {
          console.log("[DEBUG GET] User lookup error:", err);
        }
      }
    }

    return NextResponse.json({ success: true, orders });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    await connectDB();
    const body = await req.json();
    const action = sanitizeString(body.action);
    const orderId = sanitizeString(body.orderId);
    const otp = body.otp;
    const newStatus = sanitizeString(body.newStatus);

    if (!orderId || !action || !mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json(
        { success: false, error: "Valid orderId and action are required." },
        { status: 400 }
      );
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    let customerEmail = order.email || order.shippingAddress?.email;
    let customerName = order.name || order.shippingAddress?.name;

    if (order.userId) {
      try {
        let userDoc = null;
        if (mongoose.Types.ObjectId.isValid(order.userId)) {
          userDoc = await User.findById(order.userId);
        } else {
          userDoc =
            (await User.findOne({ _id: order.userId })) ||
            (order.email ? await User.findOne({ email: order.email }) : null);
        }

        if (userDoc) {
          customerEmail = userDoc.email || customerEmail;
          customerName = userDoc.name || customerName;
        }
      } catch {
        console.log("[DEBUG POST] User lookup failed.");
      }
    }

    const cleanEmail = sanitizeString(customerEmail).toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json({ success: false, error: "Customer email not found." }, { status: 400 });
    }

    const now = new Date();

    // ACTION 1: SEND OTP
    if (action === "send-otp") {
      if (order.status !== "Paid") {
        return NextResponse.json(
          { success: false, error: `Cannot send OTP for an order with status '${order.status}'.` },
          { status: 400 }
        );
      }

      const existingOtp = await DeliveryOtp.findOne({ orderId });
      if (existingOtp?.lockedUntil && new Date(existingOtp.lockedUntil) > now) {
        const minsLeft = Math.ceil((new Date(existingOtp.lockedUntil) - now) / (60 * 1000));
        return NextResponse.json(
          { success: false, error: `Too many wrong attempts. Try again after ${minsLeft} minute(s).` },
          { status: 429 }
        );
      }

      const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiryTime = new Date(now.getTime() + 10 * 60 * 1000);

      await DeliveryOtp.findOneAndUpdate(
        { orderId },
        {
          $set: {
            otp: generatedOtp,
            otpExpires: expiryTime,
            failedAttempts: 0,
            lockedUntil: null,
          },
        },
        { upsert: true, new: true }
      );

      const actionTitle = newStatus === "Cancelled" ? "Order Cancellation" : "Order Delivery";

      await transporter.sendMail({
        from: `"Caseo" <${process.env.EMAIL_USER}>`,
        to: cleanEmail,
        subject: `Verification Code for ${actionTitle} - Caseo`,
        text: `Hello ${customerName || "Customer"}, your OTP to confirm ${actionTitle.toLowerCase()} is: ${generatedOtp}. Valid for 10 minutes.`,
      });

      return NextResponse.json({ success: true, message: "OTP sent successfully to " + cleanEmail });
    }

    // ACTION 2: VERIFY OTP
    if (action === "verify-otp") {
      if (order.status !== "Paid") {
        return NextResponse.json(
          { success: false, error: `Order is already '${order.status}' and cannot be updated.` },
          { status: 400 }
        );
      }

      const otpRecord = await DeliveryOtp.findOne({ orderId });
      if (!otpRecord) {
        return NextResponse.json({ success: false, error: "Invalid or expired OTP." }, { status: 400 });
      }

      if (otpRecord.lockedUntil && new Date(otpRecord.lockedUntil) > now) {
        const minsLeft = Math.ceil((new Date(otpRecord.lockedUntil) - now) / (60 * 1000));
        return NextResponse.json(
          { success: false, error: `Too many wrong attempts. Try again after ${minsLeft} minute(s).` },
          { status: 429 }
        );
      }

      if (!otpRecord.otpExpires || now > new Date(otpRecord.otpExpires)) {
        await DeliveryOtp.deleteOne({ orderId });
        return NextResponse.json({ success: false, error: "OTP has expired." }, { status: 400 });
      }

      const currentOtp = otpRecord.otp ? String(otpRecord.otp).trim() : "";
      const providedOtp = sanitizeString(otp);

      if (!currentOtp || currentOtp !== providedOtp) {
        const nextAttempts = (otpRecord.failedAttempts || 0) + 1;
        if (nextAttempts >= 3) {
          otpRecord.failedAttempts = 0;
          otpRecord.lockedUntil = new Date(now.getTime() + 30 * 60 * 1000);
          await otpRecord.save();
          return NextResponse.json(
            { success: false, error: "Too many wrong attempts. Try again after 30 minutes." },
            { status: 429 }
          );
        }

        otpRecord.failedAttempts = nextAttempts;
        await otpRecord.save();
        return NextResponse.json(
          { success: false, error: `Invalid OTP. ${3 - nextAttempts} attempt(s) left.` },
          { status: 400 }
        );
      }

      const targetStatus = newStatus || "Cancelled";

      if (targetStatus === "Cancelled") {
        try {
          const paymentId = order.razorpayPaymentId || order.paymentId;
          if (paymentId) {
            const refundAmount = Math.round(Number(order.amount) * 100);
            await razorpay.payments.refund(
              paymentId,
              {
                amount: refundAmount,
                speed: "optimum",
                notes: { reason: "Cancelled via delivery agent OTP", orderId: order._id.toString() },
              },
              {
                headers: {
                  "X-Idempotency-Key": `delivery_cancel_${order._id.toString()}`,
                },
              }
            );
          }
        } catch (razorpayErr) {
          console.error("Razorpay refund error:", razorpayErr);
        }

        order.status = "Refund Initiated";
      } else {
        order.status = "Delivered";
        order.deliveredAt = now;
      }

      await order.save();
      await DeliveryOtp.deleteOne({ orderId });

      const successMsg =
        order.status === "Refund Initiated"
          ? "Order cancelled. Refund initiated successfully!"
          : "Order successfully marked as delivered!";

      return NextResponse.json({ success: true, message: successMsg, order });
    }

    return NextResponse.json({ success: false, error: "Invalid action specified." }, { status: 400 });
  } catch (err) {
    console.error("Delivery API Error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}