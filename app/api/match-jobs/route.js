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

const openrouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY });
const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_API_KEY });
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
          prompt,
          temperature,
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
        if (fullText.trim().length < 10)
          throw new Error("Empty or too short response");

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
          error.status === 429 ||
          errorMsg.includes("rate_limit_exceeded");

        if (isRateLimit) {
          console.log(
            `[AI] Rate limit on ${modelConfig.name}, moving to next...`,
          );
          break;
        }

        if (attempt < retries - 1) {
          await new Promise((resolve) =>
            setTimeout(resolve, Math.min(1000 * Math.pow(2, attempt), 5000)),
          );
        }
      }
    }
  }

  throw new Error("All AI models failed after multiple retries");
}

async function extractTextFromPDF(buffer) {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser(null, 1);
    const timeout = setTimeout(
      () => reject(new Error("PDF parsing timeout")),
      30000,
    );

    pdfParser.on("pdfParser_dataError", () => {
      clearTimeout(timeout);
      reject(new Error("Invalid PDF file"));
    });
    pdfParser.on("pdfParser_dataReady", () => {
      clearTimeout(timeout);
      const text = pdfParser.getRawTextContent();
      if (!text || text.trim().length === 0)
        reject(new Error("No text found in PDF"));
      else resolve(text);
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
- role: Primary job role/title
- industry: Industry sector
- job_type: Classify as software, hardware, design, data, product, marketing, sales, finance, operations, or other`;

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
    lowerUrl.includes("job-boards.greenhouse.io") ||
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
  if (lowerUrl.includes("careers.kula.ai")) {
    const match = url.match(/careers\.kula\.ai\/([^\/]+)/);
    return match ? { ats: "kula", name: match[1] } : null;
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
    if (ats === "greenhouse")
      url = `https://api.greenhouse.io/v1/boards/${name}/jobs?content=true`;
    else if (ats === "ashby")
      url = `https://api.ashbyhq.com/posting-api/job-board/${name}`;
    else if (ats === "lever") url = `https://api.lever.co/v0/postings/${name}`;
    else if (ats === "workable")
      url = `https://apply.workable.com/api/v1/accounts/${name}/jobs`;
    else if (ats === "kula") {
      const res = await fetchWithTimeout(
        `https://careers.kula.ai/${name}`,
        { headers: { Accept: "text/html" } },
        10000,
      );
      if (!res.ok) return [];
      const html = await res.text();
      const jobLinks = [
        ...new Set(html.match(/href="\/[a-zA-Z0-9-]+\/\d+\/"/g) || []),
      ];
      const titleMatches = [
        ...html.matchAll(/<h[1-4][^>]*>([^<]+)<\/h[1-4]>/gi),
      ].map((m) => m[1].trim());
      return jobLinks.map((link, i) => {
        const idMatch = link.match(/\/(\d+)\//);
        return {
          title: titleMatches[i] || `Job ${i + 1}`,
          link: `https://careers.kula.ai/${name}/${idMatch?.[1] || ""}`,
          location: "See listing",
        };
      });
    } else return [];

    const res = await fetchWithTimeout(url, {}, 10000);
    if (!res.ok) return [];
    const data = await res.json();

    if (ats === "greenhouse")
      return (data.jobs || []).map((job) => ({
        title: job.title || "Position Available",
        link: job.absolute_url || careersUrl,
        location: job.location?.name || "Remote",
      }));
    if (ats === "ashby")
      return (data.jobs || []).map((job) => ({
        title: job.title || "Position Available",
        link: job.jobUrl || careersUrl,
        location: job.location || "Remote",
      }));
    if (ats === "lever") {
      if (!Array.isArray(data)) return [];
      return data.map((job) => ({
        title: job.text || "Position Available",
        link: job.hostedUrl || careersUrl,
        location: job.categories?.location || "Remote",
      }));
    }
    if (ats === "workable")
      return (data.results || []).map((job) => ({
        title: job.title || "Position Available",
        link: job.url || careersUrl,
        location: job.location?.city || "Remote",
      }));

    return [];
  } catch (error) {
    console.error(`ATS fetch failed for ${ats}:`, error.message);
    return [];
  }
}

async function fetchJobsForCompany(careersUrl, companyName) {
  try {
    let detected = detectATSFromURL(careersUrl);

    if (!detected) {
      try {
        const response = await fetchWithTimeout(careersUrl, {}, 8000);
        if (response.ok) {
          const html = await response.text();
          const patterns = [
            { regex: /ashbyhq\.com\/([a-zA-Z0-9-_]+)/, ats: "ashby" },
            { regex: /greenhouse\.io\/([a-zA-Z0-9-_]+)/, ats: "greenhouse" },
            { regex: /lever\.co\/([a-zA-Z0-9-_]+)/, ats: "lever" },
            { regex: /workable\.com\/([a-zA-Z0-9-_]+)/, ats: "workable" },
            { regex: /careers\.kula\.ai\/([a-zA-Z0-9-]+)/, ats: "kula" },
          ];
          for (const { regex, ats } of patterns) {
            const match = html.match(regex);
            if (match) {
              detected = { ats, name: match[1] };
              break;
            }
          }
        }
      } catch (error) {
        console.error(
          `Failed to fetch careers page for ${companyName}:`,
          error.message,
        );
      }
    }

    if (!detected) {
      const urlObj = new URL(careersUrl);
      const domain = urlObj.hostname.replace(/^www\./, "");
      const slug = domain.split(".")[0];
      const variations = [slug, slug.toLowerCase()];

      for (const variant of variations) {
        try {
          const ghRes = await fetchWithTimeout(
            `https://api.greenhouse.io/v1/boards/${variant}/jobs`,
            {},
            5000,
          );
          if (ghRes.ok) {
            const d = await ghRes.json();
            if (d.jobs?.length > 0) {
              detected = { ats: "greenhouse", name: variant };
              break;
            }
          }
        } catch {}
        try {
          const ashbyRes = await fetchWithTimeout(
            `https://api.ashbyhq.com/posting-api/job-board/${variant}`,
            {},
            5000,
          );
          if (ashbyRes.ok) {
            const d = await ashbyRes.json();
            if (d.jobs?.length > 0) {
              detected = { ats: "ashby", name: variant };
              break;
            }
          }
        } catch {}
        try {
          const leverRes = await fetchWithTimeout(
            `https://api.lever.co/v0/postings/${variant}`,
            {},
            5000,
          );
          if (leverRes.ok) {
            const d = await leverRes.json();
            if (Array.isArray(d) && d.length > 0) {
              detected = { ats: "lever", name: variant };
              break;
            }
          }
        } catch {}
      }
    }

    if (!detected) return [];
    return await fetchJobsFromATS(detected.ats, detected.name, careersUrl);
  } catch (error) {
    console.error(`Job extraction failed for ${companyName}:`, error.message);
    return [];
  }
}

async function fetchDatabaseJobs() {
  try {
    console.log("[DATABASE MODE] Fetching companies from database...");

    const companiesResponse = await databases.listDocuments(
      DATABASE_ID,
      COMPANIES_COLLECTION_ID,
      [Query.limit(500)],
    );

    const companies = companiesResponse.documents.filter(
      (c) => c.job_count > 0 && c.careers_url,
    );
    console.log(
      `[DATABASE MODE] Found ${companies.length} companies with jobs`,
    );

    const results = await Promise.allSettled(
      companies.map(async (company) => {
        const jobs = await fetchJobsForCompany(
          company.careers_url,
          company.company_name,
        );
        if (jobs.length === 0) return null;
        console.log(
          `[DATABASE MODE] ✓ ${company.company_name}: ${jobs.length} jobs`,
        );
        return {
          company_name: company.company_name,
          careers_url: company.careers_url,
          jobs,
          source: "database",
        };
      }),
    );

    const valid = results
      .filter((r) => r.status === "fulfilled" && r.value !== null)
      .map((r) => r.value);
    console.log(
      `[DATABASE MODE] Returning ${valid.length} companies with real jobs`,
    );
    return valid;
  } catch (error) {
    console.error("[DATABASE MODE] Database fetch failed:", error);
    return [];
  }
}

async function searchTopStartups(resumeData) {
  try {
    const { skills, role, job_type, industry } = resumeData;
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

    const extractionPromises = startupResults.results.map(async (result) => {
      try {
        const resultUrl = new URL(result.url);
        const domain = resultUrl.hostname.replace(/^www\./, "");
        if (jobBoardDomains.some((jb) => domain.includes(jb))) return null;

        const extractPrompt = `Analyze this content about a company. Return ONLY JSON (no markdown):
{"name":"CompanyName","website":"https://company.com","is_startup":true,"has_careers":true,"matches_profile":true}

Candidate Profile: Role: ${role}, Skills: ${skills.slice(0, 5).join(", ")}, Job Type: ${job_type}, Industry: ${industry}

Rules:
- "is_startup": true if company is a startup/tech company (not a job board, not a news site)
- "has_careers": true if content mentions hiring, careers, jobs, or team
- "matches_profile": true if company likely hires for ${role} roles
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
              return {
                name: company.name,
                website: company.website,
                source: "web",
              };
            }
          }
        } catch {
          return null;
        }
      } catch {
        return null;
      }
      return null;
    });

    const extractionResults = await Promise.allSettled(extractionPromises);
    return extractionResults
      .filter((r) => r.status === "fulfilled" && r.value !== null)
      .map((r) => r.value);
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

    const extractionPromises = ycSearchResults.results.map(async (result) => {
      try {
        const extractPrompt = `Analyze this YC company page. Return ONLY JSON (no markdown):
{"name":"CompanyName","website":"https://company.com","matches_role":true}

Candidate Profile: Role: ${role}, Skills: ${skills.slice(0, 5).join(", ")}, Job Type: ${job_type}, Industry: ${industry}

Rules:
- "matches_role": true ONLY if company description indicates they hire for ${role} or similar roles
- Extract exact company name and official website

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
              return {
                name: company.name,
                website: company.website,
                source: "yc",
              };
            }
          }
        } catch {
          return null;
        }
      } catch {
        return null;
      }
      return null;
    });

    const extractionResults = await Promise.allSettled(extractionPromises);
    const companies = extractionResults
      .filter((r) => r.status === "fulfilled" && r.value !== null)
      .map((r) => r.value);
    console.log(
      `[YC SEARCH] Total YC companies extracted: ${companies.length}`,
    );
    return companies;
  } catch (error) {
    console.error("[YC SEARCH] YC scraping failed:", error);
    return [];
  }
}

