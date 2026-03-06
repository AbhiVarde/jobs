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
import { Loader2, ExternalLink, Database, Globe } from "lucide-react";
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

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_RETRIES = 2;

function AILinearLoader({ steps, active }) {
  const [visibleLines, setVisibleLines] = useState([]);
  const [scrollPosition, setScrollPosition] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const containerRef = useRef(null);
  const LINE_HEIGHT = 28;

  useEffect(() => {
    if (!active) {
      setVisibleLines([]);
      setScrollPosition(0);
      setCurrentIndex(0);
    }
  }, [active]);

  useEffect(() => {
    if (!active || currentIndex >= steps.length) return;
    const timer = setTimeout(() => {
      setVisibleLines((prev) => [
        ...prev,
        { text: steps[currentIndex], number: currentIndex + 1 },
      ]);
      if (currentIndex >= 4) setScrollPosition((prev) => prev + LINE_HEIGHT);
      setCurrentIndex((prev) => prev + 1);
    }, 400);
    return () => clearTimeout(timer);
  }, [steps, currentIndex, active]);

  useEffect(() => {
    if (containerRef.current) containerRef.current.scrollTop = scrollPosition;
  }, [scrollPosition]);

  if (!active && visibleLines.length === 0) return null;

  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="relative">
        <div
          ref={containerRef}
          className="font-mono text-xs overflow-hidden w-full h-35 relative rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 scroll-smooth"
        >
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
        <div className="absolute top-0 left-0 right-0 h-8 pointer-events-none rounded-t-lg bg-linear-to-b from-neutral-50 to-transparent dark:from-neutral-950" />
      </div>
    </div>
  );
}

function parseMatchResults(text) {
  if (!text) return [];
  const jobs = [];
  let currentJob = null;

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    const headerMatch = trimmed.match(/^#?\d+[\.\)]\s+(.+?)\s*-\s*(.+)$/);
    if (headerMatch) {
      if (currentJob) jobs.push(currentJob);
      currentJob = {
        company: headerMatch[1].trim(),
        role: headerMatch[2].trim(),
        score: "",
        why: "",
        website: "",
      };
    } else if (currentJob) {
      const scoreMatch = trimmed.match(/^(?:Match\s+)?Score:\s*(.+)$/i);
      const whyMatch = trimmed.match(/^(?:Why|Match|Reason):\s*(.+)$/i);
      const urlMatch = trimmed.match(/^(?:Apply|Website|URL):\s*(.+)$/i);
      if (scoreMatch) currentJob.score = scoreMatch[1].trim();
      else if (whyMatch) currentJob.why = whyMatch[1].trim();
      else if (urlMatch) currentJob.website = urlMatch[1].trim();
      else if (trimmed.startsWith("http")) currentJob.website = trimmed;
    }
  }

  if (currentJob) jobs.push(currentJob);
  return jobs.filter((job) => job.company && job.role);
}

function JobTable({ results, analyzing }) {
  if (results.length === 0 && !analyzing) {
    return (
      <div className="rounded-md border bg-card/40 px-4 py-3 sm:px-5 sm:py-4 text-center">
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          No matching jobs found. Please check back later for new opportunities.
        </p>
      </div>
    );
  }
  if (results.length === 0) return null;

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
        AI-generated results may contain errors. Please verify before applying.
      </p>
    </>
  );
}

