export const dynamic = "force-dynamic";

export function GET() {
  const origin = new URL(process.env.SITE_ORIGIN || "http://localhost:3000")
    .origin;
  return new Response(
    `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`,
    {
      headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
    },
  );
}
