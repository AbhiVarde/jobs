import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/lib/AuthContext";
import { Analytics } from "@vercel/analytics/next";
import Navbar from "@/components/navbar";
import { Footer } from "@/components/footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: {
    default: "Jobs",
    template: "%s // Jobs",
  },
  description:
    "AI-powered job matching platform. Upload your resume and discover opportunities from our curated database or across the entire web using Exa's intelligent semantic search.",
  applicationName: "Jobs",
  keywords: [
    "AI job search",
    "job matching",
    "resume scanner",
    "semantic job search",
    "Exa AI jobs",
    "job board",
    "career opportunities",
    "automated job matching",
  ],
  openGraph: {
    title: "Jobs // AI-Powered Job Matching",
    description:
      "Upload your resume once and let AI discover the best opportunities.",
    type: "website",
    url: "https://jobs.abhivarde.in",
    siteName: "Jobs",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Jobs – AI-Powered Job Matching Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Jobs // AI-Powered Job Matching",
    description:
      "AI job matching made simple. Upload your resume and discover opportunities across our database or the entire web.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider attribute="class" defaultTheme="dark">
          <AuthProvider>
            <Navbar />
            <main className="min-h-screen max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-10">
              {children}
            </main>
            <Footer />
            <Toaster position="bottom-right" />
            <Analytics />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
