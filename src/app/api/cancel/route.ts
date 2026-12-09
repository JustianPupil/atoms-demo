import { NextResponse } from "next/server";

// Cancel any in-flight generation. Called by the client via
// navigator.sendBeacon when the tab is closed. Two mechanisms, both
// best-effort:
// 1. llama-server-style /slots/{id} cancel endpoint (if the LLM_BASE_URL
//    host exposes it);
// 2. the /v1 endpoint itself is ignored — harmless 404s are swallowed.
export async function POST() {
  const baseURL = process.env.LLM_BASE_URL ?? "http://127.0.0.1:8099/v1";
  const apiKey = process.env.LLM_API_KEY ?? "";
  // Derive the server root from the /v1 endpoint.
  const root = baseURL.replace(/\/v1\/?$/, "");

  try {
    // Ask every slot to cancel its current task. Single-slot setups just use 0.
    await Promise.all(
      [0, 1, 2, 3].map((id) =>
        fetch(`${root}/slots/${id}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({ action: "cancel" }),
        }).catch(() => {})
      )
    );
  } catch {
    // Best-effort: never fail the beacon.
  }
  return NextResponse.json({ ok: true });
}