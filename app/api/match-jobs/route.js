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

async function callAIWithFallback(prompt, temperature = 0.2, maxTokens = 300) {
  for (const modelConfig of AI_MODELS) {
    try {
      console.log(`Trying ${modelConfig.name}...`);

      const result = await streamText({
        model: modelConfig.provider(modelConfig.model),
        prompt: prompt,
        temperature: temperature,
        maxTokens: Math.min(maxTokens, modelConfig.maxTokens),
      });

      let fullText = "";
      for await (const chunk of result.textStream) {
        fullText += chunk;
      }

      if (fullText.trim().length < 20) {
        throw new Error("Empty or invalid response from model");
      }

      console.log(`✓ Success with ${modelConfig.name}`);
      return fullText;
    } catch (error) {
      console.error(`✗ ${modelConfig.name} failed:`, error.message);
      continue;
    }
  }

  throw new Error("All AI models failed");
}

async function extractTextFromPDF(buffer) {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser(null, 1);
    pdfParser.on("pdfParser_dataError", (errData) => {
      reject(new Error(errData.parserError));
    });
    pdfParser.on("pdfParser_dataReady", () => {
      const text = pdfParser.getRawTextContent();
      resolve(text);
    });
    pdfParser.parseBuffer(buffer);
  });
}

async function extractSkillsAndExperienceFromResume(resumeText) {
  try {
    const truncatedResume = resumeText.substring(0, 6000);

    const prompt = `Analyze this resume and extract key information:

Resume:
${truncatedResume}

Extract and return ONLY valid JSON in this exact format (no markdown, no backticks):
{
  "skills": ["skill1", "skill2", "skill3", "skill4", "skill5"],
  "experience": "X years",
  "role": "Job Title",
  "industry": "Industry Name"
}`;

    const fullText = await callAIWithFallback(prompt, 0.2, 300);

    const cleanedText = fullText
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          skills: Array.isArray(parsed.skills) ? parsed.skills.slice(0, 7) : [],
          experience: parsed.experience || "",
          role: parsed.role || "",
          industry: parsed.industry || "",
        };
      } catch (e) {
        console.error("JSON parse error:", e);
        return { skills: [], experience: "", role: "", industry: "" };
      }
    }

    return { skills: [], experience: "", role: "", industry: "" };
  } catch (error) {
    console.error("Error extracting skills:", error);
    return { skills: [], experience: "", role: "", industry: "" };
  }
}

function detectATSFromURL(url) {
  const lowerUrl = url.toLowerCase();

  if (lowerUrl.includes("jobs.ashbyhq.com")) {
    const name = url.split("/").filter(Boolean).pop();
    return { ats: "ashby", name };
  }
  if (lowerUrl.includes("boards.greenhouse.io")) {
    const name = url.split("/").filter(Boolean).pop();
    return { ats: "greenhouse", name };
  }
  if (lowerUrl.includes("jobs.lever.co")) {
    const name = url.split("/").filter(Boolean).pop();
    return { ats: "lever", name };
  }
  if (lowerUrl.includes("apply.workable.com")) {
    const match = url.match(/apply\.workable\.com\/([^\/]+)/);
    return match ? { ats: "workable", name: match[1] } : null;
  }

  return null;
}

async function detectATSFromHTML(html) {
  const ashbyMatch = html.match(/jobs\.ashbyhq\.com\/([a-zA-Z0-9-]+)/);
  if (ashbyMatch) return { ats: "ashby", name: ashbyMatch[1] };

  const ghMatch = html.match(/boards\.greenhouse\.io\/([a-zA-Z0-9-]+)/);
  if (ghMatch) return { ats: "greenhouse", name: ghMatch[1] };

  const leverMatch = html.match(/jobs\.lever\.co\/([a-zA-Z0-9-]+)/);
  if (leverMatch) return { ats: "lever", name: leverMatch[1] };

  const workableMatch = html.match(/apply\.workable\.com\/([a-zA-Z0-9-]+)/);
  if (workableMatch) return { ats: "workable", name: workableMatch[1] };

  return null;
}

