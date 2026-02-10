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
  Query,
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
    name: "groq-llama-70b",
    provider: groq,
    model: "llama-3.3-70b-versatile",
    maxTokens: 8192,
  },
  {
    name: "groq-llama-8b",
    provider: groq,
    model: "llama-3.1-8b-instant",
    maxTokens: 8192,
  },
  {
    name: "groq-gemma-9b",
    provider: groq,
    model: "gemma2-9b-it",
    maxTokens: 8192,
  },
  {
    name: "openrouter-auto-free",
    provider: openrouter,
    model: "openrouter/free",
    maxTokens: 8192,
  },
  {
    name: "openrouter-mistral-free",
    provider: openrouter,
    model: "mistralai/mistral-small-3.1-24b-instruct:free",
    maxTokens: 8192,
  },
  {
    name: "openrouter-deepseek-free",
    provider: openrouter,
    model: "deepseek/deepseek-chat-v3-0324:free",
    maxTokens: 8192,
  },
  {
    name: "google-gemini-flash",
    provider: google,
    model: "gemini-2.5-flash",
    maxTokens: 8192,
  },
  {
    name: "google-gemini-flash-lite",
    provider: google,
    model: "gemini-2.5-flash-lite",
    maxTokens: 8192,
  },
];

async function callAIWithFallback(
  prompt,
  temperature = 0.2,
  maxTokens = 300,
  retries = 2,
) {
  let lastError = null;

  for (const modelConfig of AI_MODELS) {
    for (let attempt = 0; attempt < retries; attempt++) {
      let timeoutId = null;
      try {
        console.log(
          `[AI] Trying ${modelConfig.name} (attempt ${attempt + 1}/${retries})`,
        );

        const result = await streamText({
          model: modelConfig.provider(modelConfig.model),
          prompt: prompt,
          temperature: temperature,
          maxTokens: Math.min(maxTokens, modelConfig.maxTokens),
        });

        let fullText = "";
        let timedOut = false;

        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            timedOut = true;
            reject(new Error("AI response timeout"));
          }, 30000);
        });

        const streamPromise = (async () => {
          for await (const chunk of result.textStream) {
            if (timedOut) break;
            fullText += chunk;
          }
        })();

        try {
          await Promise.race([streamPromise, timeoutPromise]);
        } catch (timeoutError) {
          if (timeoutId) clearTimeout(timeoutId);
          throw timeoutError;
        }

        if (timeoutId) clearTimeout(timeoutId);

        if (fullText.trim().length < 10) {
          throw new Error("Empty or too short response");
        }

        console.log(`[AI] ✓ Success with ${modelConfig.name}`);
        return fullText;
      } catch (error) {
        if (timeoutId) clearTimeout(timeoutId);

        lastError = error;
        const errorMsg = error.message || String(error);

        console.warn(
          `[AI] ${modelConfig.name} attempt ${attempt + 1}/${retries} failed: ${errorMsg.substring(0, 100)}`,
        );

        const isRateLimit =
          errorMsg.includes("Rate limit") ||
          errorMsg.includes("rate_limit") ||
          error.statusCode === 429 ||
          error.status === 429;

        const isServerError =
          error.statusCode >= 500 ||
          error.status >= 500 ||
          errorMsg.includes("timeout") ||
          errorMsg.includes("ECONNRESET") ||
          errorMsg.includes("ETIMEDOUT");

        if (isRateLimit) {
          console.log(
            `[AI] ⚠️ Rate limit hit on ${modelConfig.name}, switching to next model...`,
          );
          break;
        }

        if (isServerError && attempt < retries - 1) {
          const waitTime = Math.min(1000 * Math.pow(2, attempt), 5000);
          console.log(
            `[AI] Server error, waiting ${waitTime}ms before retry...`,
          );
          await new Promise((resolve) => setTimeout(resolve, waitTime));
          continue; 
        }

        if (attempt === retries - 1) {
          console.log(
            `[AI] ✗ ${modelConfig.name} failed after ${retries} attempts, trying next model...`,
          );
          break; 
        }

        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  console.error(
    "[AI] ✗ ALL MODELS FAILED. Last error:",
    lastError?.message?.substring(0, 200),
  );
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
{"skills":["skill1","skill2","skill3"],"experience":"X years","role":"Job Title","industry":"Industry","job_type":"software/hardware/design/data/product/marketing/sales/finance/operations/other"}

Rules:
- skills: Extract top 5-10 relevant technical or professional skills
- experience: Estimate years (e.g., "0-2 years", "2-5 years", "5+ years")
- role: Primary job role/title (e.g., "Frontend Developer", "Product Manager", "Data Scientist", "Mechanical Engineer")
- industry: Industry sector (e.g., "Technology", "Healthcare", "Finance", "Manufacturing")
- job_type: Classify as software, hardware, design, data, product, marketing, sales, finance, operations, or other

If information is missing, use reasonable defaults based on context.`;

    const fullText = await callAIWithFallback(prompt, 0.1, 500);
    const cleanedText = fullText.replace(/```json|```|`/g, "").trim();

    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          skills: Array.isArray(parsed.skills)
            ? parsed.skills.filter((s) => s).slice(0, 10)
            : ["General"],
          experience: parsed.experience || "0-2 years",
          role: parsed.role || "Professional",
          industry: parsed.industry || "Technology",
          job_type: parsed.job_type || "other",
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
      job_type: "other",
    };
  } catch (error) {
    console.error("Resume extraction failed:", error);
    return {
      skills: ["General Skills"],
      experience: "0-2 years",
      role: "Professional",
      industry: "Technology",
      job_type: "other",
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
      return (data.jobs || []).map((job) => ({
        title: job.title || "Position Available",
        link: job.absolute_url || careersUrl,
        location: job.location?.name || "Remote",
      }));
    }

    if (ats === "ashby") {
      return (data.jobs || []).map((job) => ({
        title: job.title || "Position Available",
        link: job.jobUrl || careersUrl,
        location: job.location || "Remote",
      }));
    }

    if (ats === "lever") {
      if (!Array.isArray(data)) return [];
      return data.map((job) => ({
        title: job.text || "Position Available",
        link: job.hostedUrl || careersUrl,
        location: job.categories?.location || "Remote",
      }));
    }

    if (ats === "workable") {
      return (data.results || []).map((job) => ({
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

async function searchTopStartups(resumeData) {
  try {
    const { skills, role, job_type, industry, experience } = resumeData;
    const topSkills = skills.slice(0, 3).join(" ");

    const searchQuery = `top startups hiring ${role} ${topSkills} ${industry} careers`;

    console.log(`[WEB SEARCH] Searching: ${searchQuery}`);

    const startupResults = await exa.searchAndContents(searchQuery, {
      type: "neural",
      numResults: 40,
      text: { maxCharacters: 2500 },
      useAutoprompt: true,
    });

    console.log(
      `[WEB SEARCH] Found ${startupResults.results.length} results from Exa`,
    );

    const companies = [];
    const jobBoardDomains = [
      "linkedin.com",
      "indeed.com",
      "glassdoor.com",
      "monster.com",
      "ziprecruiter.com",
      "angel.co",
      "wellfound.com",
      "ycombinator.com",
      "crunchbase.com",
    ];

    for (const result of startupResults.results) {
      try {
        const resultUrl = new URL(result.url);
        const domain = resultUrl.hostname.replace(/^www\./, "");

        if (jobBoardDomains.some((jb) => domain.includes(jb))) {
          continue;
        }

        const extractPrompt = `Analyze this content about a company. Return ONLY JSON (no markdown):
{"name":"CompanyName","website":"https://company.com","is_startup":true,"has_careers":true,"matches_profile":true}

Candidate Profile:
- Role: ${role}
- Skills: ${skills.slice(0, 5).join(", ")}
- Job Type: ${job_type}
- Industry: ${industry}

Rules:
- "is_startup": true if company is a startup/tech company (not a job board, not a news site)
- "has_careers": true if content mentions hiring, careers, jobs, or team
- "matches_profile": true if company likely hires for ${role} roles with skills like ${skills.slice(0, 3).join(", ")}
- Extract exact company name and official website URL
- Return false for all if this is a job board, aggregator, or news article

Content: ${(result.text || result.title).substring(0, 1000)}
URL: ${result.url}`;

        try {
          const extracted = await callAIWithFallback(extractPrompt, 0.1, 200);
          const cleaned = extracted.replace(/```json|```|`/g, "").trim();

          const jsonMatch = cleaned.match(/\{[\s\S]*?\}/);
          if (jsonMatch) {
            const company = JSON.parse(jsonMatch[0]);

            if (
              company?.name &&
              company?.website &&
              company.website.startsWith("http") &&
              company.is_startup === true &&
              company.has_careers === true &&
              company.matches_profile === true
            ) {
              companies.push({
                name: company.name,
                website: company.website,
                source: "web",
              });
              console.log(`[WEB SEARCH] ✓ Found company: ${company.name}`);
            }
          }
        } catch (aiError) {
          console.warn(
            `[WEB SEARCH] AI extraction failed for ${result.url}, skipping...`,
          );
          continue;
        }
      } catch (err) {
        continue;
      }
    }

    console.log(`[WEB SEARCH] Total companies extracted: ${companies.length}`);
    return companies;
  } catch (error) {
    console.error("[WEB SEARCH] Top startups search failed:", error);
    return [];
  }
}

async function scrapeYCCompanies(resumeData) {
  try {
    const { skills, role, job_type, industry } = resumeData;
    const topSkills = skills.slice(0, 3).join(" ");

    const searchQuery = `${role} ${topSkills} ${industry} site:ycombinator.com/companies`;

    console.log(`[YC SEARCH] Searching: ${searchQuery}`);

    const ycSearchResults = await exa.searchAndContents(searchQuery, {
      type: "keyword",
      numResults: 35,
      text: { maxCharacters: 2000 },
      includeDomains: ["ycombinator.com"],
      useAutoprompt: false,
    });

    console.log(`[YC SEARCH] Found ${ycSearchResults.results.length} results`);

    const companies = [];

    for (const result of ycSearchResults.results) {
      try {
        const extractPrompt = `Analyze this YC company page. Return ONLY JSON (no markdown):
{"name":"CompanyName","website":"https://company.com","matches_role":true}

Candidate Profile:
- Role: ${role}
- Skills: ${skills.slice(0, 5).join(", ")}
- Job Type: ${job_type}
- Industry: ${industry}

Rules:
- "matches_role": true ONLY if company description indicates they hire for ${role} or similar roles
- Extract exact company name and official website
- Be strict: only match if role alignment is clear

Text: ${(result.text || result.title).substring(0, 900)}`;

        try {
          const extracted = await callAIWithFallback(extractPrompt, 0.1, 150);
          const cleaned = extracted.replace(/```json|```|`/g, "").trim();

          const jsonMatch = cleaned.match(/\{[\s\S]*?\}/);
          if (jsonMatch) {
            const company = JSON.parse(jsonMatch[0]);

            if (
              company?.name &&
              company?.website &&
              company.website.startsWith("http") &&
              company.matches_role === true
            ) {
              companies.push({
                name: company.name,
                website: company.website,
                source: "yc",
              });
              console.log(`[YC SEARCH] ✓ Found YC company: ${company.name}`);
            }
          }
        } catch (aiError) {
          console.warn(
            `[YC SEARCH] AI extraction failed for result, skipping...`,
          );
          continue;
        }
      } catch (err) {
        continue;
      }
    }

    console.log(
      `[YC SEARCH] Total YC companies extracted: ${companies.length}`,
    );
    return companies;
  } catch (error) {
    console.error("[YC SEARCH] YC scraping failed:", error);
    return [];
  }
}

async function searchWebJobs(resumeData) {
  try {
    console.log("[WEB SEARCH MODE] Starting web-only job search...");

    const allCompanies = [];

    // Search for companies from web sources only - NO DATABASE ACCESS
    const [topStartups, ycCompanies] = await Promise.allSettled([
      searchTopStartups(resumeData),
      scrapeYCCompanies(resumeData),
    ]);

    if (topStartups.status === "fulfilled" && topStartups.value.length > 0) {
      allCompanies.push(...topStartups.value);
      console.log(
        `[WEB SEARCH] Added ${topStartups.value.length} from web search`,
      );
    }
    if (ycCompanies.status === "fulfilled" && ycCompanies.value.length > 0) {
      allCompanies.push(...ycCompanies.value);
      console.log(`[WEB SEARCH] Added ${ycCompanies.value.length} from YC`);
    }

    if (allCompanies.length === 0) {
      console.log(
        "[WEB SEARCH] No companies found from web search - returning empty",
      );
      return [];
    }

    console.log(
      `[WEB SEARCH] Total companies from web: ${allCompanies.length}`,
    );

    const uniqueCompanies = [];
    const seenDomains = new Set();

    for (const company of allCompanies) {
      try {
        const domain = new URL(company.website).hostname.replace(/^www\./, "");
        if (!seenDomains.has(domain)) {
          seenDomains.add(domain);
          uniqueCompanies.push(company);
        }
      } catch (err) {
        console.error(
          `[WEB SEARCH] Invalid URL for ${company.name}:`,
          err.message,
        );
      }
    }

    console.log(
      `[WEB SEARCH] Processing ${uniqueCompanies.length} unique companies`,
    );

    const companiesWithJobs = [];
    const processLimit = Math.min(uniqueCompanies.length, 25);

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
            source: "web", 
          });

          console.log(
            `[WEB SEARCH] ✓ Found ${jobs.length} jobs at ${company.name}`,
          );
        }

        if (companiesWithJobs.length >= 20) {
          console.log("[WEB SEARCH] Reached 20 companies with jobs, stopping");
          break;
        }
      } catch (error) {
        console.error(
          `[WEB SEARCH] Failed to process ${company.name}:`,
          error.message,
        );
      }
    }

    companiesWithJobs.sort((a, b) => a.priority - b.priority);

    console.log(
      `[WEB SEARCH MODE] Returning ${companiesWithJobs.length} companies with jobs (ALL FROM WEB)`,
    );

    return companiesWithJobs;
  } catch (error) {
    console.error("[WEB SEARCH] Web search failed:", error);
    return [];
  }
}

