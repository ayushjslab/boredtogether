import Link from "next/link";
import { BrandMark } from "./Pixel";
export function Header() {
 return <header className="site-header"><Link href="/" className="brand"><BrandMark size={34}/><span>Bored Together</span></Link>
 <nav aria-label="Main navigation"><Link href="/gallery">World gallery</Link><Link href="/guidelines">Guidelines</Link></nav></header>;
}
export function Footer() {
 return <footer className="site-footer"><span>Made for the in-between moments.</span><div><Link href="/privacy">Privacy</Link><Link href="/guidelines">Community rules</Link></div></footer>;
}
