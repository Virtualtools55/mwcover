import { NextResponse } from "next/server";
import { checkRadiusServiceability } from "@/lib/deliveryRadius";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req) {
  try {
    const body = await req.json().catch(() => null);
    const result = checkRadiusServiceability(body?.lat, body?.lng);

    return NextResponse.json(
      {
        success: true,
        ...result,
      },
      { status: 200, headers: NO_STORE }
    );
  } catch (err) {
    console.error("[CHECK-RADIUS ERROR]", err);
    return NextResponse.json(
      { success: false, serviceable: false, error: "Failed to check location." },
      { status: 500, headers: NO_STORE }
    );
  }
}