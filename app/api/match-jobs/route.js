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

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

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

export async function POST(req) {
  try {
    const { fileId, matchCount = 3 } = await req.json();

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

    const jobsResponse = await databases.listDocuments(
      DATABASE_ID,
      JOBS_COLLECTION_ID,
    );

    if (jobsResponse.documents.length === 0) {
      return NextResponse.json(
        { error: "No job listings available" },
        { status: 404 },
      );
    }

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
          };
        } catch (error) {
          return null;
        }
      }),
    );

    const validJobs = jobsWithContent.filter((job) => job !== null);

    if (validJobs.length === 0) {
      return NextResponse.json(
        { error: "No valid job listings available" },
        { status: 404 },
      );
    }

    const prompt = `Analyze this resume and find the top ${requestedMatches} best matching jobs from the listings below. If no jobs match well, clearly state "No matching jobs found" in your response.

RESUME:
${resumeText}

JOBS:
${validJobs
  .map(
    (job, idx) => `
${idx + 1}. Company: ${job.company_name}
Website: ${job.company_website}

${job.content}
---
`,
  )
  .join("\n")}

Provide ONLY the top ${requestedMatches} matches in this EXACT format (no emojis, no extra formatting):

${Array.from({ length: requestedMatches }, (_, i) => {
  return `${i + 1}. [Company Name] - [Job Title]
Score: [X]%
Why: [One short sentence max 10 words]
Website: [Company website URL]`;
}).join("\n\n")}

If there are no good matches (score below 50%), respond with: "No matching jobs found based on the provided resume and available positions."

IMPORTANT: Keep "Why" explanations to maximum 10 words each. Be extremely concise. No emojis or markdown formatting.`;

    const result = streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.7,
      maxTokens: requestedMatches === 3 ? 800 : 1500,
    });

    return result.toTextStreamResponse();
  } catch (error) {
    console.error("Error:", error);
    return NextResponse.json(
      { error: "Failed to match jobs" },
      { status: 500 },
    );
  }
}
