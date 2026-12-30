import { NextResponse } from "next/server";
import {
  SERVICEABLE_VILLAGES,
  checkVillageServiceability,
} from "@/data/serviceableVillages";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const villageSlug = searchParams.get("village") || "";
  const pincode = searchParams.get("pincode") || "";

  const result = checkVillageServiceability({ villageSlug, pincode });

  return NextResponse.json({
    success: true,
    ...result,
    villages: SERVICEABLE_VILLAGES.map(({ slug, name, pincodes }) => ({
      slug,
      name,
      pincodes,
    })),
  });
}

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const result = checkVillageServiceability({
    villageSlug: body?.villageSlug || "",
    pincode: body?.pincode || "",
  });

  return NextResponse.json({
    success: true,
    ...result,
  });
}