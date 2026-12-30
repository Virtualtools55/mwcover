// src/app/api/products/route.js
import { NextResponse } from "next/server";
import ImageKit from "imagekit";
import dbConnect from "@/lib/db";
import Product from "@/models/Product";
import { getVerifiedStaff } from "@/lib/verifyStaff";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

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
    throw new Error("ImageKit environment variables are not configured.");
  }

  return new ImageKit({
    publicKey: NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    privateKey: IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
  });
}

export async function GET() {
  try {
    await dbConnect();
    const products = await Product.find({}).sort({ createdAt: -1 }).lean();
    return NextResponse.json(
      { success: true, data: products },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch products." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request) {
  try {
    const auth = await getVerifiedStaff({ allowedRoles: ["admin"] });
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();

    const formData = await request.formData();
    const title = String(formData.get("title") || "").trim();
    const originalPriceRaw = formData.get("originalPrice");
    const priceRaw = formData.get("price");
    const quantityRaw = String(formData.get("quantity") ?? "0").trim();
    const category = String(formData.get("category") || "").trim();
    const file = formData.get("image");

    if (
      !title ||
      originalPriceRaw === null ||
      priceRaw === null ||
      !category ||
      !file ||
      typeof file.arrayBuffer !== "function"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "All fields (title, originalPrice, price, category, image) are required.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsedOriginalPrice = Number(originalPriceRaw);
    const parsedSellingPrice = Number(priceRaw);
    const parsedQuantity = /^\d+$/.test(quantityRaw) ? Number(quantityRaw) : NaN;

    if (Number.isNaN(parsedOriginalPrice) || Number.isNaN(parsedSellingPrice)) {
      return NextResponse.json(
        { success: false, error: "Prices must be valid numbers." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (parsedOriginalPrice < 0 || parsedSellingPrice < 0) {
      return NextResponse.json(
        { success: false, error: "Prices cannot be negative." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      return NextResponse.json(
        { success: false, error: "Quantity must be a non-negative whole number." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!String(file.type || "").startsWith("image/")) {
      return NextResponse.json(
        { success: false, error: "Only image files are allowed." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { success: false, error: "Image size must be 5MB or less." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const baseSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const slug = `${baseSlug || "product"}-${Date.now()}`;

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const imagekit = getImageKitClient();
    const safeName = String(file.name || "upload.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
    const uploadResponse = await imagekit.upload({
      file: buffer,
      fileName: `${Date.now()}-${safeName}`,
      folder: "/ecommerce-products",
    });

    const newProduct = await Product.create({
      title,
      slug,
      originalPrice: parsedOriginalPrice,
      price: parsedSellingPrice,
      quantity: parsedQuantity,
      category,
      imageUrl: uploadResponse.url,
      imageFileId: uploadResponse.fileId || "",
    });

    return NextResponse.json(
      { success: true, data: newProduct },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("Error creating product:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}