import { NextResponse } from "next/server";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createGroq } from "@ai-sdk/groq";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { streamText } from "ai";
import {
  databases,
  storage,
  DATABASE_ID,
  COMPANIES_COLLECTION_ID,
  BUCKET_ID,
} from "@/lib/appwrite";
import PDFParser from "pdf2json";
import Exa from "exa-js";

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
});

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_API_KEY,
});

const exa = new Exa(process.env.EXA_API_KEY);

const AI_MODELS = [
  {
    name: "groq-llama-small",
    provider: groq,
    model: "llama-3.1-8b-instant",
    maxTokens: 8192,
  },
  {
    name: "openrouter-deepseek-free",
    provider: openrouter,
    model: "deepseek/deepseek-r1:free",
    maxTokens: 8192,
  },
  {
    name: "openrouter-qwen-free",
    provider: openrouter,
    model: "qwen/qwen2.5-72b-instruct:free",
    maxTokens: 8192,
  },
  {
    name: "openrouter-llama-free",
    provider: openrouter,
    model: "meta-llama/llama-3.3-70b-instruct:free",
    maxTokens: 8192,
  },
];

async function callAIWithFallback(
  prompt,
  temperature = 0.2,
  maxTokens = 300,
  retries = 3,
) {
  for (const modelConfig of AI_MODELS) {
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const result = await streamText({
          model: modelConfig.provider(modelConfig.model),
          prompt: prompt,
          temperature: temperature,
          maxTokens: Math.min(maxTokens, modelConfig.maxTokens),
        });

        let fullText = "";
        const timeout = setTimeout(() => {
          throw new Error("AI response timeout");
        }, 30000);

        for await (const chunk of result.textStream) {
          fullText += chunk;
        }

        clearTimeout(timeout);

        if (fullText.trim().length < 10) {
          throw new Error("Empty response");
        }

        return fullText;
      } catch (error) {
        if (attempt === retries - 1) {
          console.error(
            `${modelConfig.name} failed after ${retries} attempts:`,
            error.message,
          );
        }
        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * (attempt + 1)),
        );
      }
    }
  }

  throw new Error("All AI models failed after multiple retries");
}

async function extractTextFromPDF(buffer) {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser(null, 1);

    const timeout = setTimeout(() => {
      reject(new Error("PDF parsing timeout"));
    }, 30000);

    pdfParser.on("pdfParser_dataError", (errData) => {
      clearTimeout(timeout);
      reject(new Error("Invalid PDF file"));
    });

    pdfParser.on("pdfParser_dataReady", () => {
      clearTimeout(timeout);
      const text = pdfParser.getRawTextContent();
      if (!text || text.trim().length === 0) {
        reject(new Error("No text found in PDF"));
      } else {
        resolve(text);
      }
    });

    try {
      pdfParser.parseBuffer(buffer);
    } catch (error) {
      clearTimeout(timeout);
      reject(new Error("Failed to parse PDF"));
    }
  });
}

