import type { Metadata } from "next";
import "./styles.css";
export const metadata: Metadata = { title: "Bored Together", description: "A little café on the internet. What if being bored was multiplayer?" };
export default function RootLayout({children}: Readonly<{children:React.ReactNode}>) {
 return <html lang="en"><body>{children}</body></html>;
}