async function tryATSVariations(url) {
  const urlObj = new URL(url);
  const domain = urlObj.hostname.replace(/^www\./, "");
  const companyFromDomain = domain.split(".")[0];

  const variations = [
    companyFromDomain,
    companyFromDomain.toLowerCase(),
    companyFromDomain.charAt(0).toUpperCase() + companyFromDomain.slice(1),
  ];

  for (const variant of variations) {
    try {
      const ghUrl = `https://api.greenhouse.io/v1/boards/${variant}/jobs?content=true`;
      const ghRes = await fetch(ghUrl);
      if (ghRes.ok) {
        const data = await ghRes.json();
        if (data.jobs && data.jobs.length > 0) {
          console.log(`Found Greenhouse: ${variant}`);
          return { ats: "greenhouse", name: variant };
        }
      }
    } catch (e) {}

    try {
      const ashbyUrl = `https://api.ashbyhq.com/posting-api/job-board/${variant}`;
      const ashbyRes = await fetch(ashbyUrl);
      if (ashbyRes.ok) {
        const data = await ashbyRes.json();
        if (data.jobs && data.jobs.length > 0) {
          console.log(`Found Ashby: ${variant}`);
          return { ats: "ashby", name: variant };
        }
      }
    } catch (e) {}

    try {
      const leverUrl = `https://api.lever.co/v0/postings/${variant}`;
      const leverRes = await fetch(leverUrl);
      if (leverRes.ok) {
        const data = await leverRes.json();
        if (Array.isArray(data) && data.length > 0) {
          console.log(`Found Lever: ${variant}`);
          return { ats: "lever", name: variant };
        }
      }
    } catch (e) {}
  }

  return null;
}

async function fetchJobsFromATS(ats, name, careersUrl, companyName) {
  try {
    if (ats === "greenhouse") {
      const url = `https://api.greenhouse.io/v1/boards/${name}/jobs?content=true`;
      const res = await fetch(url);
      if (!res.ok) return [];

      const data = await res.json();
      return (data.jobs || []).map((job) => ({
        title: job.title,
        link: job.absolute_url || careersUrl,
        location: job.location?.name || "",
        description: job.content || "",
      }));
    }

    if (ats === "ashby") {
      const url = `https://api.ashbyhq.com/posting-api/job-board/${name}`;
      const res = await fetch(url);
      if (!res.ok) return [];

      const data = await res.json();
      return (data.jobs || []).map((job) => ({
        title: job.title,
        link: job.jobUrl || careersUrl,
        location: job.location || "",
        description: job.description || "",
      }));
    }

    if (ats === "lever") {
      const url = `https://api.lever.co/v0/postings/${name}`;
      const res = await fetch(url);
      if (!res.ok) return [];

      const data = await res.json();
      if (!Array.isArray(data)) return [];

      return data.map((job) => ({
        title: job.text,
        link: job.hostedUrl || careersUrl,
        location: job.categories?.location || "",
        description: job.description || "",
      }));
    }

    if (ats === "workable") {
      const url = `https://apply.workable.com/api/v1/accounts/${name}/jobs`;
      const res = await fetch(url);
      if (!res.ok) return [];

      const data = await res.json();
      return (data.results || []).map((job) => ({
        title: job.title,
        link: job.url || careersUrl,
        location: job.location?.city || "",
        description: job.description || "",
      }));
    }

    return [];
  } catch (error) {
    console.error(`Error fetching from ${ats}:`, error.message);
    return [];
  }
}

async function extractJobsFromCareersPage(careersUrl, companyName) {
  try {
    console.log(`Extracting jobs from: ${careersUrl}`);

    let detected = detectATSFromURL(careersUrl);

    if (!detected) {
      const response = await fetch(careersUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        console.log(`Failed to fetch ${careersUrl}: ${response.status}`);
        return [];
      }

      const html = await response.text();
      detected = await detectATSFromHTML(html);

      if (!detected) {
        console.log("No ATS detected, trying variations...");
        detected = await tryATSVariations(careersUrl);
      }
    }

    if (!detected) {
      console.log(`No ATS found for ${companyName}`);
      return [];
    }

    console.log(`Detected ATS: ${detected.ats} - ${detected.name}`);

    const jobs = await fetchJobsFromATS(
      detected.ats,
      detected.name,
      careersUrl,
      companyName,
    );

    console.log(`Found ${jobs.length} jobs for ${companyName}`);
    return jobs;
  } catch (error) {
    console.error(`Error extracting jobs from ${careersUrl}:`, error.message);
    return [];
  }
}

