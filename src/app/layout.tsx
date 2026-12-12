import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CarbonShift — Isometric Data Center Digital Twin",
  description:
    "Carbon-aware batch job scheduler and isometric 3D data center digital twin.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#111317] text-slate-100 font-sans">
        {children}
      </body>
    </html>
  );
}
