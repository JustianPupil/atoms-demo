import { NextResponse } from "next/server";
import { setAppTitle } from "@/lib/store";

export const dynamic = "force-dynamic";

// Set an app's title (used to feature an app in the homepage showcase).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { title } = await req.json();
  if (!title || typeof title !== "string") {
    return NextResponse.json({ error: "title required" }, { status: 400 });
  }
  const ok = setAppTitle(id, title.slice(0, 40));
  if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}