async function findCareersPage(companyWebsite, companyName) {
  try {
    const possiblePaths = [
      "/careers",
      "/jobs",
      "/job-openings",
      "/join-us",
      "/work-with-us",
      "/about/careers",
      "/company/careers",
      "/team/careers",
    ];

    const urlObj = new URL(companyWebsite);
    const baseDomain = `${urlObj.protocol}//${urlObj.hostname}`;

    for (const path of possiblePaths) {
      try {
        const testUrl = baseDomain + path;
        const response = await fetch(testUrl, {
          method: "HEAD",
          redirect: "follow",
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
          console.log(`Found careers page: ${testUrl}`);
          return testUrl;
        }
      } catch (e) {
        continue;
      }
    }

    const searchResult = await exa.searchAndContents(
      `${companyName} careers jobs page`,
      {
        type: "neural",
        numResults: 3,
        includeDomains: [urlObj.hostname],
      },
    );

    const careersResult = searchResult.results.find(
      (r) =>
        r.url.toLowerCase().includes("career") ||
        r.url.toLowerCase().includes("jobs") ||
        r.title.toLowerCase().includes("career"),
    );

    if (careersResult) {
      console.log(`Found via Exa: ${careersResult.url}`);
      return careersResult.url;
    }

    return baseDomain + "/careers";
  } catch (error) {
    console.error("Error finding careers page:", error.message);
    const urlObj = new URL(companyWebsite);
    return `${urlObj.protocol}//${urlObj.hostname}/careers`;
  }
}

async function searchWebJobs(resumeData) {
  try {
    const { skills, role, industry } = resumeData;
    const skillsQuery = skills.length > 0 ? skills.slice(0, 3).join(" ") : "";
    const roleQuery = role || "professional";

    const query =
      `${roleQuery} ${skillsQuery} Y Combinator startup product careers hiring`.trim();

    console.log(`Searching web with query: ${query}`);

    const result = await exa.searchAndContents(query, {
      type: "neural",
      numResults: 30,
      text: { maxCharacters: 1500 },
      useAutoprompt: true,
    });

    const excludedDomains = [
      "naukri.com",
      "indeed.com",
      "linkedin.com",
      "glassdoor.com",
      "monster.com",
      "shine.com",
      "timesjobs.com",
      "foundit.in",
      "instahyre.com",
      "jobstreet.com",
      "recruit.net",
      "careerbuilder.com",
      "simplyhired.com",
      "ziprecruiter.com",
      "angel.co",
      "wellfound.com",
      "ycombinator.com/jobs",
      "workatastartup.com",
    ];

    const ycKeywords = [
      "y combinator",
      "yc ",
      "yc-backed",
      "yc funded",
      "yc startup",
      "yc portfolio",
      "yc alum",
      "yc company",
      "yc s",
      "yc w",
    ];

    const productKeywords = [
      "product",
      "saas",
      "software",
      "app",
      "platform",
      "tool",
      "api",
      "b2b",
      "b2c",
      "tech",
    ];

    const filteredResults = result.results.filter((job) => {
      const url = job.url.toLowerCase();
      const title = job.title.toLowerCase();
      const text = (job.text || "").toLowerCase();
      const combinedContent = `${title} ${text}`;

      const isExcludedDomain = excludedDomains.some((domain) =>
        url.includes(domain),
      );
      if (isExcludedDomain) return false;

      const isYCRelated = ycKeywords.some((keyword) =>
        combinedContent.includes(keyword),
      );

      const isProductBased = productKeywords.some((keyword) =>
        combinedContent.includes(keyword),
      );

      const isCareerPage =
        url.includes("careers") ||
        url.includes("/jobs") ||
        url.includes("job-openings") ||
        url.includes("opportunities") ||
        url.includes("join-us") ||
        url.includes("work-with-us");

      const hasJobKeywords =
        title.includes("job") ||
        title.includes("career") ||
        title.includes("hiring") ||
        title.includes("opening") ||
        title.includes("position") ||
        title.includes("role");

      return (
        (isCareerPage || hasJobKeywords) && (isYCRelated || isProductBased)
      );
    });

    console.log(`Found ${filteredResults.length} YC/product companies`);

    const companiesWithJobs = [];
    const batchSize = 5;

    for (let i = 0; i < filteredResults.length; i += batchSize) {
      const batch = filteredResults.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async (job) => {
          try {
            const companyName = extractCompanyName(job.title, job.url);
            const careersUrl = await findCareersPage(job.url, companyName);
            const actualJobs = await extractJobsFromCareersPage(
              careersUrl,
              companyName,
            );

            if (actualJobs.length > 0) {
              const text = (job.text || "").toLowerCase();
              const isYC = ycKeywords.some((keyword) => text.includes(keyword));

              return {
                company_name: companyName,
                careers_url: careersUrl,
                jobs: actualJobs,
                content: job.text || job.title,
                source: "web",
                priority: isYC ? 1 : 2,
              };
            }
            return null;
          } catch (error) {
            console.error(`Error processing ${job.url}:`, error.message);
            return null;
          }
        }),
      );

      companiesWithJobs.push(...batchResults.filter((c) => c !== null));

      if (companiesWithJobs.length >= 15) break;
    }

    companiesWithJobs.sort((a, b) => a.priority - b.priority);

    console.log(`Total companies with jobs: ${companiesWithJobs.length}`);
    return companiesWithJobs;
  } catch (error) {
    console.error("Web search error:", error);
    return [];
  }
}

