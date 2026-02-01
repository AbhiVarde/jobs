"use client";

import Navbar from "@/components/navbar";
import { useState } from "react";
import { Copy, Check } from "lucide-react";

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
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight">Docs</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Use this template when submitting job listings.
          </p>
        </div>

        <div className="space-y-6">
          <div className="rounded-lg border bg-muted/40 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold">jobs.md Template</h2>

              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-2 text-sm px-2.5 py-1.5 rounded-md border bg-background hover:bg-muted transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="bg-background rounded-md border p-4 font-mono text-sm overflow-x-auto">
              <pre className="whitespace-pre-wrap">{JOBS_TEMPLATE}</pre>
            </div>
          </div>

          <div className="rounded-lg border bg-muted/40 p-5">
            <h2 className="text-base font-semibold mb-3">
              Submission Guidelines
            </h2>

            <ul className="space-y-1.5 text-sm text-muted-foreground list-disc list-inside">
              <li>
                File name format:{" "}
                <code className="bg-background px-1.5 py-0.5 rounded text-foreground">
                  [company-name]-jobs.md
                </code>
              </li>
              <li>
                Example:{" "}
                <code className="bg-background px-1.5 py-0.5 rounded text-foreground">
                  acme-corp-jobs.md
                </code>
              </li>
              <li>Only one submission per company</li>
              <li>
                Use{" "}
                <code className="bg-background px-1.5 py-0.5 rounded text-foreground">
                  ## Job Title
                </code>{" "}
                for each role
              </li>
              <li>All listed sections are required</li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
