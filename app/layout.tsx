import type { Metadata, Viewport } from "next";
import "./styles.css";
export const metadata: Metadata = { title: "Bored Together", description: "A little café on the internet. What if being bored was multiplayer?", icons: { icon: "/logo.svg", apple: "/apple-touch-icon.png" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f3e9", interactiveWidget: "resizes-content" };
export default function RootLayout({children}: Readonly<{children:React.ReactNode}>) {
 return <html lang="en"><body>{children}</body></html>;
}
