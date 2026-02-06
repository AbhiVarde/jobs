import { NextResponse } from "next/server";
import { createGroq } from "@ai-sdk/groq";
import { streamText } from "ai";
import Exa from "exa-js";

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

const exa = new Exa(process.env.EXA_API_KEY);

async function fetchAndAnalyzeJobPage(careersUrl) {
  try {
    const result = await exa.getContents([careersUrl], {
      text: { maxCharacters: 10000 },
    });

    if (!result.results || result.results.length === 0) {
      return {
        job_count: 0,
        confidence: "low",
        source: "Could not fetch page content via Exa",
      };
    }

    const pageContent = result.results[0].text || "";

    if (!pageContent || pageContent.trim().length === 0) {
      return {
        job_count: 0,
        confidence: "low",
        source: "No content extracted from page",
      };
    }

    return await extractJobCount(pageContent, careersUrl);
  } catch (error) {
    console.error("Error fetching page with Exa:", error);
    return {
      job_count: 0,
      confidence: "low",
      source: `Error: ${error.message}`,
    };
  }
}

async function extractJobCount(pageContent, careersUrl) {
  try {
    const prompt = `Analyze this careers/jobs page content and extract the TOTAL number of open job positions.

Careers Page URL: ${careersUrl}

Page Content:
${pageContent}

Instructions:
1. Look for explicit job counts (e.g., "50 open positions", "Jobs (23)", "We're hiring for 15 roles")
2. Count individual job listings if visible (job titles, role names)
3. Check for pagination indicators (e.g., "Showing 1-20 of 157 jobs" → return 157)
4. Look for category breakdowns (e.g., "Engineering: 10, Sales: 5" → return 15)
5. If you see "We're hiring" or "Open positions" without a number but see multiple job titles listed, count them

Respond with ONLY a JSON object:
{
  "job_count": <number>,
  "confidence": "high|medium|low",
  "source": "Brief explanation"
}

If no jobs found:
{
  "job_count": 0,
  "confidence": "low",
  "source": "No job listings found"
}`;

    const result = streamText({
      model: groq("llama-3.3-70b-versatile"),
      prompt: prompt,
      temperature: 0.1,
      maxTokens: 300,
    });

    let fullText = "";
    for await (const chunk of result.textStream) {
      fullText += chunk;
    }

    const jsonMatch = fullText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        job_count: parseInt(parsed.job_count) || 0,
        confidence: parsed.confidence || "low",
        source: parsed.source || "Unknown",
      };
    }

    return {
      job_count: 0,
      confidence: "low",
      source: "Failed to parse AI response",
    };
  } catch (error) {
    console.error("Error extracting job count:", error);
    return {
      job_count: 0,
      confidence: "low",
      source: `Error: ${error.message}`,
    };
  }
}

export async function POST(req) {
  try {
    const { careersUrl } = await req.json();

    if (!careersUrl) {
      return NextResponse.json(
        { error: "Careers URL is required" },
        { status: 400 },
      );
    }

    try {
      new URL(careersUrl);
    } catch {
      return NextResponse.json(
        { error: "Invalid URL format" },
        { status: 400 },
      );
    }

    console.log(`Fetching jobs from: ${careersUrl}`);

    const result = await fetchAndAnalyzeJobPage(careersUrl);

    console.log(`Job count result:`, result);

    return NextResponse.json({
      success: true,
      job_count: result.job_count,
      confidence: result.confidence,
      source: result.source,
    });
  } catch (error) {
    console.error("Error in fetch-jobs API:", error);
    return NextResponse.json(
      {
        error: "Failed to fetch job count",
        details: error.message,
        job_count: 0,
        confidence: "low",
        source: `Error: ${error.message}`,
      },
      { status: 500 },
    );
  }
}
