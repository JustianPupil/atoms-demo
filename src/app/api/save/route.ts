import { NextResponse } from "next/server";
import { saveApp, setAppTitle } from "@/lib/store";

export async function POST(req: Request) {
  try {
    const { html, title } = await req.json();
    if (!html || typeof html !== "string") {
      return NextResponse.json({ error: "html required" }, { status: 400 });
    }
    const id = saveApp(html, title ?? "");
    // Auto-title from the app's own <title> tag when the client didn't give one,
    // so freshly generated apps can appear in the homepage showcase.
    if (!title) {
      const m = html.match(/<title>([^<]{1,40})<\/title>/i);
      if (m && m[1].trim()) setAppTitle(id, m[1].trim());
    }
    // Return a relative URL; the client prefixes the basePath.
    return NextResponse.json({ id, url: `/atoms-demo/app/${id}` });
  } catch {
    return NextResponse.json({ error: "save failed" }, { status: 500 });
  }
}