async function extractSkillsAndExperienceFromResume(resumeText) {
  try {
    const truncatedResume = resumeText.substring(0, 6000);

    const prompt = `Extract information from this resume. Return ONLY valid JSON (no markdown, no backticks, no extra text):

Resume:
${truncatedResume}

Return format:
{"skills":["skill1","skill2","skill3"],"experience":"X years","role":"Job Title","industry":"Industry"}

If information is missing, use empty string or empty array.`;

    const fullText = await callAIWithFallback(prompt, 0.1, 400);
    const cleanedText = fullText.replace(/```json|```|`/g, "").trim();

    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          skills: Array.isArray(parsed.skills)
            ? parsed.skills.filter((s) => s).slice(0, 7)
            : ["General"],
          experience: parsed.experience || "0-2 years",
          role: parsed.role || "Professional",
          industry: parsed.industry || "Technology",
        };
      } catch (e) {
        console.error("JSON parse failed:", e);
      }
    }

    return {
      skills: ["General Skills"],
      experience: "0-2 years",
      role: "Professional",
      industry: "Technology",
    };
  } catch (error) {
    console.error("Resume extraction failed:", error);
    return {
      skills: ["General Skills"],
      experience: "0-2 years",
      role: "Professional",
      industry: "Technology",
    };
  }
}

function detectATSFromURL(url) {
  const lowerUrl = url.toLowerCase();

  if (
    lowerUrl.includes("jobs.ashbyhq.com") ||
    lowerUrl.includes("ashbyhq.com")
  ) {
    const match = url.match(/ashbyhq\.com\/([a-zA-Z0-9-_]+)/);
    return match ? { ats: "ashby", name: match[1] } : null;
  }
  if (
    lowerUrl.includes("boards.greenhouse.io") ||
    lowerUrl.includes("greenhouse.io")
  ) {
    const match = url.match(/greenhouse\.io\/([a-zA-Z0-9-_]+)/);
    return match ? { ats: "greenhouse", name: match[1] } : null;
  }
  if (lowerUrl.includes("jobs.lever.co") || lowerUrl.includes("lever.co")) {
    const match = url.match(/lever\.co\/([a-zA-Z0-9-_]+)/);
    return match ? { ats: "lever", name: match[1] } : null;
  }
  if (
    lowerUrl.includes("apply.workable.com") ||
    lowerUrl.includes("workable.com")
  ) {
    const match = url.match(/workable\.com\/([a-zA-Z0-9-_]+)/);
    return match ? { ats: "workable", name: match[1] } : null;
  }

  return null;
}

async function fetchWithTimeout(url, options = {}, timeout = 8000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        ...options.headers,
      },
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

async function fetchJobsFromATS(ats, name, careersUrl) {
  try {
    let url = "";

    if (ats === "greenhouse") {
      url = `https://api.greenhouse.io/v1/boards/${name}/jobs?content=true`;
    } else if (ats === "ashby") {
      url = `https://api.ashbyhq.com/posting-api/job-board/${name}`;
    } else if (ats === "lever") {
      url = `https://api.lever.co/v0/postings/${name}`;
    } else if (ats === "workable") {
      url = `https://apply.workable.com/api/v1/accounts/${name}/jobs`;
    } else {
      return [];
    }

    const res = await fetchWithTimeout(url, {}, 10000);

    if (!res.ok) return [];

    const data = await res.json();

    if (ats === "greenhouse") {
      return (data.jobs || []).slice(0, 15).map((job) => ({
        title: job.title || "Position Available",
        link: job.absolute_url || careersUrl,
        location: job.location?.name || "Remote",
      }));
    }

    if (ats === "ashby") {
      return (data.jobs || []).slice(0, 15).map((job) => ({
        title: job.title || "Position Available",
        link: job.jobUrl || careersUrl,
        location: job.location || "Remote",
      }));
    }

    if (ats === "lever") {
      if (!Array.isArray(data)) return [];
      return data.slice(0, 15).map((job) => ({
        title: job.text || "Position Available",
        link: job.hostedUrl || careersUrl,
        location: job.categories?.location || "Remote",
      }));
    }

    if (ats === "workable") {
      return (data.results || []).slice(0, 15).map((job) => ({
        title: job.title || "Position Available",
        link: job.url || careersUrl,
        location: job.location?.city || "Remote",
      }));
    }

    return [];
  } catch (error) {
    console.error(`ATS fetch failed for ${ats}:`, error.message);
    return [];
  }
}

async function tryATSVariations(url) {
  try {
    const urlObj = new URL(url);
    const domain = urlObj.hostname.replace(/^www\./, "");
    const companyFromDomain = domain.split(".")[0];

    const variations = [
      companyFromDomain,
      companyFromDomain.toLowerCase(),
      companyFromDomain.charAt(0).toUpperCase() +
        companyFromDomain.slice(1).toLowerCase(),
    ];

    for (const variant of variations) {
      try {
        const ghUrl = `https://api.greenhouse.io/v1/boards/${variant}/jobs`;
        const ghRes = await fetchWithTimeout(ghUrl, {}, 5000);
        if (ghRes.ok) {
          const data = await ghRes.json();
          if (data.jobs && data.jobs.length > 0) {
            return { ats: "greenhouse", name: variant };
          }
        }
      } catch {}

      try {
        const ashbyUrl = `https://api.ashbyhq.com/posting-api/job-board/${variant}`;
        const ashbyRes = await fetchWithTimeout(ashbyUrl, {}, 5000);
        if (ashbyRes.ok) {
          const data = await ashbyRes.json();
          if (data.jobs && data.jobs.length > 0) {
            return { ats: "ashby", name: variant };
          }
        }
      } catch {}

      try {
        const leverUrl = `https://api.lever.co/v0/postings/${variant}`;
        const leverRes = await fetchWithTimeout(leverUrl, {}, 5000);
        if (leverRes.ok) {
          const data = await leverRes.json();
          if (Array.isArray(data) && data.length > 0) {
            return { ats: "lever", name: variant };
          }
        }
      } catch {}
    }
  } catch (error) {
    console.error("ATS variation detection failed:", error);
  }

  return null;
}