async function fetchDatabaseJobs() {
  try {
    console.log("[DATABASE MODE] Fetching jobs from database...");

    const companiesResponse = await databases.listDocuments(
      DATABASE_ID,
      COMPANIES_COLLECTION_ID,
      [Query.limit(500)],
    );

    console.log(
      `[DATABASE MODE] Found ${companiesResponse.documents.length} companies in database`,
    );

    const jobPromises = companiesResponse.documents.map((company) =>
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
              source: "database", 
            };
          }
          return null;
        } catch {
          return null;
        }
      })(),
    );

    const results = await Promise.allSettled(jobPromises);
    const validJobs = results
      .filter((r) => r.status === "fulfilled" && r.value !== null)
      .map((r) => r.value);

    console.log(
      `[DATABASE MODE] Returning ${validJobs.length} companies with jobs from database`,
    );

    return validJobs;
  } catch (error) {
    console.error("[DATABASE MODE] Database fetch failed:", error);
    return [];
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { fileId, searchMode = "database" } = body;

    console.log(
      `\n========== SEARCH MODE: ${searchMode.toUpperCase()} ==========\n`,
    );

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
      console.log("Resume Data:", resumeData);
    } catch (error) {
      console.error("Resume analysis error:", error);
      resumeData = {
        skills: ["General Skills"],
        experience: "0-2 years",
        role: "Professional",
        industry: "Technology",
        job_type: "other",
      };
    }

    let validJobs = [];

    try {
      if (searchMode === "database") {
        console.log("[DATABASE MODE] Fetching from database only...");
        validJobs = await fetchDatabaseJobs();
      } else if (searchMode === "web") {
        console.log(
          "[WEB SEARCH MODE] Fetching from web only (NO DATABASE)...",
        );
        validJobs = await searchWebJobs(resumeData);
      } else {
        return NextResponse.json(
          { error: "Invalid search mode. Use 'database' or 'web'." },
          { status: 400 },
        );
      }
    } catch (error) {
      console.error(
        `[${searchMode.toUpperCase()} MODE] Job fetch error:`,
        error,
      );
      return NextResponse.json(
        { error: "Failed to fetch jobs. Please try again." },
        { status: 500 },
      );
    }

    if (validJobs.length === 0) {
      const errorMessage =
        searchMode === "web"
          ? "No job listings found from web search. Please try database mode or try again later."
          : "No job listings found in database. Please try web search mode.";

      return NextResponse.json({ error: errorMessage }, { status: 404 });
    }

    console.log(
      `[${searchMode.toUpperCase()} MODE] Processing ${validJobs.length} companies with jobs`,
    );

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
            careers_url: company.careers_url,
            source: company.source || searchMode, 
          });
        }
      }
    }

    const jobsToInclude =
      searchMode === "database"
        ? uniqueFlattenedJobs
        : uniqueFlattenedJobs.slice(0, 70);

    if (jobsToInclude.length === 0) {
      return NextResponse.json(
        { error: "No unique relevant jobs found." },
        { status: 404 },
      );
    }

    console.log(
      `[${searchMode.toUpperCase()} MODE] Final job count: ${jobsToInclude.length}`,
    );

    const prompt = `You are a job matching expert. Match this candidate to highly relevant jobs based on their exact profile.

CANDIDATE PROFILE:
Role: ${resumeData.role}
Skills: ${resumeData.skills.join(", ")}
Experience: ${resumeData.experience}
Job Type: ${resumeData.job_type}
Industry: ${resumeData.industry}

AVAILABLE JOBS:
${jobsToInclude
  .map(
    (job, idx) =>
      `ID: ${idx} | ${job.company_name} | ${job.job_title} | Location: ${job.location} | Apply: ${job.careers_url}`,
  )
  .join("\n")}

RANKING CRITERIA - Calculate score based on:
1. Skills Match (40%) - How well candidate's skills align with job requirements
2. Experience Match (30%) - How well candidate's experience level fits the role
3. Role Relevance (20%) - How relevant the job title is to candidate's target role
4. Career Growth Potential (10%) - Opportunity for advancement and learning

WHY FORMAT: Keep "Why" explanations to maximum 7-8 words only.

STRICT MATCHING STRATEGY:
- PRIMARY FOCUS: Match jobs for ${resumeData.role} or directly related roles
- REQUIRED SKILLS: Jobs must match at least 3 of these skills: ${resumeData.skills.slice(0, 5).join(", ")}
- EXPERIENCE LEVEL: Match ${resumeData.experience} level positions
- INDUSTRY ALIGNMENT: Prefer ${resumeData.industry} industry or closely related
- EXCLUDE: Jobs that don't match candidate's core domain (${resumeData.job_type})

REJECT THESE:
- Jobs requiring completely different skill sets
- Jobs in unrelated domains (e.g., hardware for software candidates, mechanical for software candidates)
- Senior roles for junior candidates (unless skills strongly match)
- Jobs with <60% overall match score

MATCHING RULES:
1. RETURN EXACTLY 10 JOBS: You must return exactly 10 highly relevant job matches.
2. SCORE RANGE: 70% to 95% - Jobs below 70% should be excluded.
3. BEST MATCHES FIRST: Rank from highest to lowest score.
4. NO DUPLICATES: Never repeat same company + job title.
5. STRICT RELEVANCE: Only include jobs that truly match the candidate's profile.
6. USE EXACT URL: Copy the "Apply:" URL exactly as provided.
7. NO markdown, NO code blocks, NO extra text.

Return EXACTLY 10 matches in this format:

1. CompanyName - JobTitle
Score: 92%
Why: Strong React and Next.js skills match
Apply: https://company.com/careers

2. CompanyName - JobTitle
Score: 88%
Why: Relevant frontend experience and tech stack
Apply: https://company.com/careers

(continue for all 10 jobs)`;

    let finalResponse = "";
    let lastError = null;

    for (const modelConfig of AI_MODELS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        let timeoutId = null;
        try {
          console.log(
            `[MATCHING] Attempting ${modelConfig.name} (try ${attempt + 1}/2)`,
          );

          const result = await streamText({
            model: modelConfig.provider(modelConfig.model),
            prompt: prompt,
            temperature: 0.05,
            maxTokens: Math.min(2000, modelConfig.maxTokens),
          });

          let fullResponse = "";
          let timedOut = false;

          const timeoutPromise = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
              timedOut = true;
              reject(new Error("Response timeout"));
            }, 60000);
          });

          const streamPromise = (async () => {
            for await (const chunk of result.textStream) {
              if (timedOut) break;
              fullResponse += chunk;
            }
          })();

          try {
            await Promise.race([streamPromise, timeoutPromise]);
          } catch (timeoutError) {
            if (timeoutId) clearTimeout(timeoutId);
            throw timeoutError;
          }

          if (timeoutId) clearTimeout(timeoutId);

          if (fullResponse.trim().length < 20) {
            throw new Error("Response too short");
          }

          finalResponse = fullResponse;
          console.log(
            `[MATCHING] ✓ Successfully got response from ${modelConfig.name}`,
          );
          break; 
        } catch (error) {
          if (timeoutId) clearTimeout(timeoutId);

          lastError = error;
          const errorMsg = error.message || String(error);

          console.error(
            `[MATCHING] ${modelConfig.name} attempt ${attempt + 1}/2 failed: ${errorMsg.substring(0, 100)}`,
          );

          const isRateLimit =
            errorMsg.includes("Rate limit") ||
            errorMsg.includes("rate_limit") ||
            error.statusCode === 429 ||
            error.status === 429;

          if (isRateLimit) {
            console.log(
              `[MATCHING] ⚠️ Rate limit on ${modelConfig.name}, switching to next model...`,
            );
            break; 
          }

          if (attempt < 1) {
            const waitTime = 1000;
            console.log(`[MATCHING] Waiting ${waitTime}ms before retry...`);
            await new Promise((resolve) => setTimeout(resolve, waitTime));
          } else {
            console.log(
              `[MATCHING] ${modelConfig.name} exhausted, trying next model...`,
            );
          }
        }
      }

      if (finalResponse) break; 
    }

    if (finalResponse) {
      const encoder = new TextEncoder();
      const readableStream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(finalResponse));
          controller.close();
        },
      });

      return new Response(readableStream, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache",
        },
      });
    }

    console.error(
      "[MATCHING] All AI models failed. Last error:",
      lastError?.message?.substring(0, 200),
    );

    let errorMessage =
      "Job matching temporarily unavailable. Please try again in a moment.";

    if (
      lastError?.message?.includes("Rate limit") ||
      lastError?.statusCode === 429
    ) {
      errorMessage =
        "AI models are currently rate limited. Please wait a few minutes and try again.";
    } else if (lastError?.message?.includes("timeout")) {
      errorMessage =
        "Request timed out. Please try again with a shorter resume or fewer jobs.";
    }

    return NextResponse.json({ error: errorMessage }, { status: 503 });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}
