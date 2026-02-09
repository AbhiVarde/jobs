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

function AILinearLoader({ steps, active, onDone }) {
  const [visibleLines, setVisibleLines] = useState([]);
  const [scrollPosition, setScrollPosition] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const codeContainerRef = useRef(null);
  const lineHeight = 28;

  useEffect(() => {
    if (!active) {
      setVisibleLines([]);
      setScrollPosition(0);
      setCurrentIndex(0);
      return;
    }

    if (currentIndex === 0) {
      setVisibleLines([{ text: steps[0], number: 1 }]);
      setCurrentIndex(1);
    }
  }, [active, steps, currentIndex]);

  useEffect(() => {
    if (!active || currentIndex >= steps.length) return;

    const timer = setTimeout(() => {
      setVisibleLines((prev) => [
        ...prev,
        { text: steps[currentIndex], number: currentIndex + 1 },
      ]);

      if (currentIndex >= 4) {
        setScrollPosition((prev) => prev + lineHeight);
      }

      setCurrentIndex((prev) => prev + 1);

      if (currentIndex === steps.length - 1) {
        setTimeout(() => {
          if (onDone) onDone();
        }, 500);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [active, currentIndex, steps, onDone]);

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
            {visibleLines.map((line) => (
              <div
                key={`${line.number}-${line.text}`}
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
  const [currentFileId, setCurrentFileId] = useState(null);
  const [databaseShowingCount, setDatabaseShowingCount] = useState(3);
  const [webShowingCount, setWebShowingCount] = useState(3);
  const [expandLoading, setExpandLoading] = useState(false);
  const [activeSearchMode, setActiveSearchMode] = useState("web");
  const [activeTab, setActiveTab] = useState("web");
  const [cachedWebJobs, setCachedWebJobs] = useState(null);
  const [cachedResumeData, setCachedResumeData] = useState(null);
  const MAX_FILE_SIZE = 10 * 1024 * 1024;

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

  const webSteps = [
    "Initializing AI analysis...",
    "Extracting resume content...",
    "Identifying skills and experience...",
    "Searching web with Exa AI...",
    "Fetching job listings from web...",
    "Computing match scores...",
    "Ranking opportunities...",
    "✓ Web search complete!",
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
          const count = databaseMatch.is_expanded
            ? 10
            : databaseMatch.match_count || 3;
          setDatabaseShowingCount(count);
        }

        if (webMatch) {
          setHasWebSearchedToday(true);
          const parsedResults = parseMatchResults(webMatch.match_results || "");
          setWebResults(parsedResults);
          const count = webMatch.is_expanded ? 10 : webMatch.match_count || 3;
          setWebShowingCount(count);
        }

        if (databaseMatch || webMatch) {
          setShowResults(true);
          setCurrentDocumentId(response.documents[0].$id);
          setCurrentFileId(response.documents[0].file_id);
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
          trimmed.match(/^Match:\s*(.+)$/i)
        ) {
          const whyMatch =
            trimmed.match(/^Why:\s*(.+)$/i) ||
            trimmed.match(/^Match:\s*(.+)$/i);
          currentJob.why = whyMatch[1].trim();
        } else if (trimmed.match(/^Apply:\s*(.+)$/i)) {
          currentJob.website = trimmed.match(/^Apply:\s*(.+)$/i)[1].trim();
        } else if (trimmed.match(/^Website:\s*(.+)$/i)) {
          currentJob.website = trimmed.match(/^Website:\s*(.+)$/i)[1].trim();
        } else if (trimmed.startsWith("http")) {
          currentJob.website = trimmed.trim();
        }
      }
    }

    if (currentJob) jobs.push(currentJob);
    return jobs;
  };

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

    if (mode === "database") {
      setDatabaseFile(file);
    } else {
      setWebFile(file);
    }
  };

  const handleSubmit = async (e, mode) => {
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

    try {
      const fileUpload = await storage.createFile(BUCKET_ID, ID.unique(), file);

      const document = await databases.createDocument(
        DATABASE_ID,
        RESUMES_COLLECTION_ID,
        ID.unique(),
        {
          file_id: fileUpload.$id,
          user_id: user.$id,
          match_results: "",
          match_count: 3,
          is_expanded: false,
          search_mode: mode,
        },
      );

      setCurrentDocumentId(document.$id);
      setCurrentFileId(fileUpload.$id);

      toast.success("Resume uploaded successfully!");
      setShowResults(true);
      setShowLoader(true);
      setAnalyzing(true);
      setLoading(false);

      const response = await fetch("/api/match-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: fileUpload.$id,
          matchCount: 3,
          searchMode: mode,
        }),
      });

      const resumeDataHeader = response.headers.get("X-Resume-Data");
      if (resumeDataHeader) {
        const decodedData = Buffer.from(resumeDataHeader, "base64").toString();
        setCachedResumeData(JSON.parse(decodedData));
      }

      if (mode === "web") {
        const cachedJobs = response.headers.get("X-Cached-Jobs");
        if (cachedJobs) {
          const decodedJobs = Buffer.from(cachedJobs, "base64").toString();
          setCachedWebJobs(JSON.parse(decodedJobs));
        }
      }

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to analyze resume");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        let fullText = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            const parsedResults = parseMatchResults(fullText);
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

            setAnalyzing(false);
            setShowLoader(false);
            break;
          }
          const chunk = decoder.decode(value, { stream: true });
          fullText += chunk;
          const parsedResults = parseMatchResults(fullText);

          if (mode === "database") {
            setDatabaseResults(parsedResults);
          } else {
            setWebResults(parsedResults);
          }
        }
      }
    } catch (error) {
      console.error("Error:", error);
      toast.error(error.message || "Failed to analyze resume");
      setAnalyzing(false);
      setLoading(false);
      setShowLoader(false);
    }
  };

  const handleSeeMore = async (mode) => {
    if (!currentFileId || !currentDocumentId) return;

    setExpandLoading(true);

    const currentShowingCount =
      mode === "database" ? databaseShowingCount : webShowingCount;
    const nextStart = currentShowingCount;

    try {
      const response = await fetch("/api/match-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: currentFileId,
          matchCount: 10,
          searchMode: mode,
          startFrom: nextStart,
          cachedWebJobs: mode === "web" ? cachedWebJobs : undefined,
          cachedResumeData: cachedResumeData,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to load more matches");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        let fullText = "";
        setAnalyzing(true);

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            const parsedResults = parseMatchResults(fullText);

            await databases.updateDocument(
              DATABASE_ID,
              RESUMES_COLLECTION_ID,
              currentDocumentId,
              {
                match_results: fullText,
                match_count: 10,
                is_expanded: true,
              },
            );

            if (mode === "database") {
              setDatabaseResults(parsedResults);
              setDatabaseShowingCount(10);
            } else {
              setWebResults(parsedResults);
              setWebShowingCount(10);
            }

            setAnalyzing(false);
            break;
          }
          const chunk = decoder.decode(value, { stream: true });
          fullText += chunk;
          const parsedResults = parseMatchResults(fullText);

          if (mode === "database") {
            setDatabaseResults(parsedResults);
          } else {
            setWebResults(parsedResults);
          }
        }
      }

      toast.success("Loaded additional matches!");
    } catch (error) {
      console.error("Error:", error);
      toast.error("Failed to load more matches");
    } finally {
      setExpandLoading(false);
    }
  };

  const renderJobTable = (results, showingCount, mode) => {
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

    const canExpand = showingCount < 10 && results.length > showingCount;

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
              {results.slice(0, showingCount).map((job, index) => (
                <TableRow key={index}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{job.company}</TableCell>
                  <TableCell>{job.role}</TableCell>
                  <TableCell>{job.score}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {job.why}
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

        {canExpand && !analyzing && (
          <div className="flex justify-center pt-4">
            <Button
              onClick={() => handleSeeMore(mode)}
              variant="outline"
              disabled={expandLoading}
            >
              {expandLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading more...
                </>
              ) : (
                "See More"
              )}
            </Button>
          </div>
        )}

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
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  const isBusy = loading || analyzing || showLoader || expandLoading;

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
                      disabled={!hasDatabaseJobs}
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
                    Upload a PDF resume • Max 10MB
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
              {renderJobTable(
                databaseResults,
                databaseShowingCount,
                "database",
              )}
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
                  renderJobTable(
                    databaseResults,
                    databaseShowingCount,
                    "database",
                  )}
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
                Search jobs across the internet using AI-powered search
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
                    Upload a PDF resume • Max 10MB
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
              {renderJobTable(webResults, webShowingCount, "web")}
            </div>
          )}

          {showResults &&
            activeSearchMode === "web" &&
            !hasWebSearchedToday && (
              <div className="space-y-4 mt-8">
                {showLoader && webResults.length === 0 && (
                  <AILinearLoader
                    steps={webSteps}
                    active={showLoader}
                    onDone={() => setShowLoader(false)}
                  />
                )}
                {webResults.length > 0 &&
                  renderJobTable(webResults, webShowingCount, "web")}
              </div>
            )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
