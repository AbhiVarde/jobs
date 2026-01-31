"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Upload } from "lucide-react";
import {
  storage,
  databases,
  DATABASE_ID,
  RESUMES_COLLECTION_ID,
  BUCKET_ID,
  ID,
} from "@/lib/appwrite";
import { toast } from "sonner";

export default function ResumeUpload() {
  const [loading, setLoading] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);

  const MAX_FILE_SIZE = 10 * 1024 * 1024;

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
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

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

      await databases.createDocument(
        DATABASE_ID,
        RESUMES_COLLECTION_ID,
        ID.unique(),
        {
          file_id: fileUpload.$id,
        },
      );

      toast.success("Resume uploaded successfully");
      setResumeFile(null);
      e.target.reset();
    } catch {
      toast.error("Failed to upload resume. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="resume" className="font-medium">
            Upload Resume (PDF)
          </Label>

          <Input
            id="resume"
            type="file"
            accept=".pdf"
            onChange={handleFileSelect}
            required
          />

          {resumeFile && (
            <p className="text-xs text-muted-foreground">
              Selected: {resumeFile.name} •{" "}
              {(resumeFile.size / 1024 / 1024).toFixed(2)} MB
            </p>
          )}

          <p className="text-xs text-muted-foreground">PDF only • Max 10MB</p>
        </div>

        <Button
          type="submit"
          disabled={loading || !resumeFile}
          className="w-full"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              Upload Resume
            </>
          )}
        </Button>
      </form>
    </div>
  );
}
