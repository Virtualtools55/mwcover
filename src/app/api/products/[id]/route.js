import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/db";
import Product from "@/models/Product";

export async function PATCH(request, context) {
  try {
    await dbConnect();
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid product ID" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = await request.json().catch(() => null);
    const rawQty = body?.quantity;
    const qty = typeof rawQty === "number" ? rawQty : Number(rawQty);

    if (typeof rawQty === "boolean" || !Number.isInteger(qty) || qty < 0) {
      return NextResponse.json(
        { success: false, error: "Quantity must be 0 or a whole number" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const updated = await Product.findByIdAndUpdate(
      id,
      { $set: { quantity: qty } },
      { new: true, runValidators: true }
    );

    console.log("PATCH body:", body, "updated.quantity:", updated.quantity);

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { success: true, data: updated },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("PATCH /api/products/[id] error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to update stock" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}