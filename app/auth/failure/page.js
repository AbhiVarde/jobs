"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";

export default function AuthFailure() {
  const router = useRouter();

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="text-center space-y-4 max-w-md">
        <AlertCircle className="h-12 w-12 mx-auto text-destructive" />
        <h1 className="text-2xl font-semibold">Authentication Failed</h1>
        <p className="text-muted-foreground">
          There was an error during the authentication process. Please try
          again.
        </p>
        <Button onClick={() => router.push("/")}>Return to Home</Button>
      </div>
    </div>
  );
}
