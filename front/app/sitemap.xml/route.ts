export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[char]!,
  );
}

export function GET() {
  const origin = new URL(process.env.SITE_ORIGIN || "http://localhost:3000")
    .origin;
  const paths = [
    "/",
    "/about",
    "/search",
    "/search/word",
    "/search/letter",
    "/search/tale",
  ];
  const urls = paths
    .map((path) => `<url><loc>${escapeXml(origin + path)}</loc></url>`)
    .join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    {
      headers: {
        "Content-Type": "application/xml",
        "Cache-Control": "no-store",
      },
    },
  );
}
