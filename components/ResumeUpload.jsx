"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Loader2,
  ExternalLink,
  Database,
  Globe,
  AlertCircle,
} from "lucide-react";
import {
  storage,
  databases,
  DATABASE_ID,
  COMPANIES_COLLECTION_ID,
  RESUMES_COLLECTION_ID,
  BUCKET_ID,
  ID,
  Query,
} from "@/lib/appwrite";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";

function AILinearLoader({ steps, active, onDone }) {
  const [visibleLines, setVisibleLines] = useState([]);
  const [scrollPosition, setScrollPosition] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const codeContainerRef = useRef(null);
  const lineHeight = 28;

  // Reset when active changes
  useEffect(() => {
    if (!active) {
      setVisibleLines([]);
      setScrollPosition(0);
      setCurrentIndex(0);
      return;
    }
  }, [active]);

  // Animate steps one by one when they're added
  useEffect(() => {
    if (!active || steps.length === 0) return;

    // If new steps are added and we haven't shown them yet
    if (currentIndex < steps.length) {
      const timer = setTimeout(() => {
        // Add the next step
        setVisibleLines((prev) => [
          ...prev,
          {
            text: steps[currentIndex],
            number: currentIndex + 1,
          },
        ]);

        // Auto-scroll if more than 4 items visible
        if (currentIndex >= 4) {
          setScrollPosition((prev) => prev + lineHeight);
        }

        setCurrentIndex((prev) => prev + 1);
      }, 400); // 400ms delay between each step

      return () => clearTimeout(timer);
    }
  }, [steps, currentIndex, active, lineHeight]);

  useEffect(() => {
    if (codeContainerRef.current) {
      codeContainerRef.current.scrollTop = scrollPosition;
    }
  }, [scrollPosition]);

  if (!active && visibleLines.length === 0) return null;

  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="relative">
        <div
          ref={codeContainerRef}
          className="font-mono text-xs overflow-hidden w-full h-35 relative rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 scroll-smooth"
        >
          <div>
            {visibleLines.map((line, idx) => (
              <div
                key={`${line.number}-${idx}`}
                className="flex h-7 items-center px-3 animate-fade-in-up"
              >
                <div className="text-neutral-400 dark:text-neutral-600 pr-3 select-none w-6 text-right">
                  {line.number}.
                </div>
                <div
                  className={`flex-1 ${
                    line.text.startsWith("✓")
                      ? "text-green-600 font-medium"
                      : line.text.startsWith("✗")
                        ? "text-red-600 font-medium"
                        : line.text.startsWith("⚠")
                          ? "text-yellow-600 font-medium"
                          : "text-neutral-700 dark:text-neutral-300"
                  }`}
                >
                  {line.text}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="absolute top-0 left-0 right-0 h-8 pointer-events-none rounded-t-lg bg-linear-to-b from-neutral-50 to-transparent dark:from-neutral-950" />
      </div>
    </div>
  );
}

export default function ResumeUpload({ companies = [] }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [totalJobCount, setTotalJobCount] = useState(0);
  const [hasDatabaseJobs, setHasDatabaseJobs] = useState(false);
  const [databaseFile, setDatabaseFile] = useState();
  const [webFile, setWebFile] = useState();
  const [analyzing, setAnalyzing] = useState(false);
  const [databaseResults, setDatabaseResults] = useState([]);
  const [webResults, setWebResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [showLoader, setShowLoader] = useState(false);
  const [hasMatchedToday, setHasMatchedToday] = useState(false);
  const [hasWebSearchedToday, setHasWebSearchedToday] = useState(false);
  const [loadingCheck, setLoadingCheck] = useState(true);
  const [currentDocumentId, setCurrentDocumentId] = useState(null);
  const [activeSearchMode, setActiveSearchMode] = useState("web");
  const [activeTab, setActiveTab] = useState("web");
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [progressSteps, setProgressSteps] = useState([]);
  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const MAX_RETRIES = 2;

  const databaseSteps = [
    "Initializing AI analysis...",
    "Extracting resume content...",
    "Identifying skills and experience...",
    "Fetching jobs from database companies...",
    "Extracting job requirements from careers pages...",
    "Computing match scores...",
    "Ranking best opportunities...",
    "✓ Analysis complete!",
  ];

  useEffect(() => {
    const checkDatabaseJobs = async () => {
      try {
        const response = await databases.listDocuments(
          DATABASE_ID,
          COMPANIES_COLLECTION_ID,
        );

        const total = response.documents.reduce(
          (sum, company) => sum + (company.job_count || 0),
          0,
        );

        setTotalJobCount(total);
        const hasEnoughJobs = total >= 10;
        setHasDatabaseJobs(hasEnoughJobs);

        if (!hasEnoughJobs && activeTab === "database") {
          setActiveTab("web");
        }
      } catch (error) {
        console.error("Error checking database jobs:", error);
        setTotalJobCount(0);
        setHasDatabaseJobs(false);
        if (activeTab === "database") {
          setActiveTab("web");
        }
      }
    };

    checkDatabaseJobs();
  }, [companies, activeTab]);

  useEffect(() => {
    const checkTodayMatch = async () => {
      if (!user) {
        setLoadingCheck(false);
        return;
      }

      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const response = await databases.listDocuments(
          DATABASE_ID,
          RESUMES_COLLECTION_ID,
          [
            Query.equal("user_id", user.$id),
            Query.greaterThanEqual("$createdAt", today.toISOString()),
            Query.orderDesc("$createdAt"),
          ],
        );

        const databaseMatch = response.documents.find(
          (doc) => doc.search_mode === "database",
        );
        const webMatch = response.documents.find(
          (doc) => doc.search_mode === "web",
        );

        if (databaseMatch) {
          setHasMatchedToday(true);
          const parsedResults = parseMatchResults(
            databaseMatch.match_results || "",
          );
          setDatabaseResults(parsedResults);
        }

        if (webMatch) {
          setHasWebSearchedToday(true);
          const parsedResults = parseMatchResults(webMatch.match_results || "");
          setWebResults(parsedResults);
        }

        if (databaseMatch || webMatch) {
          setShowResults(true);
          setCurrentDocumentId(response.documents[0].$id);
        }
      } catch (error) {
        console.error("Error checking today match:", error);
      } finally {
        setLoadingCheck(false);
      }
    };

    checkTodayMatch();
  }, [user]);

  const parseMatchResults = (text) => {
    if (!text) return [];

    const lines = text.split("\n");
    const jobs = [];
    let currentJob = null;

    for (const line of lines) {
      const trimmed = line.trim();

      if (trimmed.match(/^#?\d+[\.\)]\s+(.+?)\s*-\s*(.+)$/)) {
        if (currentJob) jobs.push(currentJob);
        const match = trimmed.match(/^#?\d+[\.\)]\s+(.+?)\s*-\s*(.+)$/);
        currentJob = {
          company: match[1].trim(),
          role: match[2].trim(),
          score: "",
          why: "",
          website: "",
        };
      } else if (currentJob) {
        if (trimmed.match(/^(?:Match\s+)?Score:\s*(.+)$/i)) {
          const scoreMatch = trimmed.match(/^(?:Match\s+)?Score:\s*(.+)$/i);
          currentJob.score = scoreMatch[1].trim();
        } else if (
          trimmed.match(/^Why:\s*(.+)$/i) ||
          trimmed.match(/^Match:\s*(.+)$/i) ||
          trimmed.match(/^Reason:\s*(.+)$/i)
        ) {
          const whyMatch =
            trimmed.match(/^Why:\s*(.+)$/i) ||
            trimmed.match(/^Match:\s*(.+)$/i) ||
            trimmed.match(/^Reason:\s*(.+)$/i);
          currentJob.why = whyMatch[1].trim();
        } else if (trimmed.match(/^Apply:\s*(.+)$/i)) {
          currentJob.website = trimmed.match(/^Apply:\s*(.+)$/i)[1].trim();
        } else if (trimmed.match(/^Website:\s*(.+)$/i)) {
          currentJob.website = trimmed.match(/^Website:\s*(.+)$/i)[1].trim();
        } else if (trimmed.match(/^URL:\s*(.+)$/i)) {
          currentJob.website = trimmed.match(/^URL:\s*(.+)$/i)[1].trim();
        } else if (trimmed.startsWith("http")) {
          currentJob.website = trimmed.trim();
        }
      }
    }

    if (currentJob) jobs.push(currentJob);

    return jobs.filter((job) => job.company && job.role);
  };

  const addProgressStep = (step) => {
    setProgressSteps((prev) => [...prev, step]);
  };

  const handleFileSelect = (e, mode) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage("");

    if (file.type !== "application/pdf") {
      toast.error("Please upload a PDF file only");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error("File size must be less than 10MB");
      e.target.value = "";
      return;
    }

    if (mode === "database") {
      setDatabaseFile(file);
    } else {
      setWebFile(file);
    }
  };

  const handleSubmit = async (e, mode, isRetry = false) => {
    e.preventDefault();

    if (!user) {
      toast.error("Please login with GitHub to find jobs");
      return;
    }

    const file = mode === "database" ? databaseFile : webFile;

    if (!file) {
      toast.error("Please select a resume file");
      return;
    }

    setLoading(true);
    setActiveSearchMode(mode);
    setErrorMessage("");
    setProgressSteps([]);

    try {
      addProgressStep("Uploading resume...");
      const fileUpload = await storage.createFile(BUCKET_ID, ID.unique(), file);

      await new Promise((resolve) => setTimeout(resolve, 500));
      addProgressStep("✓ Resume uploaded successfully");

      await new Promise((resolve) => setTimeout(resolve, 400));
      addProgressStep("Creating job search request...");

      const document = await databases.createDocument(
        DATABASE_ID,
        RESUMES_COLLECTION_ID,
        ID.unique(),
        {
          file_id: fileUpload.$id,
          user_id: user.$id,
          match_results: "",
          match_count: 10,
          is_expanded: false,
          search_mode: mode,
        },
      );

      setCurrentDocumentId(document.$id);

      if (!isRetry) {
        toast.success("Resume uploaded successfully!");
      }

      setShowResults(true);
      setShowLoader(true);
      setAnalyzing(true);
      setLoading(false);

      await new Promise((resolve) => setTimeout(resolve, 400));
      addProgressStep("Analyzing resume with AI...");

      if (mode === "web") {
        await new Promise((resolve) => setTimeout(resolve, 800));
        addProgressStep("Extracting skills and experience...");
      } else {
        await new Promise((resolve) => setTimeout(resolve, 600));
        addProgressStep("Extracting resume details...");
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 180000);

      const startTime = Date.now();

      const response = await fetch("/api/match-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: fileUpload.$id,
          searchMode: mode,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        throw new Error(errorData.error || "Failed to analyze resume");
      }

      // Add progress based on search mode AFTER API call starts
      if (mode === "web") {
        addProgressStep("✓ Resume analyzed");

        setTimeout(() => {
          addProgressStep("Searching web with Exa AI...");
        }, 1000);

        setTimeout(() => {
          addProgressStep("Finding relevant companies...");
        }, 4000);

        setTimeout(() => {
          addProgressStep("Extracting job listings...");
        }, 10000);

        setTimeout(() => {
          addProgressStep("Matching jobs to your profile...");
        }, 18000);
      } else {
        // Database mode: show steps progressively
        addProgressStep("✓ Resume analyzed");

        setTimeout(() => {
          addProgressStep("Fetching jobs from database...");
        }, 800);

        setTimeout(() => {
          addProgressStep("Extracting job requirements...");
        }, 3000);

        setTimeout(() => {
          addProgressStep("Computing match scores...");
        }, 6000);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No response stream available");
      }

      let fullText = "";
      let hasReceivedData = false;
      let lastUpdateTime = Date.now();

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          if (!hasReceivedData || fullText.trim().length < 50) {
            throw new Error("Incomplete response received");
          }

          const parsedResults = parseMatchResults(fullText);

          if (parsedResults.length === 0) {
            throw new Error("No valid job matches found in response");
          }

          addProgressStep("✓ Job matching complete!");
          addProgressStep(
            `Found ${parsedResults.length} matching opportunities`,
          );

          await databases.updateDocument(
            DATABASE_ID,
            RESUMES_COLLECTION_ID,
            document.$id,
            {
              match_results: fullText,
            },
          );

          if (mode === "database") {
            setDatabaseResults(parsedResults);
            setHasMatchedToday(true);
          } else {
            setWebResults(parsedResults);
            setHasWebSearchedToday(true);
          }

          setTimeout(() => {
            setAnalyzing(false);
            setShowLoader(false);
          }, 1000);

          setRetryCount(0);
          toast.success(`Found ${parsedResults.length} matching jobs!`);
          break;
        }

        hasReceivedData = true;
        const chunk = decoder.decode(value, { stream: true });
        fullText += chunk;

        const parsedResults = parseMatchResults(fullText);

        // Update progress when we start getting results
        const currentTime = Date.now();
        if (parsedResults.length > 0 && currentTime - lastUpdateTime > 3000) {
          if (mode === "web") {
            addProgressStep(
              `Processing results... (${parsedResults.length} jobs found so far)`,
            );
          } else {
            addProgressStep(
              `Matching jobs... (${parsedResults.length} matches found)`,
            );
          }
          lastUpdateTime = currentTime;
        }

        if (mode === "database") {
          setDatabaseResults(parsedResults);
        } else {
          setWebResults(parsedResults);
        }
      }
    } catch (error) {
      console.error("Error:", error);

      const errorMsg =
        error.name === "AbortError"
          ? "Request timed out. Please try again."
          : error.message || "Failed to analyze resume";

      setErrorMessage(errorMsg);
      addProgressStep(`✗ Error: ${errorMsg}`);

      if (retryCount < MAX_RETRIES && !isRetry) {
        setRetryCount(retryCount + 1);
        toast.error(
          `${errorMsg} Retrying... (${retryCount + 1}/${MAX_RETRIES})`,
        );
        await new Promise((resolve) => setTimeout(resolve, 2000));
        return handleSubmit(e, mode, true);
      }

      toast.error(errorMsg);
      setAnalyzing(false);
      setLoading(false);
      setShowLoader(false);
    }
  };

  const renderJobTable = (results, mode) => {
    if (results.length === 0 && !analyzing) {
      return (
        <div className="rounded-md border bg-card/40 px-4 py-3 sm:px-5 sm:py-4 text-center">
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            No matching jobs found. Please check back later for new
            opportunities.
          </p>
        </div>
      );
    }

    if (results.length === 0) {
      return null;
    }

    return (
      <>
        <div className="rounded-lg border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Job Title</TableHead>
                <TableHead className="w-24">Score</TableHead>
                <TableHead>Why It Matches</TableHead>
                <TableHead className="w-20">Apply</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.slice(0, 10).map((job, index) => (
                <TableRow key={index}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{job.company}</TableCell>
                  <TableCell>{job.role}</TableCell>
                  <TableCell>{job.score}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {job.why || "Good match"}
                  </TableCell>
                  <TableCell>
                    {job.website && (
                      <a
                        href={job.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <p className="text-xs text-muted-foreground text-center italic pt-4">
          AI-generated results may contain errors. Please verify before
          applying.
        </p>
      </>
    );
  };

  if (loadingCheck) {
    return (
      <div className="max-w-5xl flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isBusy = loading || analyzing || showLoader;

  return (
    <div className="max-w-5xl mx-auto">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="flex justify-center mb-6">
          <TabsList className="grid w-full max-w-xs grid-cols-2">
            <TabsTrigger value="database" disabled={!hasDatabaseJobs || isBusy}>
              <Database className="h-4 w-4" />
              Database
            </TabsTrigger>

            <TabsTrigger value="web" disabled={isBusy}>
              <Globe className="h-4 w-4" />
              Web Search
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="database" className="space-y-6">
          <div className="max-w-3xl mx-auto">
            {!hasDatabaseJobs && (
              <div className="rounded-md border bg-destructive/10 px-4 py-3 mb-4">
                <p className="text-sm text-destructive font-medium">
                  Database search requires at least 10 total jobs. Currently:{" "}
                  {totalJobCount} jobs. Please use Web Search instead.
                </p>
              </div>
            )}

            <div className="rounded-md border bg-muted/40 px-4 py-3 mb-4">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <Database className="h-4 w-4" />
                Database Search
              </h4>
              <p className="text-xs text-muted-foreground mt-1">
                Search {totalJobCount} jobs from {companies.length} companies on
                our platform
              </p>
            </div>

            {!hasMatchedToday && (
              <form
                onSubmit={(e) => handleSubmit(e, "database")}
                className="space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <Label htmlFor="resume-db" className="sr-only">
                      Upload Your Resume
                    </Label>
                    <Input
                      id="resume-db"
                      type="file"
                      accept=".pdf"
                      onChange={(e) => handleFileSelect(e, "database")}
                      required
                      disabled={!hasDatabaseJobs || isBusy}
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={
                      loading || !databaseFile || analyzing || !hasDatabaseJobs
                    }
                    className="sm:w-auto w-full"
                  >
                    {loading && activeSearchMode === "database" ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading...
                      </>
                    ) : analyzing && activeSearchMode === "database" ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      "Search"
                    )}
                  </Button>
                </div>

                <div className="space-y-1">
                  {databaseFile && (
                    <p className="text-xs text-muted-foreground">
                      {databaseFile.name} •{" "}
                      {(databaseFile.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Upload a PDF resume • Max 10MB • Text-based PDFs only
                  </p>
                </div>
              </form>
            )}
          </div>

          {hasMatchedToday && (
            <div className="space-y-4">
              <div className="rounded-md border bg-muted/40 px-4 py-3">
                <p className="text-sm text-muted-foreground">
                  You've searched the database today. Results shown below.
                </p>
              </div>
              {renderJobTable(databaseResults, "database")}
            </div>
          )}

          {showResults &&
            activeSearchMode === "database" &&
            !hasMatchedToday && (
              <div className="space-y-4 mt-8">
                {showLoader && databaseResults.length === 0 && (
                  <AILinearLoader
                    steps={databaseSteps}
                    active={showLoader}
                    onDone={() => setShowLoader(false)}
                  />
                )}
                {databaseResults.length > 0 &&
                  renderJobTable(databaseResults, "database")}
              </div>
            )}
        </TabsContent>

        <TabsContent value="web" className="space-y-6">
          <div className="max-w-3xl mx-auto">
            <div className="rounded-md border bg-muted/40 px-4 py-3 mb-4">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <Globe className="h-4 w-4" />
                Web Search with Exa AI
              </h4>
              <p className="text-xs text-muted-foreground mt-1">
                Search jobs across the internet using AI-powered search • Takes
                1-3 minutes
              </p>
            </div>

            {!hasWebSearchedToday && (
              <form
                onSubmit={(e) => handleSubmit(e, "web")}
                className="space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <Label htmlFor="resume-web" className="sr-only">
                      Upload Your Resume
                    </Label>
                    <Input
                      id="resume-web"
                      type="file"
                      accept=".pdf"
                      onChange={(e) => handleFileSelect(e, "web")}
                      required
                      disabled={isBusy}
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || !webFile || analyzing}
                    className="sm:w-auto w-full"
                  >
                    {loading && activeSearchMode === "web" ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading...
                      </>
                    ) : analyzing && activeSearchMode === "web" ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Searching...
                      </>
                    ) : (
                      "Search"
                    )}
                  </Button>
                </div>
                <div className="space-y-1">
                  {webFile && (
                    <p className="text-xs text-muted-foreground">
                      {webFile.name} • {(webFile.size / 1024 / 1024).toFixed(2)}{" "}
                      MB
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Upload a PDF resume • Max 10MB • Text-based PDFs only
                  </p>
                </div>
              </form>
            )}
          </div>

          {hasWebSearchedToday && (
            <div className="space-y-4">
              <div className="rounded-md border bg-muted/40 px-4 py-3">
                <p className="text-sm text-muted-foreground">
                  You've searched the web today. Results shown below.
                </p>
              </div>
              {renderJobTable(webResults, "web")}
            </div>
          )}

          {showResults &&
            activeSearchMode === "web" &&
            !hasWebSearchedToday && (
              <div className="space-y-4 mt-8">
                {showLoader && webResults.length === 0 && (
                  <AILinearLoader
                    steps={progressSteps}
                    active={showLoader}
                    onDone={() => setShowLoader(false)}
                  />
                )}
                {webResults.length > 0 && renderJobTable(webResults, "web")}
              </div>
            )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
