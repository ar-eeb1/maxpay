import { Geist, Geist_Mono } from "next/font/google";
import AppProviders from "@/components/AppProviders";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "MaxPay | Billing Workspace",
  description: "Manage companies, service areas, packages, boxes, and customers.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.className} ${geistMono.variable} min-h-full antialiased`}
    >
      <body className="min-h-screen bg-slate-50 text-slate-800">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
