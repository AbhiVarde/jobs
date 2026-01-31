"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Loader2, AlertCircle, CheckCircle } from "lucide-react";
import {
  databases,
  storage,
  DATABASE_ID,
  JOBS_COLLECTION_ID,
  BUCKET_ID,
  ID,
} from "@/lib/appwrite";
import { Query } from "appwrite";
import {
  validateJobsMarkdown,
  getValidationMessage,
} from "@/lib/validateJobsMarkdown";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";

export default function AddJobDialog({
  onJobAdded,
  editJob = null,
  open: externalOpen,
  onOpenChange: externalOnOpenChange,
}) {
  const { user, githubUsername, loginWithGithub } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [mdFile, setMdFile] = useState(null);
  const [validationResult, setValidationResult] = useState(null);

  const isEditMode = !!editJob;
  const MAX_FILE_SIZE = 10 * 1024 * 1024;

  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = externalOnOpenChange || setInternalOpen;

  useEffect(() => {
    if (editJob && open) {
      setCompanyName(editJob.company_name);
      setCompanyWebsite(editJob.company_website);
    } else if (!open) {
      setCompanyName("");
      setCompanyWebsite("");
      setMdFile(null);
      setValidationResult(null);
    }
  }, [editJob, open]);

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];

    if (!file) {
      setMdFile(null);
      setValidationResult(null);
      return;
    }

    if (!file.name.endsWith(".md")) {
      toast.error("Please select a .md file");
      setMdFile(null);
      setValidationResult(null);
      e.target.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error("File size must be less than 10MB");
      setMdFile(null);
      setValidationResult(null);
      e.target.value = "";
      return;
    }

    setMdFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target.result;
      const result = validateJobsMarkdown(content);
      setValidationResult(result);
    };
    reader.readAsText(file);
  };

  const countJobsInFile = async (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target.result;
        const matches = content.match(/^##\s+(?!#)/gm);
        resolve(matches ? matches.length : 0);
      };
      reader.readAsText(file);
    });
  };

  const checkDuplicateCompany = async (name, excludeId = null) => {
    try {
      const response = await databases.listDocuments(
        DATABASE_ID,
        JOBS_COLLECTION_ID,
        [Query.equal("company_name", name)],
      );
      const filtered = excludeId
        ? response.documents.filter((doc) => doc.$id !== excludeId)
        : response.documents;
      return filtered.length > 0;
    } catch (error) {
      console.error("Error checking duplicate:", error);
      return false;
    }
  };

  const checkDuplicateWebsite = async (website, excludeId = null) => {
    try {
      const response = await databases.listDocuments(
        DATABASE_ID,
        JOBS_COLLECTION_ID,
        [Query.equal("company_website", website)],
      );
      const filtered = excludeId
        ? response.documents.filter((doc) => doc.$id !== excludeId)
        : response.documents;
      return filtered.length > 0;
    } catch (error) {
      console.error("Error checking duplicate website:", error);
      return false;
    }
  };

  const checkUserAlreadySubmitted = async (userId, excludeId = null) => {
    try {
      const response = await databases.listDocuments(
        DATABASE_ID,
        JOBS_COLLECTION_ID,
        [Query.equal("user_id", userId)],
      );
      const filtered = excludeId
        ? response.documents.filter((doc) => doc.$id !== excludeId)
        : response.documents;
      return filtered.length > 0;
    } catch (error) {
      console.error("Error checking user submission:", error);
      return false;
    }
  };

  const validateFilename = (filename, companyName) => {
    const expectedFilename = `${companyName.toLowerCase().replace(/\s+/g, "-")}-jobs.md`;
    return filename.toLowerCase() === expectedFilename;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!user) {
      toast.error("Please login to submit jobs");
      return;
    }

    if (!mdFile) {
      toast.error("Please select a .md file");
      return;
    }

    if (!validateFilename(mdFile.name, companyName)) {
      const expectedFilename = `${companyName.toLowerCase().replace(/\s+/g, "-")}-jobs.md`;
      toast.error(`Invalid filename. Expected: ${expectedFilename}`);
      return;
    }

    if (!validationResult || !validationResult.isValid) {
      toast.error("Please fix the format errors before submitting");
      return;
    }

    setLoading(true);

    try {
      const excludeId = isEditMode ? editJob.$id : null;

      if (!isEditMode) {
        const hasSubmitted = await checkUserAlreadySubmitted(user.$id);
        if (hasSubmitted) {
          toast.error(
            "You have already submitted a job listing. Each user can only submit once.",
          );
          setLoading(false);
          return;
        }
      }

      const isDuplicateName = await checkDuplicateCompany(
        companyName,
        excludeId,
      );
      if (isDuplicateName) {
        toast.error(
          `${companyName} has already submitted jobs. Each company can only submit once.`,
        );
        setLoading(false);
        return;
      }

      const isDuplicateWebsite = await checkDuplicateWebsite(
        companyWebsite,
        excludeId,
      );
      if (isDuplicateWebsite) {
        toast.error(
          "This company website has already been registered. Each company can only submit once.",
        );
        setLoading(false);
        return;
      }

      const jobCount = await countJobsInFile(mdFile);

      const fileUpload = await storage.createFile(
        BUCKET_ID,
        ID.unique(),
        mdFile,
      );

      if (isEditMode) {
        try {
          await storage.deleteFile(BUCKET_ID, editJob.file_id);
        } catch (error) {
          console.error("Error deleting old file:", error);
        }

        await databases.updateDocument(
          DATABASE_ID,
          JOBS_COLLECTION_ID,
          editJob.$id,
          {
            file_id: fileUpload.$id,
            job_count: jobCount,
          },
        );

        toast.success(
          `Successfully updated ${jobCount} job(s) for ${companyName}!`,
        );
      } else {
        await databases.createDocument(
          DATABASE_ID,
          JOBS_COLLECTION_ID,
          ID.unique(),
          {
            company_name: companyName,
            company_website: companyWebsite,
            file_id: fileUpload.$id,
            job_count: jobCount,
            user_id: user.$id,
            user_name: user.name,
            user_avatar: githubUsername
              ? `https://github.com/${githubUsername}.png`
              : null,
          },
        );

        toast.success(
          `Successfully added ${jobCount} job(s) from ${companyName}!`,
        );
      }

      setCompanyName("");
      setCompanyWebsite("");
      setMdFile(null);
      setValidationResult(null);
      setOpen(false);

      if (onJobAdded) onJobAdded();
    } catch (error) {
      console.error("Error adding/updating job:", error);
      toast.error(
        `Failed to ${isEditMode ? "update" : "add"} job. Please try again.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const validationMessage = validationResult
    ? getValidationMessage(validationResult)
    : null;

  const handleTriggerClick = (e) => {
    if (!user) {
      e.preventDefault();
      toast.error("Please login with GitHub to submit jobs");
      setTimeout(() => {
        loginWithGithub();
      }, 500);
    }
  };

  if (isEditMode) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-150">
          <DialogHeader>
            <DialogTitle>Edit Jobs</DialogTitle>
            <DialogDescription>
              Update your company's jobs.md file
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="company">Company Name</Label>
              <Input id="company" value={companyName} disabled />
            </div>

            <div className="space-y-2">
              <Label htmlFor="website">Company Website</Label>
              <Input id="website" type="url" value={companyWebsite} disabled />
            </div>

            <div className="space-y-2">
              <Label htmlFor="file">Upload new jobs.md file</Label>
              <Input
                id="file"
                type="file"
                accept=".md"
                onChange={handleFileSelect}
                required
              />
              {mdFile && (
                <p className="text-xs text-muted-foreground">
                  Selected: {mdFile.name} (
                  {(mdFile.size / 1024 / 1024).toFixed(2)} MB)
                </p>
              )}
              {companyName && (
                <p className="text-xs text-muted-foreground">
                  Expected filename:{" "}
                  {companyName.toLowerCase().replace(/\s+/g, "-")}-jobs.md (Max
                  10MB)
                </p>
              )}
            </div>

            {validationMessage && (
              <div
                className={`flex items-start gap-2 p-3 rounded-md text-sm ${
                  validationMessage.type === "error"
                    ? "bg-destructive/10 text-destructive"
                    : validationMessage.type === "success"
                      ? "bg-green-500/10 text-green-600"
                      : "bg-yellow-500/10 text-yellow-600"
                }`}
              >
                {validationMessage.type === "error" ? (
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                ) : (
                  <CheckCircle className="h-4 w-4 mt-0.5 shrink-0" />
                )}
                <div className="whitespace-pre-wrap">
                  {validationMessage.message}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading || !validationResult?.isValid}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Update
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="outline" onClick={handleTriggerClick}>
          <Plus className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-150">
        <DialogHeader>
          <DialogTitle>Submit Jobs</DialogTitle>
          <DialogDescription>
            Upload your company's jobs.md file following the standard format
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="company">Company Name</Label>
            <Input
              id="company"
              placeholder="e.g., Exa, Mintlify, Resend"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="website">Company Website</Label>
            <Input
              id="website"
              type="url"
              placeholder="https://exa.ai"
              value={companyWebsite}
              onChange={(e) => setCompanyWebsite(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              Official company website to verify authenticity
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="file">Upload jobs.md file</Label>
            <Input
              id="file"
              type="file"
              accept=".md"
              onChange={handleFileSelect}
              required
            />
            {mdFile && (
              <p className="text-xs text-muted-foreground">
                Selected: {mdFile.name} (
                {(mdFile.size / 1024 / 1024).toFixed(2)} MB)
              </p>
            )}
            {companyName && (
              <p className="text-xs text-muted-foreground">
                Expected filename:{" "}
                {companyName.toLowerCase().replace(/\s+/g, "-")}-jobs.md (Max
                10MB)
              </p>
            )}
          </div>

          {validationMessage && (
            <div
              className={`flex items-start gap-2 p-3 rounded-md text-sm ${
                validationMessage.type === "error"
                  ? "bg-destructive/10 text-destructive"
                  : validationMessage.type === "success"
                    ? "bg-green-500/10 text-green-600"
                    : "bg-yellow-500/10 text-yellow-600"
              }`}
            >
              {validationMessage.type === "error" ? (
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              ) : (
                <CheckCircle className="h-4 w-4 mt-0.5 shrink-0" />
              )}
              <div className="whitespace-pre-wrap">
                {validationMessage.message}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || !validationResult?.isValid}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