function extractCompanyName(title, url) {
  const lowerTitle = title.toLowerCase();
  const lowerUrl = url.toLowerCase();

  if (
    lowerUrl.includes("ycombinator.com") ||
    lowerUrl.includes("workatastartup.com")
  ) {
  }

  let match = title.match(
    /at\s+([A-Z][A-Za-z0-9\s&'.,-]+?)(?:\s*\(|$| - | is hiring)/i,
  );
  if (match && match[1]) {
    const name = match[1].trim();
    if (
      name.length > 3 &&
      name.length < 65 &&
      !name.toLowerCase().includes("y combinator")
    ) {
      return name;
    }
  }

  match = title.match(/^([A-Z][A-Za-z0-9\s&'.,-]+?)\s*\(YC/i);
  if (match && match[1]) {
    return match[1].trim();
  }

  match = title.match(/^([A-Z][A-Za-z0-9\s&'.,-]+?)\s+is hiring/i);
  if (match && match[1]) {
    return match[1].trim();
  }

  const titleMatch = title.match(/^(.+?)\s*[-:|]/);
  if (titleMatch) {
    let name = titleMatch[1].trim();
    if (
      name.length > 3 &&
      name.length < 50 &&
      !name.toLowerCase().includes("y combinator")
    ) {
      return name;
    }
  }

  try {
    const domain = new URL(url).hostname
      .replace(/^www\./, "")
      .replace(/^(careers|jobs)\./, "");
    let name = domain.split(".")[0];
    name = name.charAt(0).toUpperCase() + name.slice(1);
    if (name.length > 3) return name;
  } catch {}

  return "Company";
}

async function fetchDatabaseJobs() {
  try {
    const companiesResponse = await databases.listDocuments(
      DATABASE_ID,
      COMPANIES_COLLECTION_ID,
    );

    console.log(
      `Found ${companiesResponse.documents.length} companies in database`,
    );

    const jobsWithContent = await Promise.all(
      companiesResponse.documents.map(async (company) => {
        try {
          const careersUrl = company.careers_url;
          const companyName = company.company_name;

          console.log(`Fetching jobs from ${companyName}: ${careersUrl}`);

          const actualJobs = await extractJobsFromCareersPage(
            careersUrl,
            companyName,
          );

          if (actualJobs.length > 0) {
            return {
              company_name: companyName,
              careers_url: careersUrl,
              jobs: actualJobs,
              content: actualJobs
                .map((j) => `${j.title} - ${j.location}`)
                .join(", "),
              source: "database",
            };
          }

          return null;
        } catch (error) {
          console.error(
            `Error processing ${company.company_name}:`,
            error.message,
          );
          return null;
        }
      }),
    );

    const validJobs = jobsWithContent.filter(
      (job) => job !== null && job.jobs.length > 0,
    );
    console.log(`Total companies with valid jobs: ${validJobs.length}`);

    return validJobs;
  } catch (error) {
    console.error("Database fetch error:", error);
    return [];
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      fileId,
      matchCount = 3,
      searchMode = "database",
      cachedWebJobs,
      cachedResumeData,
    } = body;

    if (!fileId) {
      return NextResponse.json(
        { error: "File ID is required" },
        { status: 400 },
      );
    }

    const requestedMatches = Math.min(Math.max(matchCount, 3), 10);

    let resumeData;
    let resumeText;

    if (cachedResumeData) {
      console.log("Using cached resume analysis");
      resumeData = cachedResumeData;
      resumeText = "";
    } else {
      console.log("Extracting resume text...");
      const fileUrl = storage.getFileView(BUCKET_ID, fileId);
      const fileResponse = await fetch(fileUrl);
      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      resumeText = await extractTextFromPDF(buffer);

      if (!resumeText || resumeText.trim().length === 0) {
        return NextResponse.json(
          { error: "Could not extract text from PDF" },
          { status: 400 },
        );
      }

      console.log(`Resume text extracted: ${resumeText.length} characters`);

      console.log("Analyzing resume...");
      resumeData = await extractSkillsAndExperienceFromResume(resumeText);
      console.log("Resume analysis:", resumeData);
    }

    let validJobs = [];

    if (searchMode === "database") {
      console.log("Fetching jobs from database...");
      validJobs = await fetchDatabaseJobs();
    } else if (searchMode === "web") {
      if (cachedWebJobs && cachedWebJobs.length > 0) {
        console.log("Using cached web jobs");
        validJobs = cachedWebJobs;
      } else {
        console.log("Searching web for jobs...");
        validJobs = await searchWebJobs(resumeData);
      }
    }

    if (validJobs.length === 0) {
      return NextResponse.json(
        {
          error:
            searchMode === "web"
              ? "No matching YC/product companies found. Try database search."
              : "No job listings found in database.",
        },
        { status: 404 },
      );
    }

    console.log(`Found ${validJobs.length} companies with jobs`);

    const flattenedJobs = validJobs.flatMap((company) =>
      company.jobs.map((job) => ({
        company_name: company.company_name,
        job_title: job.title,
        apply_link: job.link,
        location: job.location || "",
        careers_url: company.careers_url,
      })),
    );

    console.log(`Total job openings: ${flattenedJobs.length}`);

    const skillsInfo =
      resumeData.skills.length > 0
        ? `Skills: ${resumeData.skills.join(", ")}\n`
        : "";
    const roleInfo = resumeData.role ? `Role: ${resumeData.role}\n` : "";
    const experienceInfo = resumeData.experience
      ? `Experience: ${resumeData.experience}\n`
      : "";

    const jobsToInclude = flattenedJobs.slice(0, 50);

    const prompt = `You are an expert technical recruiter who matches candidates to YC-backed and product/tech startups.

**Candidate:**
${skillsInfo}${roleInfo}${experienceInfo}

**Available Jobs (use ONLY these exact entries):**
${jobsToInclude
  .map(
    (job, idx) =>
      `${idx + 1}. COMPANY: ${job.company_name}
   JOB TITLE: ${job.job_title}
   LOCATION: ${job.location || "Remote / Not specified"}
   CAREERS URL: ${job.careers_url}`,
  )
  .join("\n\n")}

**Instructions:**
Rank the best ${requestedMatches} matches (only include scores ≥60%).

Rank jobs by:
1. Skills Match (40%)
2. Experience Match (30%)
3. Role Relevance (20%)
4. Career Growth Potential (10%)

**Output EXACTLY in this format. Nothing else. No markdown, no extra text:**

1. Company Name - Exact Job Title
Score: 87%
Why: Strong match on Next.js, TypeScript and product engineering experience
Apply: https://company.com/careers

2. ...

**Strict Rules:**
- Use the EXACT company name and EXACT job title from the list above
- "Why" must be one clear, helpful sentence (10-18 words)
- Always use the CAREERS URL (never individual job links)
- Never output "Y Combinator" as the company name
- Only output jobs with 60%+ score
- If none qualify, say "No strong matches found"`;

    console.log("Matching jobs with resume...");

    let finalStream = null;

    for (const modelConfig of AI_MODELS) {
      try {
        console.log(`Trying ${modelConfig.name} for final matching...`);

        const result = await streamText({
          model: modelConfig.provider(modelConfig.model),
          prompt: prompt,
          temperature: 0.3,
          maxTokens: Math.min(1000, modelConfig.maxTokens),
        });

        let fullResponse = "";
        for await (const chunk of result.textStream) {
          fullResponse += chunk;
        }

        if (fullResponse.trim().length < 20) {
          throw new Error("Empty or invalid response from model");
        }

        console.log(`✓ Success with ${modelConfig.name}`);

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
        console.error(`✗ ${modelConfig.name} failed:`, error.message);
        continue;
      }
    }

    if (finalStream) {
      const headers = new Headers();
      if (searchMode === "web" && !cachedWebJobs) {
        headers.set(
          "X-Cached-Jobs",
          Buffer.from(JSON.stringify(validJobs)).toString("base64"),
        );
      }
      if (!cachedResumeData) {
        headers.set(
          "X-Resume-Data",
          Buffer.from(JSON.stringify(resumeData)).toString("base64"),
        );
      }

      return new Response(finalStream, {
        status: 200,
        headers,
      });
    }

    return NextResponse.json(
      { error: "All AI models failed. Please try again later." },
      { status: 500 },
    );
  } catch (error) {
    console.error("Error in POST handler:", error);
    return NextResponse.json(
      { error: `Failed to match jobs: ${error.message}` },
      { status: 500 },
    );
  }
}