async function extractJobsFromCareersPage(careersUrl, companyName) {
  try {
    let detected = detectATSFromURL(careersUrl);

    if (!detected) {
      try {
        const response = await fetchWithTimeout(careersUrl, {}, 8000);

        if (response.ok) {
          const html = await response.text();

          const ashbyMatch = html.match(/ashbyhq\.com\/([a-zA-Z0-9-_]+)/);
          if (ashbyMatch) detected = { ats: "ashby", name: ashbyMatch[1] };

          if (!detected) {
            const ghMatch = html.match(/greenhouse\.io\/([a-zA-Z0-9-_]+)/);
            if (ghMatch) detected = { ats: "greenhouse", name: ghMatch[1] };
          }

          if (!detected) {
            const leverMatch = html.match(/lever\.co\/([a-zA-Z0-9-_]+)/);
            if (leverMatch) detected = { ats: "lever", name: leverMatch[1] };
          }

          if (!detected) {
            const workableMatch = html.match(/workable\.com\/([a-zA-Z0-9-_]+)/);
            if (workableMatch)
              detected = { ats: "workable", name: workableMatch[1] };
          }
        }
      } catch (error) {
        console.error(
          `Failed to fetch careers page for ${companyName}:`,
          error.message,
        );
      }

      if (!detected) {
        detected = await tryATSVariations(careersUrl);
      }
    }

    if (!detected) {
      return [];
    }

    const jobs = await fetchJobsFromATS(
      detected.ats,
      detected.name,
      careersUrl,
    );
    return jobs;
  } catch (error) {
    console.error(`Job extraction failed for ${companyName}:`, error.message);
    return [];
  }
}

async function findCareersPage(companyWebsite, companyName) {
  try {
    const urlObj = new URL(companyWebsite);
    const baseDomain = `${urlObj.protocol}//${urlObj.hostname}`;

    const possiblePaths = ["/careers", "/jobs", "/join-us", "/work-with-us"];

    for (const path of possiblePaths) {
      try {
        const testUrl = baseDomain + path;
        const response = await fetchWithTimeout(
          testUrl,
          { method: "HEAD" },
          4000,
        );
        if (response.ok) {
          return testUrl;
        }
      } catch {}
    }

    return baseDomain + "/careers";
  } catch (error) {
    try {
      const urlObj = new URL(companyWebsite);
      return `${urlObj.protocol}//${urlObj.hostname}/careers`;
    } catch {
      return companyWebsite;
    }
  }
}

async function scrapeYCCompanies(resumeData) {
  try {
    const { skills, role } = resumeData;
    const topSkills = skills.slice(0, 3).join(" ");
    const searchQuery = `${role} ${topSkills} developer engineer site:ycombinator.com/companies`;

    const ycSearchResults = await exa.searchAndContents(searchQuery, {
      type: "keyword",
      numResults: 20,
      text: { maxCharacters: 1500 },
      includeDomains: ["ycombinator.com"],
      useAutoprompt: false,
    });

    const companies = [];

    for (const result of ycSearchResults.results.slice(0, 15)) {
      try {
        const extractPrompt = `Extract company name and website from this text. Return ONLY JSON (no markdown):
{"name":"CompanyName","website":"https://company.com"}

Text: ${(result.text || result.title).substring(0, 500)}`;

        const extracted = await callAIWithFallback(extractPrompt, 0.1, 100);
        const cleaned = extracted.replace(/```json|```|`/g, "").trim();

        const jsonMatch = cleaned.match(/\{[\s\S]*?\}/);
        if (jsonMatch) {
          const company = JSON.parse(jsonMatch[0]);
          if (
            company?.name &&
            company?.website &&
            company.website.startsWith("http")
          ) {
            companies.push({
              name: company.name,
              website: company.website,
              source: "yc",
            });
          }
        }
      } catch {
        continue;
      }
    }

    return companies;
  } catch (error) {
    console.error("YC scraping failed:", error);
    return [];
  }
}

async function searchTwitterJobs(resumeData) {
  try {
    const { skills, role } = resumeData;
    const topSkills = skills.slice(0, 3).join(" OR ");
    const searchQuery = `${role} (${topSkills}) hiring jobs (site:x.com OR site:twitter.com)`;

    const xJobsResults = await exa.searchAndContents(searchQuery, {
      type: "keyword",
      numResults: 15,
      text: { maxCharacters: 1200 },
      includeDomains: ["x.com", "twitter.com"],
      useAutoprompt: false,
    });

    const companies = [];

    for (const result of xJobsResults.results.slice(0, 10)) {
      try {
        const extractPrompt = `Extract company name and website from job posting. Return ONLY JSON (no markdown):
{"name":"CompanyName","website":"https://company.com"}

Text: ${(result.text || result.title).substring(0, 500)}`;

        const extracted = await callAIWithFallback(extractPrompt, 0.1, 100);
        const cleaned = extracted.replace(/```json|```|`/g, "").trim();

        const jsonMatch = cleaned.match(/\{[\s\S]*?\}/);
        if (jsonMatch) {
          const company = JSON.parse(jsonMatch[0]);
          if (
            company?.name &&
            company?.website &&
            company.website.startsWith("http")
          ) {
            companies.push({
              name: company.name,
              website: company.website,
              source: "twitter",
            });
          }
        }
      } catch {
        continue;
      }
    }

    return companies;
  } catch (error) {
    console.error("Twitter search failed:", error);
    return [];
  }
}

