"use client";

import Navbar from "@/components/navbar";
import { useState } from "react";
import { Copy, Check } from "lucide-react";
import Link from "next/link";

const JOBS_TEMPLATE = `# Jobs at [Company Name]

> **Company Website:** [URL]
> **Location:** [City/Remote]
> **Last Updated:** [Date]

## [Job Title 1]

**Location:** [City/Remote]
**Type:** [Full-time/Part-time/Contract/Internship]
**Experience:** [Entry/Mid/Senior]

### Requirements

* Requirement 1
* Requirement 2
* Requirement 3

### Responsibilities

* Responsibility 1
* Responsibility 2
* Responsibility 3

### Apply

[Application URL or email]

---

## [Job Title 2]

**Location:** [City/Remote]
**Type:** [Full-time/Part-time/Contract/Internship]
**Experience:** [Entry/Mid/Senior]

### Requirements

* Requirement 1
* Requirement 2
* Requirement 3

### Responsibilities

* Responsibility 1
* Responsibility 2
* Responsibility 3

### Apply

[Application URL or email]

---

<!-- Add more jobs following the same format -->`;

export default function DocsPage() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(JOBS_TEMPLATE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12">
        <div className="mb-4 md:mb-6">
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
          <p className="text-sm text-muted-foreground mt-1">
            Use this template when submitting job listings.
          </p>
        </div>

        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              jobs.md Template
            </h2>

            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>

          <div className="rounded-lg border bg-background p-4 font-mono text-sm overflow-x-auto">
            <pre className="whitespace-pre-wrap">{JOBS_TEMPLATE}</pre>
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-foreground">
              Submission Guidelines
            </h2>

            <ul className="space-y-1.5 text-sm text-muted-foreground list-disc list-inside">
              <li>
                File name format:{" "}
                <code className="bg-muted px-1 rounded text-foreground">
                  [company-name]-jobs.md
                </code>
              </li>
              <li>
                Example:{" "}
                <code className="bg-muted px-1 rounded text-foreground">
                  acme-corp-jobs.md
                </code>
              </li>
              <li>Only one submission per company</li>
              <li>
                Use{" "}
                <code className="bg-muted px-1 rounded text-foreground">
                  ## Job Title
                </code>{" "}
                for each role
              </li>
              <li>All listed sections are required</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 text-center">
          <p className="text-sm text-muted-foreground">
            Have questions?{" "}
            <Link href="/faqs" className="text-primary hover:underline">
              Check our FAQs
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
