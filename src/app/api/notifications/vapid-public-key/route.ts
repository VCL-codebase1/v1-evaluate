import { NextResponse } from "next/server";
import { getVapidPublicKey, pushConfigured } from "@/lib/notifications/push";

export async function GET() {
  if (!pushConfigured()) {
    return NextResponse.json({ configured: false, publicKey: "" });
  }
  return NextResponse.json({ configured: true, publicKey: getVapidPublicKey() });
}
