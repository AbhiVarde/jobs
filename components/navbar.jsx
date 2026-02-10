"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { Github, LogOut, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function Navbar() {
  const { theme, setTheme } = useTheme();
  const { user, githubUsername, loginWithGithub, logout, loading } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
      toast.success("Logged out successfully");
    } catch {
      toast.error("Failed to logout");
    }
  };

  const getAvatarUrl = () => {
    if (githubUsername) return `https://github.com/${githubUsername}.png`;
    if (user?.email) return `https://avatar.vercel.sh/${user.email}`;
    return null;
  };

  if (!mounted) return null;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/70 backdrop-blur">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between">
          <Link
            href="/"
            className="text-base font-medium transition-colors hover:text-muted-foreground"
          >
            Jobs
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/docs"
              className="text-sm font-normal text-muted-foreground transition-colors hover:text-foreground"
            >
              Docs
            </Link>

            <Link
              href="/faqs"
              className="text-sm text-muted-foreground transition hover:text-foreground"
            >
              FAQs
            </Link>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="h-9 w-9"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {!loading &&
              (user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      className="h-9 w-9 rounded-full p-0"
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={getAvatarUrl()} alt={user.name} />
                        <AvatarFallback>
                          {user.name?.charAt(0).toUpperCase() || "U"}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="end" className="w-56">
                    <div className="flex flex-col gap-1 p-2">
                      <p className="text-sm font-medium">{user.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {user.email}
                      </p>
                    </div>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={handleLogout}>
                      <LogOut className="h-4 w-4" />
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={loginWithGithub}
                    className="hidden sm:flex gap-2"
                  >
                    <Github className="h-4 w-4" />
                    Login
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={loginWithGithub}
                    className="sm:hidden h-9 w-9"
                  >
                    <Github className="h-4 w-4" />
                  </Button>
                </>
              ))}
          </div>
        </div>
      </div>
    </nav>
  );
}
