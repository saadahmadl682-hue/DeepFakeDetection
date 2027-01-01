import { NextRequest, NextResponse } from "next/server";
import { createToken, setSessionCookie } from "@/lib/auth";
import { exchangeCodeForUser, GOOGLE_STATE_COOKIE } from "@/lib/google";
import { UserService } from "@/lib/services/UserService";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  if (error || !code) {
    return NextResponse.redirect(`${base}/?error=google_auth_cancelled`);
  }

  const state = req.nextUrl.searchParams.get("state");
  if (!state || state !== req.cookies.get(GOOGLE_STATE_COOKIE)?.value) {
    return NextResponse.redirect(`${base}/?error=google_auth_failed`);
  }

  try {
    const profile = await exchangeCodeForUser(code);
    const user = await UserService.findOrCreateGoogleUser(profile);

    const token = await createToken({
      userId: user.id,
      email: user.email,
      role: "user",
    });

    await setSessionCookie(token);

    return NextResponse.redirect(`${base}/home`);
  } catch (err) {
    console.error("[google/callback]", err);
    return NextResponse.redirect(`${base}/?error=google_auth_failed`);
  }
}
