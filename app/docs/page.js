import Navbar from "@/components/navbar";

export default function DocsPage() {
  return (
    <>
      <Navbar />
      <div className="min-h-screen max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight mb-2">
            Documentation
          </h1>
          <p className="text-muted-foreground">
            Follow this format for your jobs.md file
          </p>
        </div>

        <div className="space-y-6">
          <div className="rounded-lg border bg-muted/50 p-6">
            <h2 className="text-xl font-semibold mb-4">Jobs.md Template</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Use the following format when creating your company's jobs.md
              file:
            </p>

            <div className="bg-background rounded-md border p-4 font-mono text-sm overflow-x-auto">
              <pre className="whitespace-pre-wrap">{`# Jobs at [Company Name]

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

<!-- Add more jobs following the same format -->`}</pre>
            </div>
          </div>

          <div className="rounded-lg border bg-muted/50 p-6">
            <h2 className="text-xl font-semibold mb-4">Important Notes</h2>
            <ul className="space-y-2 text-sm text-muted-foreground list-disc list-inside">
              <li>
                File must be named:{" "}
                <code className="bg-background px-1.5 py-0.5 rounded text-foreground">
                  [company-name]-jobs.md
                </code>
              </li>
              <li>
                Example: If your company is "Acme Corp", name the file{" "}
                <code className="bg-background px-1.5 py-0.5 rounded text-foreground">
                  acme-corp-jobs.md
                </code>
              </li>
              <li>
                Each company can only submit once (duplicate names or websites
                not allowed)
              </li>
              <li>
                Use{" "}
                <code className="bg-background px-1.5 py-0.5 rounded text-foreground">
                  ## Job Title
                </code>{" "}
                for each job position
              </li>
              <li>
                Include all required fields: Location, Type, Experience,
                Requirements, Responsibilities, and Apply sections
              </li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
