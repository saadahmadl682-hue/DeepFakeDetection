import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDetectionServiceUrl } from "@/lib/detectionServiceUrl";

export const runtime = "nodejs";
export const maxDuration = 300;

async function readUpstreamResponse(res: Response) {
  const text = await res.text();

  if (!text) {
    return { data: null, message: "Detection service returned an empty response." };
  }

  try {
    return { data: JSON.parse(text), message: null };
  } catch {
    const snippet = text.replace(/\s+/g, " ").slice(0, 240);
    return {
      data: null,
      message: `Detection service did not return JSON. Response started with: ${snippet}`,
    };
  }
}

export async function POST(req: NextRequest) {
  try {
    // Require an authenticated user before allowing detection.
    const user = await getSessionUser(req);

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized. Please log in to analyze a video." },
        { status: 401 }
      );
    }

    const formData = await req.formData();
    const serviceUrl = getDetectionServiceUrl();
    const targetUrl = new URL("/predict/upload", serviceUrl);

    const res = await fetch(targetUrl, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(300_000),
    });

    const { data, message } = await readUpstreamResponse(res);

    if (!res.ok) {
      return NextResponse.json(
        {
          message:
            data?.detail ||
            data?.message ||
            message ||
            `Detection service failed with status ${res.status}`,
        },
        { status: res.status }
      );
    }

    if (!data) {
      return NextResponse.json(
        {
          message:
            message ||
            "Detection service returned an invalid response. Check DETECTION_SERVICE_URL.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    const cause = error.cause;

    console.error("[Detection Upload Error]", {
      message: error.message,
      cause: cause instanceof Error ? cause.message : cause,
      stack: error.stack,
    });

    return NextResponse.json(
      {
        message: `Detection service error: ${error.message}`,
        cause: cause instanceof Error ? cause.message : String(cause ?? "No additional cause"),
      },
      { status: 503 }
    );
  }
}