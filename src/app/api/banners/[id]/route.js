import { NextResponse } from "next/server";
import mongoose from "mongoose";
import ImageKit from "imagekit";
import dbConnect from "@/lib/db";
import BannerSlider from "@/models/BannerSlider";

function getImageKitClient() {
  const { NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT } = process.env;
  if (!NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT) {
    return null;
  }
  return new ImageKit({
    publicKey: NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    privateKey: IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
  });
}

export async function DELETE(req, context) {
  try {
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, error: "Invalid banner ID." }, { status: 400 });
    }

    await dbConnect();
    const banner = await BannerSlider.findById(id);
    if (!banner) {
      return NextResponse.json({ success: false, error: "Banner not found." }, { status: 404 });
    }

    let bodyFileId = "";
    try {
      const body = await req.json();
      bodyFileId = body?.fileId || "";
    } catch {
      bodyFileId = "";
    }

    const fileId = banner.fileId || banner.imageKitFileId || bodyFileId;
    let imageKitDeleted = false;

    if (fileId) {
      const imagekit = getImageKitClient();
      if (!imagekit) {
        return NextResponse.json(
          { success: false, error: "ImageKit environment variables are missing." },
          { status: 500 }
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
            { status: 502 }
          );
        }
      }
    }

    await BannerSlider.findByIdAndDelete(id);

    return NextResponse.json({
      success: true,
      deletedId: id,
      imageKitDeleted,
    });
  } catch (error) {
    console.error("DELETE /api/banners/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete banner." },
      { status: 500 }
    );
  }
}