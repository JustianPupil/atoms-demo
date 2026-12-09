import { NextResponse } from "next/server";
import { listApps } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limit = Number(new URL(req.url).searchParams.get("limit")) || 50;
  return NextResponse.json({ apps: listApps(limit) });
}