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
    default: "Jobs // AI-Powered Job Matching Platform",
    template: "%s // Jobs",
  },
  description:
    "AI-powered job matching platform with dual search modes. Upload your resume and get personalized job matches from our curated database or search thousands of jobs across the web using Exa AI's semantic search.",
  applicationName: "Jobs",
  keywords: [
    "AI job search",
    "job matching",
    "resume analysis",
    "semantic job search",
    "Exa AI jobs",
    "intelligent job board",
    "career opportunities",
    "automated job matching",
    "resume to job matching",
    "AI career platform",
    "job recommendation AI",
    "smart job search",
    "Groq AI jobs",
    "web job search",
    "database job search",
  ],
  authors: [{ name: "Abhi Varde", url: "https://abhivarde.in" }],
  creator: "Abhi Varde",
  publisher: "Abhi Varde",
  metadataBase: new URL("https://jobs.abhivarde.in"),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Jobs // AI-Powered Job Matching Platform",
    description:
      "Dual-mode AI job search: Find matches in our curated database or explore thousands of jobs across the web. Upload your resume and let AI find your perfect opportunity.",
    type: "website",
    url: "https://jobs.abhivarde.in",
    siteName: "Jobs",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Jobs // AI-Powered Job Matching Platform with Dual Search",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Jobs // AI-Powered Job Matching Platform",
    description:
      "Upload your resume once. Get AI-matched jobs from our database or search the entire web with Exa AI. Dual-mode job search made intelligent.",
    creator: "@abhivarde9h",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: "your-google-verification-code",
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
