"use client";

import Link from "next/link";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function DocsPage() {
  const [activeTab, setActiveTab] = useState("companies");

  return (
    <>
      <div className="mb-4">
        <pre
          aria-hidden="true"
          className="
      text-[4px]
      leading-[120%]
      text-black dark:text-white
      select-none
      whitespace-pre
      font-(--font-geist-mono)
      not-italic
      [letter-spacing:0]
      [font-variant-ligatures:none]
      [text-rendering:optimizeSpeed]
      [-webkit-font-smoothing:none]
      [-moz-osx-font-smoothing:unset]
    "
        >
          {`██████╗  ██████╗  ██████╗███████╗
██╔══██╗██╔═══██╗██╔════╝██╔════╝
██║  ██║██║   ██║██║     ███████╗
██║  ██║██║   ██║██║     ╚════██║
██████╔╝╚██████╔╝╚██████╗███████║
╚═════╝  ╚═════╝  ╚═════╝╚══════╝`}
        </pre>
        <h1 className="sr-only">Docs</h1>
        <p className="text-sm text-muted-foreground mt-2">
          How to submit your company and how job matching works.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value)}
        className="space-y-2"
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="companies">Companies</TabsTrigger>
          <TabsTrigger value="jobseekers">Job Seekers</TabsTrigger>
        </TabsList>

        <TabsContent value="companies" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The flow below shows how companies can submit their careers page and
            have jobs automatically indexed.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-lg border bg-card p-4">
              <pre className="text-sm text-muted-foreground whitespace-pre font-mono">
                {`Login with GitHub
    ↓
Submit careers page URL
    ↓
Exa AI fetches page content
    ↓
Groq AI extracts job listings
    ↓
Jobs published to database
    ↓
Auto-refresh every 12 hours`}
              </pre>
            </div>

            <div className="flex flex-col justify-center">
              <ul className="text-sm text-muted-foreground space-y-2 list-disc list-inside">
                <li>One-time URL submission</li>
                <li>Zero manual maintenance</li>
                <li>Works with Greenhouse, Lever, Ashby, etc.</li>
              </ul>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="jobseekers" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The flows below demonstrate how job seekers can find relevant
            opportunities through database and web search.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">
                Database Search
              </h3>
              <div className="rounded-lg border bg-card p-4">
                <pre className="text-sm text-muted-foreground whitespace-pre font-mono">
                  {`Login with GitHub
    ↓
Upload resume (PDF)
    ↓
AI extracts skills & experience
    ↓
Searches company database
    ↓
Get top 3-10 matches
    ↓
Click to apply`}
                </pre>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">
                Web Search
              </h3>
              <div className="rounded-lg border bg-card p-4">
                <pre className="text-sm text-muted-foreground whitespace-pre font-mono">
                  {`Login with GitHub
    ↓
Upload resume (PDF)
    ↓
AI extracts skills & experience
    ↓
Exa searches entire web
    ↓
Get top 3-10 matches
    ↓
Click to apply`}
                </pre>
              </div>
            </div>
          </div>

          <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
            <li>1 database search + 1 web search per day</li>
            <li>AI-powered semantic matching</li>
            <li>Match scores: 90-100% Perfect, 75-89% Strong, 60-74% Good</li>
            <li>Maximum resume size: 10 MB</li>
          </ul>
        </TabsContent>
      </Tabs>

      <div className="mt-8 text-center">
        <p className="text-sm text-muted-foreground">
          Questions?{" "}
          <Link href="/faqs" className="text-primary hover:underline">
            Check FAQs
          </Link>
        </p>
      </div>
    </>
  );
}
