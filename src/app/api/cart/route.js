import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import connectDB from "@/lib/db";
import Cart from "@/models/Cart";
import Product from "@/models/Product";

function getUserIdFromToken(request) {
  try {
    const token = request.cookies.get("token")?.value;
    if (!token) return null;

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded.userId || decoded.id || decoded._id || null;
  } catch {
    return null;
  }
}

export async function GET(request) {
  try {
    const userId = getUserIdFromToken(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    await connectDB();
    const cartItems = await Cart.find({ userId });
    return NextResponse.json({ success: true, data: cartItems }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const userId = getUserIdFromToken(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    await connectDB();
    const { productId, quantity = 1 } = await request.json();
    const addQty = Number(quantity);

    if (!productId) {
      return NextResponse.json(
        { success: false, error: "Product ID is required." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(addQty) || addQty <= 0) {
      return NextResponse.json(
        { success: false, error: "Quantity must be at least 1." },
        { status: 400 }
      );
    }

    const productData = await Product.findById(productId);
    if (!productData) {
      return NextResponse.json(
        { success: false, error: "Product not found in database." },
        { status: 404 }
      );
    }

    const availableStock = Number(productData.quantity ?? 0);
    if (availableStock <= 0) {
      return NextResponse.json(
        { success: false, error: `${productData.title} is Sold Out.` },
        { status: 400 }
      );
    }

    const authenticPrice = Number(productData.price);
    if (Number.isNaN(authenticPrice) || authenticPrice <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid product pricing configured in database." },
        { status: 400 }
      );
    }

    const authenticTitle = productData.title;
    const authenticImage = productData.imageUrl || productData.image;

    const existingItem = await Cart.findOne({ userId, productId });

    if (existingItem) {
      const nextQty = (Number(existingItem.quantity) || 0) + addQty;
      if (nextQty > availableStock) {
        return NextResponse.json(
          {
            success: false,
            error: `Only ${availableStock} unit(s) available in stock for ${authenticTitle}.`,
          },
          { status: 400 }
        );
      }

      existingItem.quantity = nextQty;
      existingItem.price = authenticPrice;
      await existingItem.save();
      return NextResponse.json({ success: true, data: existingItem }, { status: 200 });
    }

    if (addQty > availableStock) {
      return NextResponse.json(
        {
          success: false,
          error: `Only ${availableStock} unit(s) available in stock for ${authenticTitle}.`,
        },
        { status: 400 }
      );
    }

    const newItem = await Cart.create({
      userId,
      productId,
      title: authenticTitle,
      price: authenticPrice,
      imageUrl: authenticImage,
      quantity: addQty,
    });

    return NextResponse.json({ success: true, data: newItem }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const userId = getUserIdFromToken(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    await connectDB();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Item ID parameter is missing." },
        { status: 400 }
      );
    }

    await Cart.findOneAndDelete({ _id: id, userId });

    return NextResponse.json(
      { success: true, message: "Item removed successfully." },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}