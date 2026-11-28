import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { frFR } from "@clerk/localizations";
import PwaRegistration from "./pwa-registration";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Kalaas",
  description: "Gérez votre institut, simplement.",
  appleWebApp: {
    capable: true,
    title: "Kalaas",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/kalaas-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/kalaas-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider localization={frFR}>
      <html lang="fr" className={poppins.variable}>
        <body>
          {children}
          <PwaRegistration />
        </body>
      </html>
    </ClerkProvider>
  );
}
