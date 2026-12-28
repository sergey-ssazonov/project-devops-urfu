import {
  ApiOriginConfigurationError,
  getApiOrigin,
} from "../../src/shared/lib/api-origin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const url = new URL("/api/health/ready", getApiOrigin());
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("API not ready");
    return Response.json({ status: "ok" });
  } catch (error) {
    if (error instanceof ApiOriginConfigurationError) {
      console.error(
        JSON.stringify({
          event: "api_configuration_invalid",
          message: error.message,
        }),
      );
    }
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
