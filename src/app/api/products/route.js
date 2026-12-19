import { NextResponse } from "next/server";
import ImageKit from "imagekit";
import dbConnect from "@/lib/db";
import Product from "@/models/Product";

function getImageKitClient() {
  const {
    NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    IMAGEKIT_PRIVATE_KEY,
    NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
  } = process.env;

  if (!NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT) {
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
    const products = await Product.find({}).sort({ createdAt: -1 });
    return NextResponse.json({ success: true, data: products }, { status: 200 });
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch products." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    await dbConnect();

    const formData = await request.formData();
    const title = formData.get("title");
    const originalPrice = formData.get("originalPrice");
    const price = formData.get("price");
    const quantityRaw = formData.get("quantity") ?? "0";
    const category = formData.get("category");
    const file = formData.get("image");

    if (!title || !originalPrice || !price || !category || !file) {
      return NextResponse.json(
        {
          success: false,
          error: "All fields (title, originalPrice, price, category, image) are required.",
        },
        { status: 400 }
      );
    }

    const parsedOriginalPrice = Number(originalPrice);
    const parsedSellingPrice = Number(price);
    const parsedQuantity = Number(quantityRaw);

    if (Number.isNaN(parsedOriginalPrice) || Number.isNaN(parsedSellingPrice)) {
      return NextResponse.json(
        { success: false, error: "Prices must be valid numbers." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      return NextResponse.json(
        { success: false, error: "Quantity must be a non-negative whole number." },
        { status: 400 }
      );
    }

    const baseSlug = String(title)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const slug = `${baseSlug || "product"}-${Date.now()}`;

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const imagekit = getImageKitClient();
    const uploadResponse = await imagekit.upload({
      file: buffer,
      fileName: `${Date.now()}-${file.name}`,
      folder: "/ecommerce-products",
    });

    const newProduct = await Product.create({
      title: String(title).trim(),
      slug,
      originalPrice: parsedOriginalPrice,
      price: parsedSellingPrice,
      quantity: parsedQuantity,
      category: String(category).trim(),
      imageUrl: uploadResponse.url,
      imageFileId: uploadResponse.fileId || "",
    });

    return NextResponse.json({ success: true, data: newProduct }, { status: 201 });
  } catch (error) {
    console.error("Error creating product:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}