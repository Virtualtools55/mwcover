import { NextResponse } from "next/server";
import mongoose from "mongoose";
import ImageKit from "imagekit";
import dbConnect from "@/lib/db";
import Product from "@/models/Product";
import { getVerifiedStaff } from "@/lib/verifyStaff";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function getImageKitClient() {
  const {
    NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    IMAGEKIT_PRIVATE_KEY,
    NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
  } = process.env;

  if (
    !NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY ||
    !IMAGEKIT_PRIVATE_KEY ||
    !NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT
  ) {
    return null;
  }

  return new ImageKit({
    publicKey: NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    privateKey: IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
  });
}

export async function PATCH(request, context) {
  try {
    const auth = await getVerifiedStaff({ allowedRoles: ["admin"] });
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid product ID" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const rawQty = body?.quantity;
    const qty = typeof rawQty === "number" ? rawQty : Number(rawQty);

    if (typeof rawQty === "boolean" || !Number.isInteger(qty) || qty < 0) {
      return NextResponse.json(
        { success: false, error: "Quantity must be 0 or a whole number" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updated = await Product.findByIdAndUpdate(
      id,
      { $set: { quantity: qty } },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (process.env.NODE_ENV === "development") {
      console.log("PATCH body:", body, "updated.quantity:", updated.quantity);
    }

    return NextResponse.json(
      { success: true, data: updated },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("PATCH /api/products/[id] error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to update stock" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await getVerifiedStaff({ allowedRoles: ["admin"] });
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();
    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid product ID" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const deleted = await Product.findByIdAndDelete(id);

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (deleted.imageFileId) {
      const imagekit = getImageKitClient();
      if (imagekit) {
        try {
          await imagekit.deleteFile(deleted.imageFileId);
        } catch (imgErr) {
          console.warn("ImageKit delete skipped:", imgErr?.message || imgErr);
        }
      }
    }

    return NextResponse.json(
      { success: true, deletedId: id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("DELETE /api/products/[id] error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to delete product" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}