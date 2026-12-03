import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Mono, Newsreader, Public_Sans, Source_Serif_4 } from "next/font/google";

import brand from "../../../brand.config";
import { colorVariables } from "../lib/theme";

import "./globals.css";

const display = Newsreader({
  subsets: ["latin"],
  weight: "500",
  variable: "--font-display",
  display: "swap",
});

const body = Source_Serif_4({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-body",
  display: "swap",
});

const ui = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ui",
  display: "swap",
});

const data = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-data",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: brand.metadata.title,
    template: brand.metadata.titleTemplate,
  },
  description: brand.metadata.description,
  applicationName: brand.metadata.applicationName,
  keywords: [...brand.metadata.keywords],
  openGraph: {
    title: brand.name,
    description: brand.metadata.description,
    type: brand.social.ogType,
    locale: brand.metadata.locale,
  },
  twitter: {
    card: brand.social.twitterCard,
    title: brand.name,
    description: brand.metadata.description,
  },
};

export const viewport: Viewport = {
  themeColor: brand.metadata.themeColor,
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang={brand.metadata.locale}
      className={`${display.variable} ${body.variable} ${ui.variable} ${data.variable}`}
      style={colorVariables()}
    >
      <body>{children}</body>
    </html>
  );
}
