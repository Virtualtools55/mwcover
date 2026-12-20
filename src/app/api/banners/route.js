import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import ImageKit from "imagekit";
import connectDB from "@/lib/db";
import BannerSlider from "@/models/BannerSlider";

// ... helpers (getImageKit, validateImageFile, sanitizeRedirectUrl, normalizeOrder, uploadToImageKit) same rahenge

const getCachedBanners = unstable_cache(
  async () => {
    await connectDB();
    const banners = await BannerSlider.find({ isActive: true })
      .sort({ order: 1, createdAt: -1 })
      .limit(3)
      .lean();

    // Serialize ObjectIds / Dates so cache JSON stays clean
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
    // Lightweight version tag based on latest updatedAt / ids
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
      { status: 500 }
    );
  }
}