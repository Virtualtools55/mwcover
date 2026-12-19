import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import connectDB from "@/lib/db";
import Order from "@/models/order";
import User from "@/models/User";
import Cart from "@/models/Cart";
import Product from "@/models/Product";

const MIN_ORDER_ITEMS = 2;

function getRazorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay environment variables are not configured.");
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

export async function POST(req) {
  try {
    await connectDB();

    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login to checkout." },
        { status: 401 }
      );
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid session token." },
        { status: 401 }
      );
    }

    const userId = decoded.userId || decoded.id || decoded._id;
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Invalid user session." },
        { status: 401 }
      );
    }

    const dbUser = await User.findById(userId);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, error: "User not found in database." },
        { status: 404 }
      );
    }

    const userPhone = dbUser.mobile
      ? String(dbUser.mobile)
      : dbUser.phone
      ? String(dbUser.phone)
      : "N/A";
    const userAddress = dbUser.address || "N/A";
    const userPincode = dbUser.pincode ? String(dbUser.pincode) : "N/A";

    const cartItems = await Cart.find({ userId });
    if (!cartItems || cartItems.length === 0) {
      return NextResponse.json(
        { success: false, error: "Your cart collection is empty." },
        { status: 400 }
      );
    }

    const totalQuantity = cartItems.reduce(
      (acc, item) => acc + (Number(item.quantity) || 1),
      0
    );
    if (totalQuantity < MIN_ORDER_ITEMS) {
      return NextResponse.json(
        {
          success: false,
          error: `Security Alert: Minimum order quantity of ${MIN_ORDER_ITEMS} items is required to process checkout.`,
        },
        { status: 400 }
      );
    }

    const verifiedProducts = [];
    let calculatedSubtotal = 0;

    for (const cartItem of cartItems) {
      const productDoc = await Product.findById(cartItem.productId);
      if (!productDoc) {
        return NextResponse.json(
          { success: false, error: `Product not found or removed: ${cartItem.title}` },
          { status: 400 }
        );
      }

      const itemQty = Number(cartItem.quantity) || 1;
      const availableStock = Number(productDoc.quantity ?? 0);

      if (availableStock <= 0) {
        return NextResponse.json(
          { success: false, error: `${productDoc.title} is currently Sold Out.` },
          { status: 400 }
        );
      }

      if (itemQty > availableStock) {
        return NextResponse.json(
          {
            success: false,
            error: `Insufficient stock for ${productDoc.title}. Only ${availableStock} left.`,
          },
          { status: 400 }
        );
      }

      const verifiedPrice = Number(productDoc.price);
      if (Number.isNaN(verifiedPrice) || verifiedPrice <= 0) {
        return NextResponse.json(
          { success: false, error: `Invalid pricing for product: ${productDoc.title}` },
          { status: 400 }
        );
      }

      calculatedSubtotal += verifiedPrice * itemQty;

      verifiedProducts.push({
        productId: productDoc._id,
        title: productDoc.title,
        price: verifiedPrice,
        imageUrl: productDoc.imageUrl || productDoc.image || "",
        quantity: itemQty,
      });
    }

    const finalAmount = calculatedSubtotal;
    const razorpay = getRazorpayClient();
    const razorpayOrder = await razorpay.orders.create({
      amount: Math.round(finalAmount * 100),
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
    });

    const newOrder = await Order.create({
      userId: dbUser._id.toString(),
      phone: userPhone,
      address: userAddress,
      pincode: userPincode,
      products: verifiedProducts,
      amount: finalAmount,
      razorpayOrderId: razorpayOrder.id,
      status: "Pending",
      stockDeducted: false,
    });

    return NextResponse.json({
      success: true,
      order: razorpayOrder,
      dbOrderId: newOrder._id,
    });
  } catch (err) {
    console.error("Razorpay secure order creation error:", err);
    return NextResponse.json(
      { success: false, error: "Server error creating payment order." },
      { status: 500 }
    );
  }
}