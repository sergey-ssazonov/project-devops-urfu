import React, { FC, Suspense } from "react";

import TLayout from "@/src/shared/types/layout";
import localFont from "next/font/local";
import Header from "../components/header";
import { PageUpButton } from "../components/page-up-button";

export const raleway = localFont({
  src: "../../../../public/fonts/Raleway.ttf",
  variable: "--font-raleway",

  weight: "100 900",
});

export const druzhok = localFont({
  src: "../../../../public/fonts/DRUZHOK-Regular.otf",
  variable: "--font-druzhok",
});

export const bukvoglot = localFont({
  src: "../../../../public/fonts/Bukvoglot.otf",
  variable: "--font-bukvoglot",
});

const MainLayout: FC<Readonly<TLayout>> = ({ children }) => {
  return (
    <body
      className={`${raleway.variable} ${bukvoglot.variable} ${druzhok.variable}  font-sans antialiased pt-4 section-px`}
    >
      <PageUpButton />
      <Suspense>
        <Header />
      </Suspense>
      <main>{children}</main>
    </body>
  );
};

export default MainLayout;
