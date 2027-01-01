import type { Metadata, Viewport } from "next";
import "./styles.css";
const title = "Bored Together";
const description = "A tiny café on the internet. Chat with strangers, share a moment, or just hang out.";
export const metadata: Metadata = {
 metadataBase: new URL("https://boredtogether.online"),
 title, description,
 icons: { icon: [{ url: "/logo.svg", type: "image/svg+xml" }, { url: "/logo.png", type: "image/png", sizes: "512x512" }], apple: "/apple-touch-icon.png" },
 openGraph: { type: "website", siteName: title, title, description, url: "/", images: [{ url: "/social-preview.png", width: 1200, height: 630, alt: "Bored Together — bored? someone else probably is too." }] },
 twitter: { card: "summary_large_image", title, description, images: ["/social-preview.png"] }
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f3e9", interactiveWidget: "resizes-content" };
export default function RootLayout({children}: Readonly<{children:React.ReactNode}>) {
 return <html lang="en"><body>{children}</body></html>;
}
