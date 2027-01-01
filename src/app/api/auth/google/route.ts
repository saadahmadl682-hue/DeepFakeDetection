import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getGoogleAuthUrl, GOOGLE_STATE_COOKIE } from "@/lib/google";

export async function GET() {
  try {
    const state = randomUUID();
    const res = NextResponse.redirect(getGoogleAuthUrl(state));
    res.cookies.set(GOOGLE_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/google",
      maxAge: 600,
    });
    return res;
  } catch {
    return NextResponse.json(
      { message: "Google login is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local" },
      { status: 500 }
    );
  }
}
