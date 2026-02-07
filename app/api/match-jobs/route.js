import { NextResponse } from "next/server";
import { createGroq } from "@ai-sdk/groq";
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

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

const exa = new Exa(process.env.EXA_API_KEY);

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
    const prompt = `Analyze this resume and extract:
1. Top 5-7 key skills (technical and non-technical)
2. Years of experience (if mentioned)
3. Job title/role (current or most recent)
4. Industry/field

Resume:
${resumeText}

Respond ONLY in this JSON format:
{
  "skills": ["skill1", "skill2", "skill3"],
  "experience": "X years",
  "role": "Job Title",
  "industry": "Industry Name"
}`;

    const result = await streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.3,
      maxTokens: 500,
    });

    let fullText = "";
    for await (const chunk of result.textStream) {
      fullText += chunk;
    }

    const jsonMatch = fullText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        skills: parsed.skills || [],
        experience: parsed.experience || "",
        role: parsed.role || "",
        industry: parsed.industry || "",
      };
    }

    return {
      skills: [],
      experience: "",
      role: "",
      industry: "",
    };
  } catch (error) {
    console.error("Error extracting skills:", error);
    return {
      skills: [],
      experience: "",
      role: "",
      industry: "",
    };
  }
}

async function extractJobsFromCareersPage(careersUrl, companyName) {
  try {
    const response = await fetch(careersUrl);
    const html = await response.text();

    const prompt = `Extract all job titles/roles from this careers page HTML. 
Return ONLY valid job openings that are currently listed.

HTML Content:
${html.substring(0, 8000)}

Respond in this EXACT JSON format:
{
  "jobs": [
    {"title": "Job Title 1", "link": "full_url_or_empty"},
    {"title": "Job Title 2", "link": "full_url_or_empty"}
  ]
}

RULES:
- Only include actual job titles found on the page
- If no jobs found, return empty array
- Extract job-specific URLs if available, otherwise leave link empty
- Include only currently open positions`;

    const result = await streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.2,
      maxTokens: 1000,
    });

    let fullText = "";
    for await (const chunk of result.textStream) {
      fullText += chunk;
    }

    const jsonMatch = fullText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return (parsed.jobs || []).map((job) => ({
        title: job.title,
        link: job.link || careersUrl,
      }));
    }

    return [];
  } catch (error) {
    console.error(`Error extracting jobs from ${careersUrl}:`, error);
    return [];
  }
}

