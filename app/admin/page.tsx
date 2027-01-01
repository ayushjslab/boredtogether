import type { Metadata } from "next";
import { Header, Footer } from "../../components/Chrome";
import { Admin } from "../../components/Admin";
export const metadata: Metadata = { title: "Moderation | Bored Together", robots: { index: false, follow: false } };
export default function Page(){return <><Header/><Admin/><Footer/></>;}
