import { NextResponse } from "next/server";
import { createGroq } from "@ai-sdk/groq";
import { streamText } from "ai";
import {
  databases,
  storage,
  DATABASE_ID,
  JOBS_COLLECTION_ID,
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

async function searchWebJobs(resumeData) {
  try {
    const { skills, role, industry } = resumeData;
    const skillsQuery = skills.length > 0 ? skills.slice(0, 3).join(" ") : "";
    const roleQuery = role || "professional";
    const industryQuery = industry || "";

    const query =
      `${roleQuery} ${skillsQuery} ${industryQuery} careers company hiring`.trim();

    const result = await exa.searchAndContents(query, {
      type: "neural",
      numResults: 30,
      text: { maxCharacters: 3000 },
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

    return result.results
      .filter((job) => {
        const url = job.url.toLowerCase();
        const title = job.title.toLowerCase();

        const isExcludedDomain = excludedDomains.some((domain) =>
          url.includes(domain),
        );
        if (isExcludedDomain) return false;

        const isCareerPage =
          url.includes("careers") ||
          url.includes("/jobs") ||
          url.includes("job-openings") ||
          url.includes("opportunities") ||
          url.includes("join-us") ||
          url.includes("work-with-us") ||
          url.includes("twitter.com/") ||
          url.includes("x.com/");

        const hasJobKeywords =
          title.includes("job") ||
          title.includes("career") ||
          title.includes("hiring") ||
          title.includes("opening") ||
          title.includes("position") ||
          title.includes("role");

        return isCareerPage || hasJobKeywords;
      })
      .map((job) => ({
        company_name: extractCompanyName(job.title, job.url),
        company_website: job.url,
        content: job.text || job.title,
        source: "web",
      }));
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
  const jobsResponse = await databases.listDocuments(
    DATABASE_ID,
    JOBS_COLLECTION_ID,
  );

  const jobsWithContent = await Promise.all(
    jobsResponse.documents.map(async (job) => {
      try {
        const jobFileUrl = storage.getFileView(BUCKET_ID, job.file_id);
        const jobResponse = await fetch(jobFileUrl);
        const jobText = await jobResponse.text();
        return {
          company_name: job.company_name,
          company_website: job.company_website,
          content: jobText,
          source: "database",
        };
      } catch (error) {
        return null;
      }
    }),
  );

  return jobsWithContent.filter((job) => job !== null);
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
              ? "No job listings found on the web. Please try database search."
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

    const prompt = `You are an expert job matching AI. Analyze the resume and rank jobs based on EXACT skill matches, experience level, and job requirements fit.

RESUME SUMMARY:
${skillsInfo}${roleInfo}${experienceInfo}

FULL RESUME:
${resumeText}

AVAILABLE JOBS (${validJobs.length} total):
${validJobs
  .map(
    (job, idx) => `
JOB ${idx + 1}:
Company: ${job.company_name}
Website: ${job.company_website}
Description: ${job.content}
---
`,
  )
  .join("\n")}

RANKING CRITERIA (in order of importance):
1. Required Skills Match (40%): Count how many of the candidate's skills directly match job requirements
2. Experience Level Match (30%): Does years of experience align with job seniority level?
3. Role Relevance (20%): Is the job title/role related to candidate's background?
4. Industry Fit (10%): Does the industry match candidate's experience?

Calculate match scores carefully:
- 90-100%: Perfect match (most/all required skills + experience level fits exactly)
- 75-89%: Strong match (majority of skills + experience close)
- 60-74%: Good match (several key skills + some experience overlap)
- Below 60%: Poor match (few skills or major experience mismatch)

Provide ONLY the top ${requestedMatches} jobs with scores 60% or above in this EXACT format:

${Array.from({ length: requestedMatches }, (_, i) => {
  return `${i + 1}. [Company Name] - [Job Title]
Score: [X]%
Why: [One sentence explaining the skill/experience match, max 12 words]
Website: [Company website URL]`;
}).join("\n\n")}

RULES:
- Be strict with scoring - only give 85%+ for near-perfect matches
- "Why" must mention specific matching skills or experience level
- Keep "Why" under 12 words
- Only include jobs scoring 60% or higher
- If no jobs score 60%+, respond with: "No matching jobs found with sufficient skill overlap"`;

    const result = streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.5,
      maxTokens: requestedMatches === 3 ? 1200 : 2500,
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