async function searchWebJobs(resumeData) {
  try {
    const allCompanies = [];

    const [ycCompanies, twitterCompanies] = await Promise.allSettled([
      scrapeYCCompanies(resumeData),
      searchTwitterJobs(resumeData),
    ]);

    if (ycCompanies.status === "fulfilled")
      allCompanies.push(...ycCompanies.value);
    if (twitterCompanies.status === "fulfilled")
      allCompanies.push(...twitterCompanies.value);

    if (allCompanies.length === 0) return [];

    const uniqueCompanies = [];
    const seenDomains = new Set();

    for (const company of allCompanies) {
      try {
        const domain = new URL(company.website).hostname.replace(/^www\./, "");
        if (!seenDomains.has(domain)) {
          seenDomains.add(domain);
          uniqueCompanies.push(company);
        }
      } catch {}
    }

    const companiesWithJobs = [];
    const processLimit = Math.min(uniqueCompanies.length, 15);

    for (let i = 0; i < processLimit; i++) {
      const company = uniqueCompanies[i];

      try {
        const careersUrl = await findCareersPage(company.website, company.name);
        const jobs = await extractJobsFromCareersPage(careersUrl, company.name);

        if (jobs.length > 0) {
          companiesWithJobs.push({
            company_name: company.name,
            careers_url: careersUrl,
            jobs: jobs,
            priority: company.source === "yc" ? 1 : 2,
          });
        }

        if (companiesWithJobs.length >= 12) break;
      } catch (error) {
        console.error(`Failed to process ${company.name}:`, error.message);
      }
    }

    companiesWithJobs.sort((a, b) => a.priority - b.priority);

    return companiesWithJobs;
  } catch (error) {
    console.error("Web search failed:", error);
    return [];
  }
}

