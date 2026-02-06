"use client";

import { useState } from "react";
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
import { Plus, Loader2 } from "lucide-react";
import {
  databases,
  DATABASE_ID,
  COMPANIES_COLLECTION_ID,
  ID,
} from "@/lib/appwrite";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";

export default function SubmitCompanyDialog({ onCompanyAdded }) {
  const { user, loginWithGithub } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [careersUrl, setCareersUrl] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      toast.loading("Fetching job listings from careers page...", {
        id: "fetch-jobs",
      });

      const fetchResponse = await fetch("/api/fetch-jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          careersUrl: careersUrl,
        }),
      });

      const fetchResult = await fetchResponse.json();

      if (!fetchResponse.ok) {
        console.warn("Failed to fetch job count:", fetchResult);
        toast.warning(
          "Could not fetch job count automatically. Setting to 0.",
          {
            id: "fetch-jobs",
          },
        );
      } else {
        toast.success(
          `Found ${fetchResult.job_count} job${fetchResult.job_count !== 1 ? "s" : ""} (${fetchResult.confidence} confidence)`,
          {
            id: "fetch-jobs",
          },
        );
      }

      const jobCount = fetchResult.job_count || 0;

      await databases.createDocument(
        DATABASE_ID,
        COMPANIES_COLLECTION_ID,
        ID.unique(),
        {
          company_name: companyName,
          careers_url: careersUrl,
          job_count: jobCount,
          user_id: user.$id,
        },
      );

      toast.success(
        `Company submitted successfully with ${jobCount} job${jobCount !== 1 ? "s" : ""}!`,
      );

      setCompanyName("");
      setCareersUrl("");
      setOpen(false);

      if (onCompanyAdded) onCompanyAdded();
    } catch (error) {
      console.error("Error:", error);
      toast.error("Failed to submit company");
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerClick = (e) => {
    if (!user) {
      e.preventDefault();
      toast.error("Please login with GitHub first");
      setTimeout(() => loginWithGithub(), 500);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button onClick={handleTriggerClick}>
          <Plus className="h-4 w-4" />
          Add Your Company
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Submit Your Company</DialogTitle>
          <DialogDescription>
            We'll automatically fetch jobs from your careers page
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="company">Company Name</Label>
            <Input
              id="company"
              placeholder="e.g., Google, Microsoft, Stripe"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="url">Careers Page URL</Label>
            <Input
              id="url"
              type="url"
              placeholder="https://careers.google.com"
              value={careersUrl}
              onChange={(e) => setCareersUrl(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              We'll automatically count the jobs from this page
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? "Fetching Jobs..." : "Submit"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
