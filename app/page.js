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
import { Search, Pencil, Trash2 } from "lucide-react";
import AddJobDialog from "@/components/dialogs/AddJobDialog";
import {
  databases,
  storage,
  DATABASE_ID,
  JOBS_COLLECTION_ID,
  BUCKET_ID,
} from "@/lib/appwrite";
import Navbar from "@/components/navbar";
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

export default function Home() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [jobToDelete, setJobToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [jobToEdit, setJobToEdit] = useState(null);

  const fetchJobs = async () => {
    try {
      const response = await databases.listDocuments(
        DATABASE_ID,
        JOBS_COLLECTION_ID,
      );
      setJobs(response.documents);
    } catch (error) {
      console.error("Error fetching jobs:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  const handleEditClick = (job, e) => {
    e.stopPropagation();
    setJobToEdit(job);
    setEditDialogOpen(true);
  };

  const handleDeleteClick = (job, e) => {
    e.stopPropagation();
    setJobToDelete(job);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!jobToDelete) return;

    setDeleting(true);
    try {
      await storage.deleteFile(BUCKET_ID, jobToDelete.file_id);
      await databases.deleteDocument(
        DATABASE_ID,
        JOBS_COLLECTION_ID,
        jobToDelete.$id,
      );

      toast.success("Job listing deleted successfully");
      setDeleteDialogOpen(false);
      setJobToDelete(null);
      fetchJobs();
    } catch (error) {
      console.error("Error deleting job:", error);
      toast.error("Failed to delete job listing");
    } finally {
      setDeleting(false);
    }
  };

  const handleEditComplete = () => {
    setEditDialogOpen(false);
    setJobToEdit(null);
    fetchJobs();
  };

  const filteredJobs = jobs.filter((job) =>
    job.company_name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    if (user) {
      if (a.user_id === user.$id && b.user_id !== user.$id) return -1;
      if (a.user_id !== user.$id && b.user_id === user.$id) return 1;
    }
    return 0;
  });

  const userHasListing = user && jobs.some((job) => job.user_id === user.$id);

  return (
    <>
      <Navbar />
      <div className="min-h-screen max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12">
        <div className="mb-8 flex flex-col items-center gap-4 text-center lg:flex-row lg:items-start lg:gap-8 lg:text-left">
          <div className="shrink-0 flex justify-center lg:justify-start">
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
          <p className="text-sm sm:text-base font-medium text-balance text-muted-foreground text-center lg:text-left">
            An AI-powered job board with dual search capabilities. Companies
            post their openings, job seekers upload resumes, and AI finds the
            perfect matches. Search our curated database for quality
            opportunities or explore thousands of jobs across the web using
            Exa's intelligent semantic search.
          </p>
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
              {!userHasListing && <AddJobDialog onJobAdded={fetchJobs} />}
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">#</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead className="text-right">Jobs</TableHead>
                    {user && (
                      <TableHead className="w-24 text-right">Actions</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell
                        colSpan={user ? 4 : 3}
                        className="text-center text-muted-foreground"
                      >
                        Loading...
                      </TableCell>
                    </TableRow>
                  ) : sortedJobs.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={user ? 4 : 3}
                        className="text-center text-muted-foreground"
                      >
                        {searchQuery
                          ? "No companies found"
                          : "No jobs posted yet"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedJobs.map((job, index) => {
                      const isOwnJob = user && job.user_id === user.$id;

                      return (
                        <TableRow
                          key={job.$id}
                          className={`cursor-pointer hover:bg-muted/50 ${
                            isOwnJob ? "bg-primary/5" : ""
                          }`}
                          onClick={() =>
                            window.open(job.company_website, "_blank")
                          }
                        >
                          <TableCell className="font-medium">
                            {index + 1}
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="font-medium">
                                {job.company_name}
                              </span>
                              {isOwnJob && (
                                <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                  Your listing
                                </span>
                              )}
                              <span className="text-muted-foreground">
                                {job.company_name
                                  .toLowerCase()
                                  .replace(/\s+/g, "-")}
                                /jobs
                              </span>
                            </div>
                          </TableCell>

                          <TableCell className="text-right font-medium">
                            {job.job_count}
                          </TableCell>

                          {user && (
                            <TableCell className="text-right">
                              {isOwnJob && (
                                <div
                                  className="flex justify-end gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={(e) => handleEditClick(job, e)}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={(e) => handleDeleteClick(job, e)}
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
            <ResumeUpload jobs={jobs} />
          </TabsContent>
        </Tabs>
      </div>

      {editDialogOpen && jobToEdit && (
        <AddJobDialog
          onJobAdded={handleEditComplete}
          editJob={jobToEdit}
          open={editDialogOpen}
          onOpenChange={setEditDialogOpen}
        />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Job Listing</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the job listing for{" "}
              <span className="font-semibold">{jobToDelete?.company_name}</span>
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
