"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Account } from "appwrite";
import { client } from "@/lib/appwrite";
import { toast } from "sonner";

export default function AuthCallback() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const account = new Account(client);
  const called = useRef(false);

  useEffect(() => {
    const userId = searchParams.get("userId");
    const secret = searchParams.get("secret");

    if (userId && secret && !called.current) {
      called.current = true;
      createSession(userId, secret);
    }
  }, [searchParams]);

  async function createSession(userId, secret) {
    try {
      await account.createSession({
        userId: userId,
        secret: secret,
      });
      toast.success("Logged in successfully");
      window.location.href = "/";
    } catch (error) {
      console.error("Session error:", error);
      toast.error("Authentication failed");
      router.push("/");
    }
  }

  return (
    <div className="flex h-96 items-center justify-center">
      <div className="text-center">
        <p className="text-sm text-muted-foreground animate-pulse">
          Completing login...
        </p>
      </div>
    </div>
  );
}
