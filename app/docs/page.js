"use client";

import Link from "next/link";

export default function DocsPage() {
  return (
    <>
      <div className="mb-6">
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

      <div className="space-y-8">
        {/* For Companies */}
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-foreground">
            For Companies
          </h2>

          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-1.5">
                How to Submit Your Company
              </h3>
              <ol className="space-y-1.5 text-sm text-muted-foreground list-decimal list-inside">
                <li>Login with your GitHub account</li>
                <li>Click the + button on the Companies tab</li>
                <li>Enter your company name</li>
                <li>
                  Paste your careers page URL (e.g.,
                  careers.yourcompany.com/jobs)
                </li>
                <li>Submit and we'll automatically fetch your job count</li>
              </ol>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-1.5">
                How It Works
              </h3>
              <ul className="space-y-1.5 text-sm text-muted-foreground list-disc list-inside">
                <li>
                  Our system automatically fetches and counts jobs from your
                  careers page
                </li>
                <li>Job listings are updated daily to stay current</li>
                <li>You can only submit one company per account</li>
                <li>
                  You can delete your listing anytime if you need to update it
                </li>
              </ul>
            </div>

            <div className="rounded-md border bg-muted/40 px-4 py-3">
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">
                  Requirements:
                </span>{" "}
                Your careers page should be publicly accessible and contain your
                job listings in a standard format. Most career page platforms
                (Greenhouse, Lever, Ashby, etc.) work automatically.
              </p>
            </div>
          </div>
        </section>

        {/* For Job Seekers */}
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-foreground">
            For Job Seekers
          </h2>

          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-1.5">
                How to Find Jobs
              </h3>
              <ol className="space-y-1.5 text-sm text-muted-foreground list-decimal list-inside">
                <li>Login with your GitHub account</li>
                <li>Go to the Job Seekers tab</li>
                <li>Choose Database Search or Web Search</li>
                <li>Upload your resume (PDF, max 10MB)</li>
                <li>Click Search to get AI-matched job recommendations</li>
              </ol>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-1.5">
                Search Modes
              </h3>
              <div className="space-y-2">
                <div className="rounded-md border bg-card px-3 py-2.5">
                  <p className="text-sm font-medium text-foreground mb-1">
                    Database Search
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Searches jobs from companies on our platform. Requires at
                    least 10 total jobs in the database. More focused and
                    curated results.
                  </p>
                </div>
                <div className="rounded-md border bg-card px-3 py-2.5">
                  <p className="text-sm font-medium text-foreground mb-1">
                    Web Search
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Uses Exa AI to search jobs across the entire internet.
                    Broader coverage with real-time opportunities from company
                    career pages.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-1.5">
                How Matching Works
              </h3>
              <ul className="space-y-1.5 text-sm text-muted-foreground list-disc list-inside">
                <li>
                  AI extracts your skills, experience, and role from your resume
                </li>
                <li>
                  Compares against job requirements using semantic understanding
                </li>
                <li>
                  Scores each match (90-100% = Perfect, 75-89% = Strong, 60-74%
                  = Good)
                </li>
                <li>Shows top 3 matches initially, expand to see up to 10</li>
                <li>
                  Each match includes why it's relevant to your background
                </li>
              </ul>
            </div>

            <div className="rounded-md border bg-muted/40 px-4 py-3">
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Limits:</span> One
                database search and one web search per day. Results are saved so
                you can review them anytime.
              </p>
            </div>
          </div>
        </section>

        {/* Technical Details */}
        <section className="space-y-4">
          <h2 className="text-base font-semibold text-foreground">
            Technical Details
          </h2>

          <div className="space-y-2">
            <div className="rounded-md border bg-card px-3 py-2.5">
              <p className="text-sm font-medium text-foreground mb-1">
                Resume Requirements
              </p>
              <p className="text-xs text-muted-foreground">
                PDF format only, maximum 10MB file size
              </p>
            </div>

            <div className="rounded-md border bg-card px-3 py-2.5">
              <p className="text-sm font-medium text-foreground mb-1">
                AI Models
              </p>
              <p className="text-xs text-muted-foreground">
                Powered by Llama 3.3 70B for resume analysis and job matching
              </p>
            </div>

            <div className="rounded-md border bg-card px-3 py-2.5">
              <p className="text-sm font-medium text-foreground mb-1">
                Search Technology
              </p>
              <p className="text-xs text-muted-foreground">
                Exa AI neural search for web-wide job discovery
              </p>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-10 text-center">
        <p className="text-sm text-muted-foreground">
          Still have questions?{" "}
          <Link href="/faqs" className="text-primary hover:underline">
            Check our FAQs
          </Link>
        </p>
      </div>
    </>
  );
}