async function findCareersPage(companyWebsite, companyName) {
  try {
    const urlObj = new URL(companyWebsite);
    const baseDomain = `${urlObj.protocol}//${urlObj.hostname}`;
    const possiblePaths = ["/careers", "/jobs", "/join-us", "/work-with-us"];

    const results = await Promise.allSettled(
      possiblePaths.map(async (path) => {
        try {
          const testUrl = baseDomain + path;
          const response = await fetchWithTimeout(
            testUrl,
            { method: "HEAD" },
            4000,
          );
          return response.ok ? testUrl : null;
        } catch {
          return null;
        }
      }),
    );

    for (const result of results) {
      if (result.status === "fulfilled" && result.value !== null)
        return result.value;
    }
    return baseDomain + "/careers";
  } catch {
    try {
      const urlObj = new URL(companyWebsite);
      return `${urlObj.protocol}//${urlObj.hostname}/careers`;
    } catch {
      return companyWebsite;
    }
  }
}

async function searchWebJobs(resumeData) {
  try {
    console.log("[WEB SEARCH MODE] Starting web-only job search...");

    const [topStartups, ycCompanies] = await Promise.allSettled([
      searchTopStartups(resumeData),
      scrapeYCCompanies(resumeData),
    ]);

    const allCompanies = [];
    if (topStartups.status === "fulfilled")
      allCompanies.push(...topStartups.value);
    if (ycCompanies.status === "fulfilled")
      allCompanies.push(...ycCompanies.value);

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

    console.log(
      `[WEB SEARCH] Processing ${uniqueCompanies.length} unique companies`,
    );

    const processingResults = await Promise.allSettled(
      uniqueCompanies.slice(0, 25).map(async (company) => {
        try {
          const careersUrl = await findCareersPage(
            company.website,
            company.name,
          );
          const jobs = await fetchJobsForCompany(careersUrl, company.name);
          if (jobs.length === 0) return null;
          console.log(
            `[WEB SEARCH] ✓ Found ${jobs.length} jobs at ${company.name}`,
          );
          return {
            company_name: company.name,
            careers_url: careersUrl,
            jobs,
            priority: company.source === "yc" ? 1 : 2,
            source: "web",
          };
        } catch {
          return null;
        }
      }),
    );

    const companiesWithJobs = processingResults
      .filter((r) => r.status === "fulfilled" && r.value !== null)
      .map((r) => r.value)
      .slice(0, 20);

    companiesWithJobs.sort((a, b) => a.priority - b.priority);
    console.log(
      `[WEB SEARCH MODE] Returning ${companiesWithJobs.length} companies with jobs`,
    );
    return companiesWithJobs;
  } catch (error) {
    console.error("[WEB SEARCH] Web search failed:", error);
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

    if (!fileId)
      return NextResponse.json(
        { error: "File ID is required" },
        { status: 400 },
      );

    let resumeText;
    try {
      const fileUrl = storage.getFileView(BUCKET_ID, fileId);
      const fileResponse = await fetchWithTimeout(fileUrl, {}, 15000);
      if (!fileResponse.ok) throw new Error("Failed to download resume file");

      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      resumeText = await extractTextFromPDF(buffer);
      if (!resumeText || resumeText.trim().length === 0)
        throw new Error("No text content found in resume");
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
    } catch {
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
        validJobs = await fetchDatabaseJobs();
      } else if (searchMode === "web") {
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
      return NextResponse.json(
        {
          error:
            searchMode === "web"
              ? "No job listings found from web search. Please try database mode or try again later."
              : "No job listings found in database. Please try web search mode.",
        },
        { status: 404 },
      );
    }

    console.log(
      `[${searchMode.toUpperCase()} MODE] Processing ${validJobs.length} companies with jobs`,
    );

    const seen = new Set();
    const uniqueFlattenedJobs = [];

    for (const company of validJobs) {
      for (const job of company.jobs) {
        const key =
          `${company.company_name.trim()}|||${job.title.trim()}`.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          uniqueFlattenedJobs.push({
            company_name: company.company_name.trim(),
            job_title: job.title.trim(),
            location: job.location || "Remote",
            apply_url: job.link || company.careers_url,
            source: company.source || searchMode,
          });
        }
      }
    }

    const roleKeywords = [resumeData.role, ...resumeData.skills]
      .map((k) => k.toLowerCase().trim())
      .filter(Boolean);

    const scoredJobs = uniqueFlattenedJobs.map((job) => {
      const haystack = `${job.job_title} ${job.company_name}`.toLowerCase();
      const matchCount = roleKeywords.filter((kw) =>
        haystack.includes(kw),
      ).length;
      return { ...job, _score: matchCount };
    });

    const relevant = scoredJobs
      .filter((j) => j._score > 0)
      .sort((a, b) => b._score - a._score);
    const pool = relevant.length >= 10 ? relevant : scoredJobs;
    const jobsToInclude = pool.slice(0, 50).map(({ _score, ...job }) => job);

    if (jobsToInclude.length === 0) {
      return NextResponse.json(
        { error: "No unique relevant jobs found." },
        { status: 404 },
      );
    }

    console.log(
      `[${searchMode.toUpperCase()} MODE] Final job count for AI: ${jobsToInclude.length}`,
    );

    const prompt = `You are a job matching expert. Match this candidate to the most relevant jobs from the list below.

CANDIDATE PROFILE:
Role: ${resumeData.role}
Skills: ${resumeData.skills.join(", ")}
Experience: ${resumeData.experience}
Job Type: ${resumeData.job_type}
Industry: ${resumeData.industry}

AVAILABLE JOBS (use ONLY these - do not invent any):
${jobsToInclude.map((job, idx) => `ID:${idx} | Company: ${job.company_name} | Title: ${job.job_title} | Location: ${job.location} | Apply: ${job.apply_url}`).join("\n")}

INSTRUCTIONS:
- Pick EXACTLY 10 best matching jobs from the list above
- Use the EXACT company name and job title from the list - do NOT modify them
- Copy the Apply URL exactly as shown
- Score from 70% to 95% based on skills/role/experience alignment
- Keep "Why" to 5-6 words max, punchy and specific
- Do NOT invent companies or jobs not in the list above
- Return ONLY in this format, no other text:

1. [Company Name] - [Job Title]
Score: XX%
Why: [5-6 words max]
Apply: [exact URL from list]

2. [Company Name] - [Job Title]
Score: XX%
Why: [5-6 words max]
Apply: [exact URL from list]

(continue for all 10)`;

    let finalResponse = "";
    let lastError = null;

    for (const modelConfig of AI_MODELS) {
      let timeoutId = null;
      try {
        console.log(`[MATCHING] Trying ${modelConfig.name}`);

        const result = await streamText({
          model: modelConfig.provider(modelConfig.model),
          prompt,
          temperature: 0.05,
          maxTokens: Math.min(2000, modelConfig.maxTokens),
        });

        let fullResponse = "";
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error("Response timeout")),
            60000,
          );
        });

        const streamPromise = (async () => {
          for await (const chunk of result.textStream) fullResponse += chunk;
        })();

        try {
          await Promise.race([streamPromise, timeoutPromise]);
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }

        if (fullResponse.trim().length >= 20) {
          finalResponse = fullResponse;
          console.log(`[MATCHING] ✓ Success with ${modelConfig.name}`);
          break;
        }
      } catch (error) {
        if (timeoutId) clearTimeout(timeoutId);
        lastError = error;
        const errorMsg = error.message || String(error);
        console.error(
          `[MATCHING] ${modelConfig.name} failed: ${errorMsg.substring(0, 100)}`,
        );
        if (
          errorMsg.includes("Rate limit") ||
          errorMsg.includes("rate_limit") ||
          error.statusCode === 429
        )
          continue;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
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

    let errorMessage =
      "Job matching temporarily unavailable. Please try again in a moment.";
    if (
      lastError?.message?.includes("Rate limit") ||
      lastError?.statusCode === 429
    ) {
      errorMessage =
        "AI models are currently rate limited. Please wait a few minutes and try again.";
    } else if (lastError?.message?.includes("timeout")) {
      errorMessage = "Request timed out. Please try again.";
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