async function fetchDatabaseJobs() {
  try {
    const companiesResponse = await databases.listDocuments(
      DATABASE_ID,
      COMPANIES_COLLECTION_ID,
    );

    const processLimit = Math.min(companiesResponse.documents.length, 20);
    const jobPromises = [];

    for (let i = 0; i < processLimit; i++) {
      const company = companiesResponse.documents[i];

      jobPromises.push(
        (async () => {
          try {
            const jobs = await extractJobsFromCareersPage(
              company.careers_url,
              company.company_name,
            );

            if (jobs.length > 0) {
              return {
                company_name: company.company_name,
                careers_url: company.careers_url,
                jobs: jobs,
              };
            }
            return null;
          } catch {
            return null;
          }
        })(),
      );
    }

    const results = await Promise.allSettled(jobPromises);
    const validJobs = results
      .filter((r) => r.status === "fulfilled" && r.value !== null)
      .map((r) => r.value);

    return validJobs;
  } catch (error) {
    console.error("Database fetch failed:", error);
    return [];
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { fileId, searchMode = "database" } = body;

    if (!fileId) {
      return NextResponse.json(
        { error: "File ID is required" },
        { status: 400 },
      );
    }

    let resumeText;
    try {
      const fileUrl = storage.getFileView(BUCKET_ID, fileId);
      const fileResponse = await fetchWithTimeout(fileUrl, {}, 15000);

      if (!fileResponse.ok) {
        throw new Error("Failed to download resume file");
      }

      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      resumeText = await extractTextFromPDF(buffer);

      if (!resumeText || resumeText.trim().length === 0) {
        throw new Error("No text content found in resume");
      }
    } catch (error) {
      console.error("Resume download/parse error:", error);
      return NextResponse.json(
        {
          error:
            "Failed to process resume. Please upload a valid PDF with text content.",
        },
        { status: 400 },
      );
    }

    let resumeData;
    try {
      resumeData = await extractSkillsAndExperienceFromResume(resumeText);
    } catch (error) {
      console.error("Resume analysis error:", error);
      resumeData = {
        skills: ["General Skills"],
        experience: "0-2 years",
        role: "Professional",
        industry: "Technology",
      };
    }

    let validJobs = [];

    try {
      if (searchMode === "database") {
        validJobs = await fetchDatabaseJobs();
      } else if (searchMode === "web") {
        validJobs = await searchWebJobs(resumeData);
      }
    } catch (error) {
      console.error("Job fetch error:", error);
      return NextResponse.json(
        { error: "Failed to fetch jobs. Please try again." },
        { status: 500 },
      );
    }

    if (validJobs.length === 0) {
      return NextResponse.json(
        {
          error:
            "No job listings found. Please try again later or switch search mode.",
        },
        { status: 404 },
      );
    }

    const seen = new Set();
    const uniqueFlattenedJobs = [];

    for (const company of validJobs) {
      for (const job of company.jobs) {
        const normalizedTitle = job.title.replace(/\s+/g, " ").trim();
        const normalizedCompany = company.company_name.trim();
        const key = `${normalizedCompany}|||${normalizedTitle}`.toLowerCase();

        if (!seen.has(key)) {
          seen.add(key);
          uniqueFlattenedJobs.push({
            company_name: normalizedCompany,
            job_title: normalizedTitle,
            location: job.location || "Remote",
            careers_url: job.link || company.careers_url,
          });
        }
      }
    }

    const jobsToInclude = uniqueFlattenedJobs.slice(0, 30);

    if (jobsToInclude.length === 0) {
      return NextResponse.json(
        { error: "No unique relevant jobs found." },
        { status: 404 },
      );
    }

    const prompt = `You are a job matching expert. Match this ${resumeData.role} candidate to ONLY relevant jobs that match their skills.

CANDIDATE PROFILE:
Role: ${resumeData.role}
Skills: ${resumeData.skills.join(", ")}
Experience: ${resumeData.experience}

AVAILABLE JOBS:
${jobsToInclude
  .map(
    (job, idx) =>
      `ID: ${idx} | ${job.company_name} | ${job.job_title} | Location: ${job.location} | Apply: ${job.careers_url}`,
  )
  .join("\n")}

STRICT MATCHING RULES:
1. NO IRRELEVANT JOBS: DO NOT return any job that scores below 65%.
2. NO 0% SCORES: If a job does not match the candidate's core role (${resumeData.role}), REJECT IT COMPLETELY.
3. QUALITY OVER QUANTITY: Return ONLY the top high-quality matches. If only 2 jobs match well, return ONLY 2 matches. NEVER return 10 if they are bad.
4. NO DUPLICATES: Never list the same job twice.
5. NO markdown, NO code blocks, NO extra text.

Return matches in this EXACT format:

1. CompanyName - JobTitle
Score: 88%
Why: [Reason under 12 words]
Apply: URL`;

    let finalStream = null;

    for (const modelConfig of AI_MODELS) {
      try {
        const result = await streamText({
          model: modelConfig.provider(modelConfig.model),
          prompt: prompt,
          temperature: 0.1,
          maxTokens: Math.min(1800, modelConfig.maxTokens),
        });

        let fullResponse = "";
        const timeout = setTimeout(() => {
          throw new Error("Response timeout");
        }, 45000);

        for await (const chunk of result.textStream) {
          fullResponse += chunk;
        }

        clearTimeout(timeout);

        if (fullResponse.trim().length < 20) {
          throw new Error("Response too short");
        }

        const encoder = new TextEncoder();
        const readableStream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(fullResponse));
            controller.close();
          },
        });

        finalStream = readableStream;
        break;
      } catch (error) {
        console.error(`${modelConfig.name} matching failed:`, error.message);
        continue;
      }
    }

    if (finalStream) {
      return new Response(finalStream, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache",
        },
      });
    }

    return NextResponse.json(
      {
        error:
          "Job matching service temporarily unavailable. Please try again.",
      },
      { status: 503 },
    );
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}