async function findCareersPage(companyWebsite, companyName) {
  try {
    const possiblePaths = [
      "/careers",
      "/jobs",
      "/job-openings",
      "/opportunities",
      "/join-us",
      "/work-with-us",
      "/about/careers",
      "/company/careers",
      "/team/join",
    ];

    const urlObj = new URL(companyWebsite);
    const baseDomain = `${urlObj.protocol}//${urlObj.hostname}`;

    for (const path of possiblePaths) {
      try {
        const testUrl = baseDomain + path;
        const response = await fetch(testUrl, {
          method: "HEAD",
          redirect: "follow",
        });
        if (response.ok) {
          return testUrl;
        }
      } catch (e) {
        continue;
      }
    }

    const searchResult = await exa.searchAndContents(
      `${companyName} careers page jobs`,
      {
        type: "neural",
        numResults: 5,
        includeDomains: [urlObj.hostname],
      },
    );

    const careersResult = searchResult.results.find(
      (r) =>
        r.url.includes("career") ||
        r.url.includes("jobs") ||
        r.title.toLowerCase().includes("career"),
    );

    return careersResult ? careersResult.url : baseDomain + "/careers";
  } catch (error) {
    console.error("Error finding careers page:", error);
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

    const result = await exa.searchAndContents(query, {
      type: "neural",
      numResults: 25,
      text: { maxCharacters: 2000 },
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

    const companiesWithJobs = await Promise.all(
      filteredResults.map(async (job) => {
        const companyName = extractCompanyName(job.title, job.url);
        const careersUrl = await findCareersPage(job.url, companyName);
        const actualJobs = await extractJobsFromCareersPage(
          careersUrl,
          companyName,
        );

        return {
          company_name: companyName,
          careers_url: careersUrl,
          jobs: actualJobs,
          content: job.text || job.title,
          source: "web",
        };
      }),
    );

    return companiesWithJobs.filter((company) => company.jobs.length > 0);
  } catch (error) {
    console.error("Exa search error:", error);
    return [];
  }
}

function extractCompanyName(title, url) {
  const titleMatch = title.match(/^(.+?)\s*[-|:]/);
  if (titleMatch) return titleMatch[1].trim();

  const companyPatterns = [
    /(?:at|@)\s+([A-Z][a-zA-Z\s&]+?)(?:\s+-|\s+\||$)/,
    /([A-Z][a-zA-Z\s&]+?)\s+(?:is hiring|hiring|careers)/i,
  ];

  for (const pattern of companyPatterns) {
    const match = title.match(pattern);
    if (match) return match[1].trim();
  }

  try {
    const urlObj = new URL(url);
    const domain = urlObj.hostname
      .replace("www.", "")
      .replace("careers.", "")
      .replace("jobs.", "");
    const name = domain.split(".")[0];
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return "Company";
  }
}

async function fetchDatabaseJobs() {
  const companiesResponse = await databases.listDocuments(
    DATABASE_ID,
    COMPANIES_COLLECTION_ID,
  );

  const jobsWithContent = await Promise.all(
    companiesResponse.documents.map(async (company) => {
      try {
        const careersUrl = company.careers_url;
        const actualJobs = await extractJobsFromCareersPage(
          careersUrl,
          company.company_name,
        );

        const careersResponse = await fetch(careersUrl);
        const careersText = await careersResponse.text();

        return {
          company_name: company.company_name,
          careers_url: careersUrl,
          jobs: actualJobs,
          content: careersText,
          source: "database",
        };
      } catch (error) {
        return null;
      }
    }),
  );

  return jobsWithContent.filter((job) => job !== null && job.jobs.length > 0);
}

export async function POST(req) {
  try {
    const {
      fileId,
      matchCount = 3,
      searchMode = "database",
      cachedWebJobs,
    } = await req.json();

    if (!fileId) {
      return NextResponse.json(
        { error: "File ID is required" },
        { status: 400 },
      );
    }

    const requestedMatches = Math.min(Math.max(matchCount, 3), 10);

    const fileUrl = storage.getFileView(BUCKET_ID, fileId);
    const fileResponse = await fetch(fileUrl);
    const arrayBuffer = await fileResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const resumeText = await extractTextFromPDF(buffer);

    if (!resumeText || resumeText.trim().length === 0) {
      return NextResponse.json(
        { error: "Could not extract text from PDF" },
        { status: 400 },
      );
    }

    const resumeData = await extractSkillsAndExperienceFromResume(resumeText);

    let validJobs = [];

    if (searchMode === "database") {
      validJobs = await fetchDatabaseJobs();
    } else if (searchMode === "web") {
      if (cachedWebJobs && cachedWebJobs.length > 0) {
        validJobs = cachedWebJobs;
      } else {
        validJobs = await searchWebJobs(resumeData);
      }
    }

    if (validJobs.length === 0) {
      return NextResponse.json(
        {
          error:
            searchMode === "web"
              ? "No jobs found. Please try database search."
              : "No job listings available in database.",
        },
        { status: 404 },
      );
    }

    const sourceLabel = searchMode === "database" ? "our database" : "the web";
    const skillsInfo =
      resumeData.skills.length > 0
        ? `Key Skills: ${resumeData.skills.join(", ")}\n`
        : "";
    const roleInfo = resumeData.role ? `Role: ${resumeData.role}\n` : "";
    const experienceInfo = resumeData.experience
      ? `Experience: ${resumeData.experience}\n`
      : "";

    const flattenedJobs = validJobs.flatMap((company) =>
      company.jobs.map((job) => ({
        company_name: company.company_name,
        job_title: job.title,
        apply_link: job.link,
        careers_url: company.careers_url,
        content: company.content,
      })),
    );

    const prompt = `You are an expert job matching AI. Analyze the resume and rank jobs based on skill matches and experience fit.

RESUME SUMMARY:
${skillsInfo}${roleInfo}${experienceInfo}

FULL RESUME:
${resumeText}

AVAILABLE JOBS (${flattenedJobs.length} total):
${flattenedJobs
  .map(
    (job, idx) => `
JOB ${idx + 1}:
Company: ${job.company_name}
Job Title: ${job.job_title}
Apply Link: ${job.apply_link}
Careers Page: ${job.careers_url}
Description: ${job.content.substring(0, 1000)}
---
`,
  )
  .join("\n")}

RANKING CRITERIA:
1. Required Skills Match (40%)
2. Experience Level Match (30%)
3. Role Relevance (20%)
4. Industry Fit (10%)

Provide ONLY the top ${requestedMatches} jobs with scores 60% or above in this EXACT format:

${Array.from({ length: requestedMatches }, (_, i) => {
  return `${i + 1}. [Company Name] - [Job Title]
Score: [X]%
Why: [3-5 words max]
Apply: [Apply Link or Careers URL]`;
}).join("\n\n")}

RULES:
- Use the EXACT job title provided in the job listing
- Use the apply link if available, otherwise use the careers page URL
- "Why" must be 3-5 words ONLY (e.g., "React, Python match" or "5yr exp fits")
- Be strict with scoring
- Only include jobs 60%+
- If none qualify: "No matching jobs found"`;

    const result = streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.4,
      maxTokens: requestedMatches === 3 ? 800 : 1500,
    });

    const headers = new Headers();
    if (searchMode === "web" && !cachedWebJobs) {
      headers.set(
        "X-Cached-Jobs",
        Buffer.from(JSON.stringify(validJobs)).toString("base64"),
      );
    }

    return result.toTextStreamResponse({ headers });
  } catch (error) {
    console.error("Error:", error);
    return NextResponse.json(
      { error: "Failed to match jobs" },
      { status: 500 },
    );
  }
}
