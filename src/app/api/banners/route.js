import { NextResponse } from "next/server";
import ImageKit from "imagekit";
import connectDB from "@/lib/db";
import BannerSlider from "@/models/BannerSlider";

export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function getImageKit() {
  const publicKey = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY;
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  const urlEndpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;

  if (!publicKey || !privateKey || !urlEndpoint) {
    throw new Error("ImageKit environment variables are not configured.");
  }

  return new ImageKit({ publicKey, privateKey, urlEndpoint });
}

function validateImageFile(file, label) {
  if (!file || typeof file.arrayBuffer !== "function") {
    return `${label} file is required.`;
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `${label}: only JPG, PNG, WebP, or GIF images are allowed.`;
  }
  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return `${label}: size must be between 1 byte and 5 MB.`;
  }
  return null;
}

function sanitizeRedirectUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "/collections";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return "/collections";
}

function normalizeOrder(rawOrder) {
  const num = Number(rawOrder);
  if (!Number.isFinite(num)) return 1;
  return Math.min(3, Math.max(1, Math.round(num)));
}

async function uploadToImageKit(imagekit, file, prefix) {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const cleanName = String(file.name || "banner").replace(/[^a-zA-Z0-9._-]/g, "_");
  const fileName = `${Date.now()}-${prefix}-${cleanName}`;

  return imagekit.upload({
    file: buffer,
    fileName,
    folder: "/sliderbanner",
  });
}

export async function GET() {
  try {
    await connectDB();

    const banners = await BannerSlider.find({ isActive: true })
      .sort({ order: 1, createdAt: -1 })
      .limit(3)
      .lean();

    return NextResponse.json({ success: true, banners });
  } catch (error) {
    console.error("[GET BANNERS ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch banner slides." },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  let imagekit;
  let desktopUpload = null;
  let mobileUpload = null;

  try {
    imagekit = getImageKit();
    await connectDB();

    const formData = await req.formData();
    const file = formData.get("image");
    const mobileFile = formData.get("mobileImage");
    const title = String(formData.get("title") || "").trim();
    const redirectUrl = sanitizeRedirectUrl(formData.get("redirectUrl"));
    const order = normalizeOrder(formData.get("order"));

    const desktopError = validateImageFile(file, "Desktop banner");
    if (desktopError) {
      return NextResponse.json({ success: false, error: desktopError }, { status: 400 });
    }

    const hasMobileFile =
      mobileFile && typeof mobileFile.arrayBuffer === "function" && mobileFile.size > 0;
    if (hasMobileFile) {
      const mobileError = validateImageFile(mobileFile, "Mobile banner");
      if (mobileError) {
        return NextResponse.json({ success: false, error: mobileError }, { status: 400 });
      }
    }

    desktopUpload = await uploadToImageKit(imagekit, file, "desktop");
    if (!desktopUpload?.url) {
      return NextResponse.json(
        { success: false, error: "ImageKit did not return a desktop image URL." },
        { status: 502 }
      );
    }

    if (hasMobileFile) {
      mobileUpload = await uploadToImageKit(imagekit, mobileFile, "mobile");
      if (!mobileUpload?.url) {
        return NextResponse.json(
          { success: false, error: "ImageKit did not return a mobile image URL." },
          { status: 502 }
        );
      }
    }

    const banner = await BannerSlider.create({
      title,
      imageUrl: desktopUpload.url,
      fileId: desktopUpload.fileId || "",
      mobileImageUrl: mobileUpload?.url || "",
      mobileFileId: mobileUpload?.fileId || "",
      redirectUrl,
      order,
      isActive: true,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Banner uploaded and saved successfully.",
        banner,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST BANNER ERROR]", error);

    if (imagekit) {
      for (const fileId of [desktopUpload?.fileId, mobileUpload?.fileId].filter(Boolean)) {
        try {
          await imagekit.deleteFile(fileId);
        } catch {
          // ignore cleanup error
        }
      }
    }

    return NextResponse.json(
      { success: false, error: error?.message || "Failed to upload banner slide." },
      { status: 500 }
    );
  }
}