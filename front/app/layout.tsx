import type { Metadata } from "next";
import "@/src/shared/styles/globals.scss";
import { CommonLayout } from "@/src/components/layouts/common";
import TLayout from "@/src/shared/types/layout";

// Read API data and deploy configuration at request time, never at build time.
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(process.env.SITE_ORIGIN || "http://localhost:3000"),
    title: "Бажовский словарь — Великое слово Урала",
    description:
      "Электронный словарь уральских слов из сказов Павла Бажова. Погрузитесь в мир народной речи, фольклора и литературного языка Урала. Проект реализуется при поддержке Президентского фонда культурных инициатив.",
    openGraph: {
      title: "Бажовский словарь — Великое слово Урала",
      url: "/",
      description:
        "Электронный словарь уральских слов из сказов Павла Бажова. Погрузитесь в мир народной речи, фольклора и литературного языка Урала. Проект реализуется при поддержке Президентского фонда культурных инициатив.",
      images: [
        {
          url: "/OG.png",
          width: 1200,
          height: 630,
          alt: "Бажовский словарь — Великое слово Урала",
        },
      ],
    },
  };
}

export const viewport = {
  width: "device-width",
  initialScale: 1.0,
  minimumScale: 1.0,
  maximumScale: 1.0,
  userScalable: "no",
};

export default function RootLayout({ children }: Readonly<TLayout>) {
  return <CommonLayout>{children} </CommonLayout>;
}
