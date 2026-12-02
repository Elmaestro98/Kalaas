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

// Navigateurs trop anciens (ex. Safari 10 sur OS X Yosemite) : Next.js 16 demande au moins
// Chrome/Edge/Firefox 111 ou Safari 16.4. Ce script, écrit en JavaScript très ancien (ES5) pour être
// compris partout, affiche un message clair au lieu d'une page cassée. Il ne fait rien sur un navigateur récent.
// Test : la couleur CSS « oklch » (Chrome 111, Safari 15.4) et structuredClone (Chrome 98, Safari 15.4).
const SCRIPT_NAVIGATEUR_ANCIEN = `(function () {
  var recent = false;
  try {
    recent = typeof window.structuredClone === "function" &&
      !!(window.CSS && CSS.supports && CSS.supports("color", "oklch(50% 0.1 200)"));
  } catch (e) {}
  if (recent) return;
  function afficher() {
    if (document.getElementById("kalaas-navigateur-ancien")) return;
    var d = document.createElement("div");
    d.id = "kalaas-navigateur-ancien";
    d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;background:#F7F5F0;color:#0D1B2A;font-family:Helvetica,Arial,sans-serif;overflow:auto;padding:40px 20px;";
    d.innerHTML = '<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E4DFD3;border-top:4px solid #C4A35A;border-radius:8px;padding:28px;">' +
      '<h1 style="font-size:22px;margin:0 0 12px;">Votre navigateur est trop ancien</h1>' +
      '<p style="font-size:15px;line-height:1.5;margin:0 0 12px;">Kalaas ne peut pas fonctionner avec ce navigateur. Pour utiliser Kalaas, ouvrez-le avec une version récente de <b>Google Chrome</b>, <b>Microsoft Edge</b>, <b>Firefox</b> ou <b>Safari</b>.</p>' +
      '<p style="font-size:15px;line-height:1.5;margin:0 0 12px;">Sur un Mac trop ancien pour ces navigateurs (par exemple OS X Yosemite), mettez à jour le système ou utilisez un autre ordinateur, une tablette ou un téléphone récent.</p>' +
      '<p style="font-size:13px;color:#5B6675;margin:0;">Versions minimales : Chrome 111, Edge 111, Firefox 111, Safari 16.4.</p>' +
      '</div>';
    document.body.appendChild(d);
  }
  if (document.body) afficher();
  else document.addEventListener("DOMContentLoaded", afficher);
})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider localization={frFR}>
      <html lang="fr" className={poppins.variable}>
        <body>
          {children}
          <PwaRegistration />
          <script dangerouslySetInnerHTML={{ __html: SCRIPT_NAVIGATEUR_ANCIEN }} />
        </body>
      </html>
    </ClerkProvider>
  );
}
