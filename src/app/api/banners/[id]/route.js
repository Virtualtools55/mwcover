// src/app/api/banners/[id]/route.js
import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import mongoose from "mongoose";
import ImageKit from "imagekit";
import dbConnect from "@/lib/db";
import BannerSlider from "@/models/BannerSlider";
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

function revalidateBannerCache() {
  revalidateTag("banners");
  revalidatePath("/");
}

export async function DELETE(req, context) {
  try {
    const auth = await getVerifiedStaff({ allowedRoles: ["admin"] });
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status, headers: NO_STORE_HEADERS }
      );
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid banner ID." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await dbConnect();
    const banner = await BannerSlider.findById(id);
    if (!banner) {
      return NextResponse.json(
        { success: false, error: "Banner not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    let bodyFileId = "";
    try {
      const body = await req.json();
      bodyFileId = body?.fileId || "";
    } catch {
      bodyFileId = "";
    }

    const fileId = banner.fileId || banner.imageKitFileId || banner.imageFileId || bodyFileId;
    let imageKitDeleted = false;

    if (fileId) {
      const imagekit = getImageKitClient();
      if (!imagekit) {
        return NextResponse.json(
          { success: false, error: "ImageKit environment variables are missing." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      try {
        await imagekit.deleteFile(fileId);
        imageKitDeleted = true;
      } catch (err) {
        // If the file is already absent on ImageKit, still allow DB cleanup; otherwise fail.
        const isNotFound = err?.response?.statusCode === 404 || err?.statusCode === 404;
        if (!isNotFound) {
          return NextResponse.json(
            { success: false, error: "Failed to delete file from ImageKit." },
            { status: 502, headers: NO_STORE_HEADERS }
          );
        }
      }
    }

    await BannerSlider.findByIdAndDelete(id);
    revalidateBannerCache();

    return NextResponse.json(
      {
        success: true,
        deletedId: id,
        imageKitDeleted,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("DELETE /api/banners/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete banner." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}