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

async function fetchDatabaseJobs() {
  try {
    const companiesResponse = await databases.listDocuments(
      DATABASE_ID,
      COMPANIES_COLLECTION_ID,
    );

    if (companiesResponse.documents.length === 0) {
      return [];
    }

    console.log(
      `Found ${companiesResponse.documents.length} companies in database`,
    );

    // Fetch job content from each company's careers page using Exa
    const jobPromises = companiesResponse.documents.map(async (company) => {
      try {
        console.log(
          `Fetching job listings from ${company.company_name} at ${company.careers_url}...`,
        );

        const exaResult = await exa.getContents([company.careers_url], {
          text: { maxCharacters: 15000 },
        });

        const pageContent =
          exaResult.results && exaResult.results.length > 0
            ? exaResult.results[0].text || ""
            : "";

        if (pageContent && pageContent.trim().length > 500) {
          console.log(
            `Successfully fetched content from ${company.company_name} (${pageContent.length} chars)`,
          );

          return {
            company_name: company.company_name,
            company_website: company.careers_url,
            content: pageContent,
            job_count: company.job_count || 1,
            source: "database",
          };
        }

        console.log(
          `Limited content from ${company.company_name}, using basic info`,
        );
        return {
          company_name: company.company_name,
          company_website: company.careers_url,
          content: `${company.company_name} is hiring for ${company.job_count || "multiple"} positions. Visit their careers page to explore opportunities in various departments including engineering, product, design, sales, and operations.`,
          job_count: company.job_count || 1,
          source: "database",
        };
      } catch (error) {
        console.error(
          `Error fetching jobs for ${company.company_name}:`,
          error,
        );
        return {
          company_name: company.company_name,
          company_website: company.careers_url,
          content: `${company.company_name} has ${company.job_count || "multiple"} open positions. Check their careers page for details.`,
          job_count: company.job_count || 1,
          source: "database",
        };
      }
    });

    const jobs = await Promise.all(jobPromises);
    console.log(
      `Successfully fetched ${jobs.length} company listings from database`,
    );
    return jobs.filter((job) => job.content && job.content.length > 50);
  } catch (error) {
    console.error("Error in fetchDatabaseJobs:", error);
    return [];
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
          url.includes("work-with-us");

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

    // Extract resume text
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

    // Extract skills and experience from resume
    const resumeData = await extractSkillsAndExperienceFromResume(resumeText);

    let validJobs = [];

    if (searchMode === "database") {
      console.log("Fetching jobs from database companies...");
      validJobs = await fetchDatabaseJobs();
      console.log(
        `Got ${validJobs.length} companies with job listings from database`,
      );

      if (validJobs.length === 0) {
        return NextResponse.json(
          {
            error:
              "No job listings available in database. Please try again later.",
          },
          { status: 404 },
        );
      }
    } else if (searchMode === "web") {
      if (cachedWebJobs && cachedWebJobs.length > 0) {
        validJobs = cachedWebJobs;
      } else {
        validJobs = await searchWebJobs(resumeData);
      }

      if (validJobs.length === 0) {
        return NextResponse.json(
          {
            error:
              "No job listings found on the web. Please try database search.",
          },
          { status: 404 },
        );
      }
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

    const prompt = `You are an expert job matching AI. Analyze the resume and match it with available job opportunities from companies in ${sourceLabel}.

RESUME SUMMARY:
${skillsInfo}${roleInfo}${experienceInfo}

FULL RESUME:
${resumeText}

AVAILABLE COMPANIES AND JOBS (${validJobs.length} total from ${sourceLabel}):
${validJobs
  .map(
    (job, idx) => `
COMPANY ${idx + 1}:
Name: ${job.company_name}
Careers URL: ${job.company_website}
${job.job_count ? `Total Open Positions: ${job.job_count}` : ""}
Job Listings & Details:
${job.content}
---
`,
  )
  .join("\n")}

MATCHING CRITERIA:
1. Skills Match (40%): How many candidate skills match job requirements
2. Experience Level (30%): Does experience align with role seniority
3. Role Relevance (20%): Is the role related to candidate background  
4. Industry Fit (10%): Does industry match candidate experience

SCORING GUIDE:
- 90-100%: Perfect match (most/all skills + perfect experience fit)
- 75-89%: Strong match (majority of skills + close experience level)
- 60-74%: Good match (several key skills + some experience overlap)
- Below 60%: Weak match

INSTRUCTIONS:
1. Analyze each company's job listings and extract specific open roles
2. Match the candidate's skills and experience to those specific roles
3. Score each role match using the criteria above
4. Return the top ${requestedMatches} best-matching roles with scores 60%+

OUTPUT FORMAT (provide EXACTLY ${requestedMatches} jobs):

${Array.from({ length: requestedMatches }, (_, i) => {
  return `${i + 1}. [Company Name] - [Specific Job Title/Role]
Score: [X]%
Why: [List 2-3 matching skills or relevant experience points, max 15 words]
Website: [Careers URL]`;
}).join("\n\n")}

IMPORTANT RULES:
- Extract SPECIFIC job titles from the company listings (e.g., "Senior Software Engineer", "Product Manager", "Data Analyst")
- Be strict with scoring - only include roles scoring 60% or higher
- In "Why" field, mention specific matching skills from the resume
- Keep "Why" explanations under 15 words
- Use the exact careers URL provided for each company
- If fewer than ${requestedMatches} jobs score 60%+, only return the ones that do
- Focus on roles where the candidate's skills genuinely match the requirements`;

    const result = streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.4,
      maxTokens: requestedMatches === 3 ? 2000 : 4000,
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
    console.error("Error in match-jobs:", error);
    return NextResponse.json(
      { error: "Failed to match jobs. Please try again." },
      { status: 500 },
    );
  }
}
