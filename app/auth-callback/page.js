"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Account } from "appwrite";
import { client } from "@/lib/appwrite";
import { toast } from "sonner";

export default function AuthCallback() {
  const router = useRouter();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const userId = urlParams.get("userId");
        const secret = urlParams.get("secret");

        if (!userId || !secret) {
          toast.error("Authentication failed - missing credentials");
          router.push("/");
          return;
        }

        const account = new Account(client);
        await account.createSession(userId, secret);

        toast.success("Logged in successfully");

        window.location.href = "/";
      } catch (error) {
        console.error("Authentication error:", error);
        toast.error("Authentication failed");
        router.push("/");
      }
    };

    handleCallback();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <p className="text-sm text-muted-foreground animate-pulse">
          Completing authentication...
        </p>
      </div>
    </div>
  );
}