export default function ResumeUpload({ companies = [] }) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("database");
  const [activeSearchMode, setActiveSearchMode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [showLoader, setShowLoader] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [loadingCheck, setLoadingCheck] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [progressSteps, setProgressSteps] = useState([]);
  const [totalJobCount, setTotalJobCount] = useState(0);
  const [hasDatabaseJobs, setHasDatabaseJobs] = useState(false);
  const [databaseFile, setDatabaseFile] = useState(null);
  const [webFile, setWebFile] = useState(null);
  const [databaseResults, setDatabaseResults] = useState([]);
  const [webResults, setWebResults] = useState([]);
  const [hasMatchedToday, setHasMatchedToday] = useState(false);
  const [hasWebSearchedToday, setHasWebSearchedToday] = useState(false);

  const isBusy = loading || analyzing || showLoader;

  useEffect(() => {
    const checkDatabaseJobs = async () => {
      try {
        const response = await databases.listDocuments(
          DATABASE_ID,
          COMPANIES_COLLECTION_ID,
        );
        const total = response.documents.reduce(
          (sum, c) => sum + (c.job_count || 0),
          0,
        );
        setTotalJobCount(total);
        const hasEnough = total >= 10;
        setHasDatabaseJobs(hasEnough);
        if (!hasEnough) setActiveTab("web");
      } catch {
        setTotalJobCount(0);
        setHasDatabaseJobs(false);
        setActiveTab("web");
      }
    };
    checkDatabaseJobs();
  }, [companies]);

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
        const dbMatch = response.documents.find(
          (d) => d.search_mode === "database",
        );
        const webMatch = response.documents.find(
          (d) => d.search_mode === "web",
        );
        if (dbMatch) {
          setHasMatchedToday(true);
          setDatabaseResults(parseMatchResults(dbMatch.match_results));
        }
        if (webMatch) {
          setHasWebSearchedToday(true);
          setWebResults(parseMatchResults(webMatch.match_results));
        }
        if (dbMatch || webMatch) setShowResults(true);
      } catch (error) {
        console.error("Error checking today match:", error);
      } finally {
        setLoadingCheck(false);
      }
    };
    checkTodayMatch();
  }, [user]);

  const addStep = (step) => setProgressSteps((prev) => [...prev, step]);

  const handleFileSelect = (e, mode) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    if (mode === "database") setDatabaseFile(file);
    else setWebFile(file);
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
    if (!isRetry) setProgressSteps([]);

    try {
      addStep("Uploading resume...");
      const fileUpload = await storage.createFile(BUCKET_ID, ID.unique(), file);
      addStep("✓ Resume uploaded successfully");
      addStep("Creating job search request...");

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

      if (!isRetry) toast.success("Resume uploaded successfully!");
      setShowResults(true);
      setShowLoader(true);
      setAnalyzing(true);
      setLoading(false);

      addStep("Analyzing resume with AI...");
      addStep(
        mode === "web"
          ? "Extracting skills and experience..."
          : "Extracting resume details...",
      );

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 180000);

      const response = await fetch("/api/match-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: fileUpload.$id, searchMode: mode }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        throw new Error(errorData.error || "Failed to analyze resume");
      }

      // Schedule progress messages
      addStep("✓ Resume analyzed");
      const progressMessages =
        mode === "web"
          ? [
              [1000, "Searching web with Exa AI..."],
              [4000, "Finding relevant companies..."],
              [10000, "Extracting job listings..."],
              [18000, "Matching jobs to your profile..."],
            ]
          : [
              [800, "Fetching jobs from database..."],
              [3000, "Extracting job requirements..."],
              [6000, "Computing match scores..."],
            ];

      const timers = progressMessages.map(([delay, msg]) =>
        setTimeout(() => addStep(msg), delay),
      );

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("No response stream available");

      let fullText = "";
      let hasReceivedData = false;
      let lastUpdateTime = Date.now();

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          timers.forEach(clearTimeout);
          if (!hasReceivedData || fullText.trim().length < 50)
            throw new Error("Incomplete response received");

          const parsed = parseMatchResults(fullText);
          if (parsed.length === 0)
            throw new Error("No valid job matches found in response");

          addStep("✓ Job matching complete!");
          addStep(`Found ${parsed.length} matching opportunities`);

          await databases.updateDocument(
            DATABASE_ID,
            RESUMES_COLLECTION_ID,
            document.$id,
            { match_results: fullText },
          );

          if (mode === "database") {
            setDatabaseResults(parsed);
            setHasMatchedToday(true);
          } else {
            setWebResults(parsed);
            setHasWebSearchedToday(true);
          }

          setLoading(false);
          setAnalyzing(false);
          setShowLoader(false);
          setRetryCount(0);
          toast.success(`Found ${parsed.length} matching jobs!`);
          break;
        }

        hasReceivedData = true;
        fullText += decoder.decode(value, { stream: true });

        const parsed = parseMatchResults(fullText);
        const now = Date.now();
        if (parsed.length > 0 && now - lastUpdateTime > 3000) {
          addStep(
            mode === "web"
              ? `Processing results... (${parsed.length} jobs found so far)`
              : `Matching jobs... (${parsed.length} matches found)`,
          );
          lastUpdateTime = now;
        }

        if (mode === "database") setDatabaseResults(parsed);
        else setWebResults(parsed);
      }
    } catch (error) {
      console.error("Error:", error);
      const errorMsg =
        error.name === "AbortError"
          ? "Request timed out. Please try again."
          : error.message || "Failed to analyze resume";
      addStep(`✗ Error: ${errorMsg}`);

      if (retryCount < MAX_RETRIES && !isRetry) {
        setRetryCount((c) => c + 1);
        toast.error(
          `${errorMsg} Retrying... (${retryCount + 1}/${MAX_RETRIES})`,
        );
        await new Promise((r) => setTimeout(r, 2000));
        return handleSubmit(e, mode, true);
      }

      toast.error(errorMsg);
      setLoading(false);
      setAnalyzing(false);
      setShowLoader(false);
    }
  };

  if (loadingCheck) {
    return (
      <div className="max-w-5xl flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const renderTabContent = (mode) => {
    const isDatabase = mode === "database";
    const hasSearchedToday = isDatabase ? hasMatchedToday : hasWebSearchedToday;
    const results = isDatabase ? databaseResults : webResults;
    const file = isDatabase ? databaseFile : webFile;
    const isActiveMode = activeSearchMode === mode;

    return (
      <div className="space-y-6">
        <div className="max-w-3xl mx-auto">
          {isDatabase && !hasDatabaseJobs && (
            <div className="rounded-md border bg-destructive/10 px-4 py-3 mb-4">
              <p className="text-sm text-destructive font-medium">
                Database search requires at least 10 total jobs. Currently:{" "}
                {totalJobCount} jobs. Please use Web Search instead.
              </p>
            </div>
          )}

          <div className="rounded-md border bg-muted/40 px-4 py-3 mb-4">
            <h4 className="text-sm font-medium flex items-center gap-2">
              {isDatabase ? (
                <Database className="h-4 w-4" />
              ) : (
                <Globe className="h-4 w-4" />
              )}
              {isDatabase ? "Database Search" : "Web Search with Exa AI"}
            </h4>
            <p className="text-xs text-muted-foreground mt-1">
              {isDatabase
                ? `Search ${totalJobCount} jobs from ${companies.length} companies on our platform`
                : "Search jobs across the internet using AI-powered search • Takes 1-3 minutes"}
            </p>
          </div>

          {!hasSearchedToday && (
            <form onSubmit={(e) => handleSubmit(e, mode)} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1">
                  <Label htmlFor={`resume-${mode}`} className="sr-only">
                    Upload Your Resume
                  </Label>
                  <Input
                    id={`resume-${mode}`}
                    type="file"
                    accept=".pdf"
                    onChange={(e) => handleFileSelect(e, mode)}
                    required
                    disabled={isBusy || (isDatabase && !hasDatabaseJobs)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={
                    loading ||
                    !file ||
                    analyzing ||
                    (isDatabase && !hasDatabaseJobs)
                  }
                  className="sm:w-auto w-full"
                >
                  {loading && isActiveMode ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Uploading...
                    </>
                  ) : analyzing && isActiveMode ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />{" "}
                      {isDatabase ? "Analyzing..." : "Searching..."}
                    </>
                  ) : (
                    "Search"
                  )}
                </Button>
              </div>
              <div className="space-y-1">
                {file && (
                  <p className="text-xs text-muted-foreground">
                    {file.name} • {(file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Upload a PDF resume • Max 10MB • Text-based PDFs only
                </p>
              </div>
            </form>
          )}
        </div>

        {hasSearchedToday && (
          <div className="space-y-4">
            <div className="rounded-md border bg-muted/40 px-4 py-3">
              <p className="text-sm text-muted-foreground">
                You've searched {isDatabase ? "the database" : "the web"} today.
                Results shown below.
              </p>
            </div>
            <JobTable results={results} analyzing={false} />
          </div>
        )}

        {showResults && isActiveMode && !hasSearchedToday && (
          <div className="space-y-4 mt-8">
            {showLoader && results.length === 0 && (
              <AILinearLoader steps={progressSteps} active={showLoader} />
            )}
            {results.length > 0 && (
              <JobTable results={results} analyzing={analyzing} />
            )}
          </div>
        )}
      </div>
    );
  };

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
        <TabsContent value="database">
          {renderTabContent("database")}
        </TabsContent>
        <TabsContent value="web">{renderTabContent("web")}</TabsContent>
      </Tabs>
    </div>
  );
}
