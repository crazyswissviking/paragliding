import { NextResponse } from "next/server";
import { istAdmin } from "../../../lib/admin-sitzung";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: await istAdmin() }, { headers: { "Cache-Control": "no-store" } });
}
