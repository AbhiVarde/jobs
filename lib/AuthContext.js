"use client";

import { createContext, useContext, useState, useEffect } from "react";
import { Account } from "appwrite";
import { client } from "@/lib/appwrite";

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [githubUsername, setGithubUsername] = useState(null);

  const account = new Account(client);

  useEffect(() => {
    checkUser();
  }, []);

  async function checkUser() {
    try {
      const currentUser = await account.get();
      setUser(currentUser);

      if (currentUser.email) {
        await findGithubUsernameFromEmail(currentUser.email);
      }
    } catch (error) {
      setUser(null);
      setGithubUsername(null);
    } finally {
      setLoading(false);
    }
  }

  async function findGithubUsernameFromEmail(email) {
    try {
      const response = await fetch(
        `https://api.github.com/search/commits?q=author-email:${encodeURIComponent(email)}&per_page=1`,
        {
          headers: {
            Accept: "application/vnd.github.cloak-preview+json",
          },
        },
      );

      if (response.ok) {
        const data = await response.json();
        if (data.items && data.items.length > 0) {
          const username = data.items[0].author.login;
          setGithubUsername(username);
          return;
        }
      }

      const emailUsername = email.split("@")[0];
      setGithubUsername(emailUsername);
    } catch (error) {
      console.error("Error finding GitHub username:", error);
      const emailUsername = email.split("@")[0];
      setGithubUsername(emailUsername);
    }
  }

  async function loginWithGithub() {
    try {
      const baseUrl = window.location.origin;
      account.createOAuth2Token(
        "github",
        `${baseUrl}/auth-callback`,
        `${baseUrl}/`,
      );
    } catch (error) {
      console.error("Login error:", error);
      throw error;
    }
  }

  async function logout() {
    try {
      await account.deleteSessions();
      setUser(null);
      setGithubUsername(null);
      window.location.href = "/";
    } catch (error) {
      console.error("Logout error:", error);
      throw error;
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        githubUsername,
        loginWithGithub,
        logout,
        loading,
        checkUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
