import { NextRequest } from "next/server";
import {
  ApiOriginConfigurationError,
  getApiOrigin,
} from "../../../src/shared/lib/api-origin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Only expose the dictionary's public read API. No credentials/cookies forwarded.
export async function GET(
  request: NextRequest,
  { params }: { params: { path: string[] } },
) {
  if (!["words", "tales", "tale-images"].includes(params.path[0])) {
    return Response.json({ message: "Not found" }, { status: 404 });
  }
  if (
    params.path.some(
      (segment) =>
        segment === "." || segment === ".." || /[\\/\x00-\x1f]/.test(segment),
    )
  ) {
    return Response.json({ message: "Invalid path" }, { status: 400 });
  }
  try {
    const url = new URL(
      `/api/${params.path.map(encodeURIComponent).join("/")}`,
      getApiOrigin(),
    );
    url.search = request.nextUrl.search;
    const upstream = await fetch(url, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const headers = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["content-type", "x-request-id"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "api_proxy_unavailable",
        ...(error instanceof ApiOriginConfigurationError && {
          message: error.message,
        }),
      }),
    );
    return Response.json(
      { message: "Сервис временно недоступен" },
      { status: 502 },
    );
  }
}
