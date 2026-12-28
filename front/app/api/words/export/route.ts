import { wordService } from "@/src/shared/lib/services/word.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const metadataTokenUrl =
  "http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token";

export async function GET(request: Request) {
  const functionUrl = process.env.EXPORT_FUNCTION_URL?.trim();
  if (!functionUrl) {
    return Response.json({ message: "Экспорт недоступен" }, { status: 503 });
  }

  const search = new URL(request.url).searchParams.get("search")?.trim() ?? "";
  if (search.length > 200) {
    return Response.json({ message: "Слишком длинный запрос" }, { status: 400 });
  }

  try {
    const [words, metadata] = await Promise.all([
      wordService.getWords({ search, page: 1, limit: 100 }),
      fetch(metadataTokenUrl, {
        headers: { "Metadata-Flavor": "Google" },
        cache: "no-store",
        signal: AbortSignal.timeout(2000),
      }),
    ]);
    if (!metadata.ok) throw new Error("Cannot obtain function credentials");
    const { access_token: token } = await metadata.json();
    if (typeof token !== "string" || !token) throw new Error("Missing token");

    const result = await fetch(functionUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(words.data.map((word) => [word.wordWithAccent || word.word, word.description])),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok || !result.headers.get("content-type")?.startsWith("text/csv")) {
      throw new Error("CSV function returned an invalid response");
    }

    return new Response(result.body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="bazhov-words.csv"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ message: "Не удалось сформировать CSV" }, { status: 502 });
  }
}
