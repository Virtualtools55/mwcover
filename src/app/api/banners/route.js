// src/app/api/banners/route.js
import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import ImageKit from "imagekit";
import connectDB from "@/lib/db";
import BannerSlider from "@/models/BannerSlider";
import { getVerifiedStaff } from "@/lib/verifyStaff";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function getImageKit() {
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

function sanitizeRedirectUrl(raw) {
  const value = String(raw || "/").trim();
  if (!value) return "/";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return "/";
}

function normalizeOrder(raw) {
  const num = Number(raw);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
}

function revalidateBannerCache() {
  revalidateTag("banners");
  revalidatePath("/");
}

const getCachedBanners = unstable_cache(
  async () => {
    await connectDB();
    const banners = await BannerSlider.find({ isActive: true })
      .sort({ order: 1, createdAt: -1 })
      .limit(3)
      .lean();

    return banners.map((b) => ({
      ...b,
      _id: String(b._id),
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : null,
      updatedAt: b.updatedAt ? new Date(b.updatedAt).toISOString() : null,
    }));
  },
  ["home-banners-active"],
  { tags: ["banners"] }
);

export async function GET() {
  try {
    const banners = await getCachedBanners();
    const version = banners
      .map((b) => `${b._id}:${b.updatedAt || b.createdAt || ""}`)
      .join("|");

    return NextResponse.json(
      { success: true, version, banners },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (error) {
    console.error("[GET BANNERS ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch banner slides." },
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
    const contentType = request.headers.get("content-type") || "";

    let title = "";
    let redirectUrl = "/";
    let order = 0;
    let isActive = true;
    let imageUrl = "";
    let imageFileId = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      title = String(formData.get("title") || "").trim();
      redirectUrl = sanitizeRedirectUrl(formData.get("redirectUrl") || formData.get("link"));
      order = normalizeOrder(formData.get("order"));
      isActive = String(formData.get("isActive") ?? "true") !== "false";

      const file = formData.get("image");
      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json(
          { success: false, error: "Banner image is required." },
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

      const imagekit = getImageKit();
      if (!imagekit) {
        return NextResponse.json(
          { success: false, error: "ImageKit is not configured." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const safeName = String(file.name || "banner.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
      const uploaded = await imagekit.upload({
        file: buffer,
        fileName: `${Date.now()}-${safeName}`,
        folder: "/caseo/banners",
      });

      imageUrl = uploaded.url;
      imageFileId = uploaded.fileId || "";
    } else {
      const body = await request.json().catch(() => null);
      title = String(body?.title || "").trim();
      redirectUrl = sanitizeRedirectUrl(body?.redirectUrl || body?.link);
      order = normalizeOrder(body?.order);
      isActive = body?.isActive !== false;
      imageUrl = sanitizeRedirectUrl(body?.imageUrl || "");
      imageFileId = String(body?.imageFileId || "").trim();
    }

    if (!title || !imageUrl || imageUrl === "/") {
      return NextResponse.json(
        { success: false, error: "Title and valid imageUrl/file are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const created = await BannerSlider.create({
      title,
      imageUrl,
      imageFileId,
      redirectUrl,
      order,
      isActive,
      createdBy: auth.staff._id,
    });

    revalidateBannerCache();

    return NextResponse.json(
      { success: true, data: created },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("[POST BANNERS ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to create banner slide." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}