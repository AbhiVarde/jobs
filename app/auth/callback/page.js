"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { Loader2 } from "lucide-react";

export default function AuthCallback() {
  const router = useRouter();
  const { checkUser } = useAuth();

  useEffect(() => {
    const handleCallback = async () => {
      // Wait a bit for the session to be established
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Check user session
      await checkUser();

      // Redirect to home
      router.push("/");
    };

    handleCallback();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-4">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
        <p className="text-muted-foreground">Completing authentication...</p>
      </div>
    </div>
  );
}
