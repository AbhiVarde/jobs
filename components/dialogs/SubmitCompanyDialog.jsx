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
  COMPANIES_FUNCTION_ID,
  ID,
  functions,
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

    let tempCompanyId = null;

    try {
      const newCompany = await databases.createDocument(
        DATABASE_ID,
        COMPANIES_COLLECTION_ID,
        ID.unique(),
        {
          company_name: companyName,
          careers_url: careersUrl,
          job_count: 0,
          user_id: user.$id,
        },
      );

      tempCompanyId = newCompany.$id;
      toast.success("Analyzing careers page...");

      try {
        const execution = await functions.createExecution(
          COMPANIES_FUNCTION_ID,
          JSON.stringify({
            company_id: newCompany.$id,
            company_name: companyName,
            careers_url: careersUrl,
          }),
          false,
        );

        const executionId = execution.$id;

        let attempts = 0;
        const maxAttempts = 30;

        const checkExecution = async () => {
          try {
            const result = await functions.getExecution(
              COMPANIES_FUNCTION_ID,
              executionId,
            );

            if (result.status === "completed") {
              await new Promise((resolve) => setTimeout(resolve, 1000));

              const updatedCompany = await databases.getDocument(
                DATABASE_ID,
                COMPANIES_COLLECTION_ID,
                tempCompanyId,
              );

              const jobCount = updatedCompany.job_count || 0;

              if (jobCount === 0) {
                await databases.deleteDocument(
                  DATABASE_ID,
                  COMPANIES_COLLECTION_ID,
                  tempCompanyId,
                );

                toast.error(
                  "We couldn't find any job postings at this URL. Please verify the careers page link or try a different URL.",
                  { duration: 5000 },
                );

                setCompanyName("");
                setCareersUrl("");
                setOpen(false);
                return true;
              }

              toast.success(
                `Successfully added ${companyName} with ${jobCount} job${jobCount !== 1 ? "s" : ""}!`,
              );
              if (onCompanyAdded) onCompanyAdded();
              setCompanyName("");
              setCareersUrl("");
              setOpen(false);
              return true;
            } else if (result.status === "failed") {
              await databases.deleteDocument(
                DATABASE_ID,
                COMPANIES_COLLECTION_ID,
                tempCompanyId,
              );

              toast.error(
                "Unable to process this careers page. Please check the URL and try again.",
                { duration: 5000 },
              );

              setCompanyName("");
              setCareersUrl("");
              setOpen(false);
              return true;
            } else if (attempts >= maxAttempts) {
              await databases.deleteDocument(
                DATABASE_ID,
                COMPANIES_COLLECTION_ID,
                tempCompanyId,
              );

              toast.error(
                "Request timed out. Please try again with a different careers page URL.",
                { duration: 5000 },
              );

              setCompanyName("");
              setCareersUrl("");
              setOpen(false);
              return true;
            }

            attempts++;
            await new Promise((resolve) => setTimeout(resolve, 2000));
            return await checkExecution();
          } catch (error) {
            console.error("Error checking execution:", error);

            if (tempCompanyId) {
              try {
                await databases.deleteDocument(
                  DATABASE_ID,
                  COMPANIES_COLLECTION_ID,
                  tempCompanyId,
                );
              } catch (deleteError) {
                console.error("Error deleting company:", deleteError);
              }
            }

            toast.error(
              "An error occurred while processing your request. Please try again.",
              { duration: 5000 },
            );

            setCompanyName("");
            setCareersUrl("");
            setOpen(false);
            return true;
          }
        };

        await checkExecution();
      } catch (funcError) {
        console.error("Function execution error:", funcError);

        if (tempCompanyId) {
          try {
            await databases.deleteDocument(
              DATABASE_ID,
              COMPANIES_COLLECTION_ID,
              tempCompanyId,
            );
          } catch (deleteError) {
            console.error("Error deleting company:", deleteError);
          }
        }

        toast.error(
          "Unable to connect to the careers page. Please verify the URL and try again.",
          { duration: 5000 },
        );

        setCompanyName("");
        setCareersUrl("");
        setOpen(false);
      }
    } catch (error) {
      console.error("Error:", error);

      if (tempCompanyId) {
        try {
          await databases.deleteDocument(
            DATABASE_ID,
            COMPANIES_COLLECTION_ID,
            tempCompanyId,
          );
        } catch (deleteError) {
          console.error("Error deleting company:", deleteError);
        }
      }

      toast.error("Failed to submit company. Please try again.", {
        duration: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (isOpen) => {
    if (isOpen && !user) {
      toast.error("Please login with GitHub first");
      setTimeout(() => loginWithGithub(), 500);
      return;
    }
    setOpen(isOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="icon" variant="outline">
          <Plus className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Submit Your Company</DialogTitle>
          <DialogDescription>
            We'll fetch jobs immediately and auto-update every 12 hours
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="company">Company Name</Label>
            <Input
              id="company"
              placeholder="e.g., Raycast, Linear, Clerk, etc."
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
              placeholder="e.g., company.com/careers"
              value={careersUrl}
              onChange={(e) => setCareersUrl(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              Jobs will be fetched now and auto-updated every 12 hours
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
              {loading ? "Processing..." : "Submit"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
