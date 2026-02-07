"use client";

import { useState, useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Search,
  Heart,
  Coffee,
  ChevronRight,
  Trash2,
  RefreshCw,
} from "lucide-react";
import SubmitCompanyDialog from "@/components/dialogs/SubmitCompanyDialog";
import {
  databases,
  DATABASE_ID,
  COMPANIES_COLLECTION_ID,
  Query,
} from "@/lib/appwrite";
import ResumeUpload from "@/components/ResumeUpload";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

function formatLastUpdated(dateString) {
  if (!dateString) return "Never updated";

  const date = new Date(dateString);
  const now = new Date();
  const diffInHours = Math.floor((now - date) / (1000 * 60 * 60));

  if (diffInHours < 1) return "Just now";
  if (diffInHours < 24) return `${diffInHours}h ago`;

  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays === 1) return "Yesterday";
  if (diffInDays < 7) return `${diffInDays}d ago`;

  return date.toLocaleDateString();
}

export default function Home() {
  const { user } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [companyToDelete, setCompanyToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCompanies = async () => {
    try {
      const response = await databases.listDocuments(
        DATABASE_ID,
        COMPANIES_COLLECTION_ID,
        [Query.orderDesc("$createdAt")],
      );
      setCompanies(response.documents);
    } catch (error) {
      console.error("Error fetching companies:", error);
      setCompanies([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanies();
  }, []);

  const handleDeleteClick = (company, e) => {
    e.stopPropagation();
    setCompanyToDelete(company);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!companyToDelete) return;

    setDeleting(true);
    try {
      await databases.deleteDocument(
        DATABASE_ID,
        COMPANIES_COLLECTION_ID,
        companyToDelete.$id,
      );

      toast.success("Company deleted successfully");
      setDeleteDialogOpen(false);
      setCompanyToDelete(null);
      fetchCompanies();
    } catch (error) {
      console.error("Error deleting company:", error);
      toast.error("Failed to delete company");
    } finally {
      setDeleting(false);
    }
  };

  const filteredCompanies = companies.filter((company) =>
    company.company_name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const sortedCompanies = [...filteredCompanies].sort((a, b) => {
    if (user) {
      if (a.user_id === user.$id && b.user_id !== user.$id) return -1;
      if (a.user_id !== user.$id && b.user_id === user.$id) return 1;
    }
    return 0;
  });

  const userHasCompany =
    user && companies.some((company) => company.user_id === user.$id);

  return (
    <>
      <div className="mb-8 flex flex-col items-center gap-4 text-center lg:flex-row lg:items-stretch lg:gap-8 lg:text-left">
        <div className="shrink-0 flex h-full items-center justify-center lg:justify-start">
          <pre
            aria-hidden="true"
            className="
        text-[13px] lg:text-[16px]
        leading-[120%]
        text-black dark:text-white
        select-none
        whitespace-pre
        font-(--font-geist-mono)
        not-italic
        [letter-spacing:0]
        [font-variant-ligatures:none]
        [text-rendering:optimizeSpeed]
        [-webkit-font-smoothing:none]
        [-moz-osx-font-smoothing:unset]
      "
          >
            {`     ██╗ ██████╗ ██████╗ ███████╗
     ██║██╔═══██╗██╔══██╗██╔════╝
     ██║██║   ██║██████╔╝███████╗
██   ██║██║   ██║██╔══██╗╚════██║
╚█████╔╝╚██████╔╝██████╔╝███████║
 ╚════╝  ╚═════╝ ╚═════╝ ╚══════╝`}
          </pre>
          <h1 className="sr-only">Jobs</h1>
        </div>

        <div className="flex h-full flex-col justify-center gap-3">
          <p className="text-sm sm:text-base font-medium text-balance text-muted-foreground text-center lg:text-left">
            Jobs is an AI-powered job matching platform with dual search
            capabilities. Companies submit their careers page URL for automatic
            job extraction, job seekers upload resumes, and intelligent AI finds
            the perfect matches either from our curated database or across the
            entire web using Exa's semantic search.
          </p>

          <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground lg:justify-start">
            <a
              href="https://github.com/sponsors/AbhiVarde"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <Heart className="h-4 w-4" />
              <span>Sponsor</span>
              <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </a>

            <a
              href="https://buymeacoffee.com/abhivarde9h"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <Coffee className="h-4 w-4" />
              <span>Coffee</span>
              <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </a>
          </div>
        </div>
      </div>

      <Tabs defaultValue="companies" className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-2">
          <TabsTrigger value="companies">Companies</TabsTrigger>
          <TabsTrigger value="seekers">Job Seekers</TabsTrigger>
        </TabsList>

        <TabsContent value="companies" className="space-y-6">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search companies..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            {!userHasCompany && (
              <SubmitCompanyDialog onCompanyAdded={fetchCompanies} />
            )}
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">#</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead className="w-32 text-right">Jobs</TableHead>
                  <TableHead className="w-40 text-right">
                    Last Updated
                  </TableHead>
                  {user && (
                    <TableHead className="w-20 text-right">Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={user ? 5 : 4}
                      className="text-center text-muted-foreground"
                    >
                      Loading...
                    </TableCell>
                  </TableRow>
                ) : sortedCompanies.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={user ? 5 : 4}
                      className="text-center text-muted-foreground"
                    >
                      {searchQuery ? "No companies found" : "No companies yet"}
                    </TableCell>
                  </TableRow>
                ) : (
                  sortedCompanies.map((company, index) => {
                    const isOwnCompany = user && company.user_id === user.$id;

                    return (
                      <TableRow
                        key={company.$id}
                        className={`cursor-pointer hover:bg-muted/50 ${
                          isOwnCompany ? "bg-primary/5" : ""
                        }`}
                        onClick={() =>
                          window.open(company.careers_url, "_blank")
                        }
                      >
                        <TableCell className="font-medium">
                          {index + 1}
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {company.company_name}
                            </span>
                            {isOwnCompany && (
                              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                Your listing
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right font-medium tabular-nums">
                          {company.job_count > 0
                            ? company.job_count
                            : "Pending"}
                        </TableCell>

                        <TableCell className="text-right text-sm text-muted-foreground whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <RefreshCw className="h-3 w-3" />
                            <span>
                              {formatLastUpdated(company.last_updated)}
                            </span>
                          </div>
                        </TableCell>

                        {user && (
                          <TableCell className="text-right">
                            {isOwnCompany && (
                              <div
                                className="flex justify-end"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={(e) => handleDeleteClick(company, e)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="seekers" className="space-y-6">
          <ResumeUpload companies={companies} />
        </TabsContent>
      </Tabs>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Company</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold">
                {companyToDelete?.company_name}
              </span>
              ? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
