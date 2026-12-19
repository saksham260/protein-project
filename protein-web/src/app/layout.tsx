import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono } from "next/font/google";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { CategoryProvider } from "@/context/CategoryContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { MobileCompareBar } from "@/components/cart/MobileCompareBar";
import { SITE_NAME, siteUrl } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-heading-family",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans-family",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-family",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

const SITE_TITLE = `${SITE_NAME} — Compare Protein Products in India`;
const SITE_DESCRIPTION =
  "Compare packaged protein products in India by true cost per gram (₹/g), protein density, label red flags (maltitol, added amino acids) and protein source.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    locale: "en_IN",
    type: "website",
  },
  keywords: [
    "protein powder India",
    "best protein bar",
    "whey protein price per gram",
    "cheapest protein India",
    "clean protein bars without maltitol",
  ],
};

const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("protein-theme");var d=t==="dark";document.documentElement.classList.toggle("dark",d);var m=document.querySelector('meta[name="color-scheme"]');if(m)m.setAttribute("content",d?"dark":"light");}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${jakarta.variable} ${inter.variable} ${mono.variable}`}
    >
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans antialiased selection:bg-[var(--accent-primary)] selection:text-[var(--accent-on-primary)] relative">
        <ThemeProvider>
          <AuthProvider>
            <CartProvider>
              <CategoryProvider>
                <div className="relative z-10 flex flex-col min-h-screen">
                  <Navbar />
                  <main className="flex-1 w-full">{children}</main>
                  <Footer />
                  <MobileCompareBar />
                </div>
                <CartDrawer />
              </CategoryProvider>
            </CartProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
