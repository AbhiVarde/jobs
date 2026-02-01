"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, ExternalLink } from "lucide-react";
import {
  storage,
  databases,
  DATABASE_ID,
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
    <div className="w-full">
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

export default function ResumeUpload() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [matchResults, setMatchResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [showLoader, setShowLoader] = useState(false);
  const [hasMatchedToday, setHasMatchedToday] = useState(false);
  const [loadingCheck, setLoadingCheck] = useState(true);
  const [currentDocumentId, setCurrentDocumentId] = useState(null);
  const [currentFileId, setCurrentFileId] = useState(null);
  const [showingCount, setShowingCount] = useState(3);
  const [expandLoading, setExpandLoading] = useState(false);

  const MAX_FILE_SIZE = 10 * 1024 * 1024;

  const analysisSteps = [
    "Initializing AI analysis...",
    "Extracting resume content...",
    "Parsing skills and experience...",
    "Searching job database...",
    "Computing match scores...",
    "Ranking opportunities...",
    "✓ Analysis complete!",
  ];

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
            Query.limit(1),
          ],
        );

        if (response.documents.length > 0) {
          const latestMatch = response.documents[0];
          setHasMatchedToday(true);
          const parsedResults = parseMatchResults(
            latestMatch.match_results || "",
          );
          setMatchResults(parsedResults);
          setShowResults(true);
          setCurrentDocumentId(latestMatch.$id);
          setCurrentFileId(latestMatch.file_id);
          setShowingCount(latestMatch.match_count || 3);
        }
      } catch (error) {
        console.error("Error checking today match:", error);
        toast.error("Failed to load previous matches");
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
        } else if (trimmed.match(/^Why:\s*(.+)$/i)) {
          const whyMatch = trimmed.match(/^Why:\s*(.+)$/i);
          currentJob.why = whyMatch[1].trim();
        } else if (trimmed.match(/^Website:\s*(.+)$/i)) {
          const websiteMatch = trimmed.match(/^Website:\s*(.+)$/i);
          currentJob.website = websiteMatch[1].trim();
        } else if (trimmed.startsWith("http")) {
          currentJob.website = trimmed;
        }
      }
    }

    if (currentJob) jobs.push(currentJob);
    return jobs;
  };

  const handleFileSelect = (e) => {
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

    setResumeFile(file);
    setShowResults(false);
    setMatchResults([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!user) {
      toast.error("Please login with GitHub to find jobs");
      return;
    }

    if (!resumeFile) {
      toast.error("Please select a resume file");
      return;
    }

    setLoading(true);

    try {
      const fileUpload = await storage.createFile(
        BUCKET_ID,
        ID.unique(),
        resumeFile,
      );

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
        },
      );

      setCurrentDocumentId(document.$id);
      setCurrentFileId(fileUpload.$id);

      toast.success("Resume uploaded successfully!");
      setShowResults(true);
      setShowLoader(true);
      setAnalyzing(true);
      setMatchResults([]);
      setLoading(false);

      const response = await fetch("/api/match-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: fileUpload.$id, matchCount: 3 }),
      });

      if (!response.ok) {
        throw new Error("Failed to analyze resume");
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
            setMatchResults(parsedResults);
            setAnalyzing(false);
            setHasMatchedToday(true);
            break;
          }
          const chunk = decoder.decode(value, { stream: true });
          fullText += chunk;
          const parsedResults = parseMatchResults(fullText);
          setMatchResults(parsedResults);
        }
      }
    } catch (error) {
      console.error("Error:", error);
      toast.error("Failed to analyze resume");
      setAnalyzing(false);
      setLoading(false);
      setShowLoader(false);
    }
  };

  const handleSeeMore = async () => {
    if (!currentFileId || !currentDocumentId) return;

    setExpandLoading(true);

    try {
      const response = await fetch("/api/match-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: currentFileId, matchCount: 10 }),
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
            setMatchResults(parsedResults);
            setShowingCount(10);
            setAnalyzing(false);
            break;
          }
          const chunk = decoder.decode(value, { stream: true });
          fullText += chunk;
          const parsedResults = parseMatchResults(fullText);
          setMatchResults(parsedResults);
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

  if (loadingCheck) {
    return (
      <div className="max-w-5xl flex items-center justify-center py-12">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  if (hasMatchedToday && !user) {
    return null;
  }

  if (hasMatchedToday) {
    return (
      <div className="max-w-5xl">
        <div className="mb-4 rounded-md border bg-muted/40 px-4 py-3 sm:px-5 sm:py-4">
          <h3 className="text-sm font-medium text-foreground">
            Today’s Job Matches
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            You’ve already analyzed your resume today. Come back tomorrow to
            check fresh job listings.
          </p>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-medium">Job Matches</h3>

          {matchResults.length === 0 ? (
            <div className="rounded-md border bg-card/40 px-4 py-3 sm:px-5 sm:py-4 text-center">
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                No matching jobs found. Please check back later for new
                opportunities.
              </p>
            </div>
          ) : (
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
                    {matchResults.slice(0, showingCount).map((job, index) => (
                      <TableRow key={index}>
                        <TableCell className="font-medium">
                          {index + 1}
                        </TableCell>
                        <TableCell className="font-medium">
                          {job.company}
                        </TableCell>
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
              {!analyzing && showingCount < 10 && matchResults.length >= 3 && (
                <div className="flex justify-center pt-4">
                  <Button
                    onClick={handleSeeMore}
                    variant="outline"
                    disabled={expandLoading}
                  >
                    {expandLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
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
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl">
      <form onSubmit={handleSubmit} className="w-full space-y-6">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="resume" className="text-base font-medium">
              Upload Your Resume
            </Label>
            <p className="text-sm text-muted-foreground">
              Upload your resume to find matching job opportunities
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <Input
              id="resume"
              type="file"
              accept=".pdf"
              onChange={handleFileSelect}
              required
              className="flex-1 min-w-0"
            />

            <Button
              type="submit"
              disabled={loading || !resumeFile || analyzing}
              className="w-full sm:w-auto shrink-0 flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {loading || analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {loading ? "Uploading..." : "Analyzing..."}
                </>
              ) : (
                "Find Jobs"
              )}
            </Button>
          </div>

          <div className="space-y-0.5">
            {resumeFile ? (
              <p className="text-xs text-muted-foreground truncate">
                {resumeFile.name} • {(resumeFile.size / 1024 / 1024).toFixed(2)}{" "}
                MB
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Upload a PDF resume • Max 10MB
              </p>
            )}
          </div>
        </div>
      </form>

      {showResults && (
        <div className="mt-8 space-y-4">
          <h3 className="text-lg font-medium">Job Matches</h3>

          {showLoader && matchResults.length === 0 && (
            <AILinearLoader
              steps={analysisSteps}
              active={showLoader}
              onDone={() => setShowLoader(false)}
            />
          )}

          {matchResults.length === 0 && !analyzing && !showLoader && (
            <div className="rounded-lg border bg-card p-8 text-center">
              <p className="text-muted-foreground">
                No matching jobs found. Please try again later when new
                positions are available.
              </p>
            </div>
          )}

          {matchResults.length > 0 && (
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
                    {matchResults.slice(0, showingCount).map((job, index) => (
                      <TableRow key={index}>
                        <TableCell className="font-medium">
                          {index + 1}
                        </TableCell>
                        <TableCell className="font-medium">
                          {job.company}
                        </TableCell>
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
              {!analyzing && showingCount < 10 && matchResults.length >= 3 && (
                <div className="flex justify-center pt-4">
                  <Button
                    onClick={handleSeeMore}
                    variant="outline"
                    disabled={expandLoading}
                  >
                    {expandLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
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
          )}
        </div>
      )}
    </div>
  );
}
