"use client";

import { createContext, useContext, useState, useEffect } from "react";
import { Account } from "appwrite";
import { client } from "@/lib/appwrite";
import { useRouter } from "next/navigation";

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [githubUsername, setGithubUsername] = useState(null);
  const router = useRouter();

  const account = new Account(client);

  useEffect(() => {
    checkUser();
  }, []);

  async function checkUser() {
    try {
      const currentUser = await account.get();
      setUser(currentUser);

      try {
        const sessions = await account.listSessions();
        const githubSession = sessions.sessions.find(
          (session) => session.provider === "github",
        );

        if (githubSession && githubSession.providerAccessToken) {
          fetchGithubUsername(githubSession.providerAccessToken);
        }
      } catch (error) {
        console.error("Error fetching sessions:", error);
      }
    } catch (error) {
      setUser(null);
      setGithubUsername(null);
    } finally {
      setLoading(false);
    }
  }

  async function fetchGithubUsername(accessToken) {
    try {
      const response = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const data = await response.json();
      setGithubUsername(data.login);
    } catch (error) {
      console.error("Error fetching GitHub username:", error);
    }
  }

  async function loginWithGithub() {
    try {
      account.createOAuth2Session(
        "github",
        `${window.location.origin}`,
        `${window.location.origin}`,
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
