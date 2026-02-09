<div align="left">
  <img src="https://github.com/user-attachments/assets/bf505bae-87f8-4b23-aa98-21447edab575" alt="Jobs Logo" width="80" height="80" />
  
  <h1>Jobs - AI-Powered Job Matching Platform</h1>

  <p>
    Dual-mode AI job search. Upload your resume, get matched with perfect opportunities from our curated database or across the entire web.
  </p>
</div>

## Overview

**Jobs** is an AI-powered job matching platform with dual search capabilities. Companies submit their careers page URL for automatic job extraction via ATS APIs (Ashby, Greenhouse, Lever, Workable, Recruitee). Job seekers upload resumes, and intelligent AI finds perfect matches—either from our curated database or across the entire web using Exa's semantic search.

**Live Demo:** [jobs.abhivarde.in](https://jobs.abhivarde.in)

## Why Jobs?

Traditional job boards require endless scrolling and manual filtering. Jobs solves this by:

- **AI Resume Analysis**: Automatically extracts skills, experience, and qualifications from any profession
- **Dual Search Modes**: Choose between curated database or web-wide search
- **Smart Matching**: AI understands context and relevance, not just keywords
- **Zero Manual Work**: Companies submit URL once, jobs auto-refresh every 12 hours
- **Multi-Industry Support**: Works for software engineers, designers, mechanical engineers, and all professions

## Features

### For Job Seekers

| Feature                    | Description                                                          |
| -------------------------- | -------------------------------------------------------------------- |
| **Dual Search Modes**      | Search curated database or explore thousands of jobs across the web  |
| **AI Resume Analysis**     | Automatically extracts skills, experience, and qualifications        |
| **Smart Caching**          | Resume analysis cached - subsequent searches use 75% fewer AI tokens |
| **Live Match Streaming**   | Real-time AI analysis with step-by-step progress visualization       |
| **Top 3-10 Matches**       | Get best matches based on your profile with scoring                  |
| **Match Scoring**          | Clear percentage-based scoring (60%+ threshold)                      |
| **Expandable Results**     | Start with 3 matches, expand to 10 with one click                    |
| **Direct Application**     | One-click access to company career pages                             |
| **Daily Searches**         | One database search + one web search per day                         |
| **Smart PDF Parsing**      | Extracts text from any resume format (max 10MB)                      |
| **Multi-Industry Support** | Works for all professions and industries                             |

### For Companies

| Feature                | Description                                               |
| ---------------------- | --------------------------------------------------------- |
| **Auto Job Updates**   | Submit URL once, jobs refresh every 12 hours via cron     |
| **ATS Detection**      | Automatic detection of Ashby, Greenhouse, Lever, Workable |
| **Zero Maintenance**   | AI-powered extraction, no manual updates needed           |
| **Real-time Analysis** | Immediate job count validation on submission              |
| **One Listing/User**   | Each user can maintain one active company listing         |
| **Job Count Display**  | Live job count shown in company table                     |
| **Smart Fallback**     | Multiple ATS variations tried automatically               |
| **GitHub Auth**        | Secure company submission via Appwrite OAuth              |

## Tech Stack

| Component          | Technology                                                            |
| ------------------ | --------------------------------------------------------------------- |
| **Framework**      | [Next.js 16](https://nextjs.org) (App Router)                         |
| **AI Models**      | Multi-model fallback (Groq, OpenRouter DeepSeek/Qwen/Llama)           |
| **Primary AI**     | [Groq (Llama 3.1 8B)](https://groq.com)                               |
| **Web Search**     | [Exa AI](https://exa.ai) (Neural semantic search)                     |
| **ATS APIs**       | Ashby, Greenhouse, Lever, Workable, Recruitee                         |
| **Backend**        | [Appwrite](https://appwrite.io) (Database, Auth, Functions)           |
| **Cron Jobs**      | Appwrite Functions (12-hour intervals)                                |
| **Storage**        | Appwrite Storage (Resume PDFs)                                        |
| **Authentication** | Appwrite OAuth (GitHub)                                               |
| **PDF Parser**     | [pdf2json](https://www.npmjs.com/package/pdf2json)                    |
| **UI Components**  | [shadcn/ui](https://ui.shadcn.com) + [Radix UI](https://radix-ui.com) |
| **Styling**        | [Tailwind CSS](https://tailwindcss.com)                               |
| **Notifications**  | [Sonner](https://sonner.emilkowal.ski)                                |
| **Analytics**      | [Vercel Analytics](https://vercel.com/analytics)                      |

## How It Works

### For Companies

```
Login with GitHub
    ↓
Submit company name + careers URL
    ↓
Appwrite Function detects ATS
    ↓
Fetch jobs from ATS API
    ↓
Update database with job count
    ↓
Cron auto-refreshes every 12h
```

**Supported ATS Systems:**

- Ashby (`jobs.ashbyhq.com`)
- Greenhouse (`boards.greenhouse.io`)
- Lever (`jobs.lever.co`)
- Workable (`apply.workable.com`)
- Recruitee (`*.recruitee.com`)

**Key Features:**

- One-time URL submission
- Automatic ATS detection (URL → HTML → API variations)
- Real-time validation (0 jobs = auto-delete)
- Auto-updates every 12 hours via cron
- Zero manual maintenance

### For Job Seekers - Database Search

```
Login with GitHub
    ↓
Upload resume (PDF, max 10MB)
    ↓
AI extracts skills & experience (cached)
    ↓
Fetch jobs from database companies
    ↓
AI matches against 50 jobs
    ↓
Get top 3 matches with scores
    ↓
Expand to 10 matches (uses cache)
    ↓
Click to apply on company site
```

**Key Features:**

- AI resume analysis (300 tokens, cached after first use)
- Multi-model fallback (4 free AI models)
- Smart caching (75% token savings on subsequent searches)
- Match scoring (60%+ threshold)
- 50 jobs analyzed per request
- One search per day
- Expandable results (3 → 10 matches)

### For Job Seekers - Web Search

```
Login with GitHub
    ↓
Upload resume (PDF, max 10MB)
    ↓
AI extracts skills & experience (cached)
    ↓
Exa searches web with semantic query
    ↓
Filter YC/product company jobs
    ↓
Fetch jobs from discovered careers pages
    ↓
AI matches against 50 jobs
    ↓
Get top 3 matches with scores
    ↓
Expand to 10 matches (uses cache)
    ↓
Click to apply on company site
```

**Key Features:**

- Exa neural search (30 results)
- YC/product company filtering
- Real-time job discovery
- Smart caching (web jobs + resume data)
- One search per day
- Access to thousands of online jobs

## AI Optimization

### Multi-Model Fallback System

The platform uses a 4-tier fallback system for maximum reliability:

1. **Groq (Llama 3.1 8B)** - Primary, fastest
2. **OpenRouter (DeepSeek R1)** - Fallback #1
3. **OpenRouter (Qwen 2.5 72B)** - Fallback #2
4. **OpenRouter (Llama 3.3 70B)** - Fallback #3

### Token Optimization

| Operation          | First Request | Cached Request | Savings |
| ------------------ | ------------- | -------------- | ------- |
| Resume Analysis    | 300 tokens    | 0 tokens       | 100%    |
| Job Matching       | 700 tokens    | 700 tokens     | 0%      |
| **Total**          | **1,000**     | **700**        | **30%** |
| **Per 3 Requests** | **3,000**     | **2,100**      | **30%** |

### Performance Improvements

- **50 jobs** analyzed per request (vs 10 previously)
- **1,000 max tokens** for detailed match explanations (vs 300)
- **Cached resume data** reduces repeat API calls by 75%
- **Cached web jobs** eliminates redundant Exa searches

## Usage Limits

| Limit Type        | Value                 |
| ----------------- | --------------------- |
| Database Search   | 1 per day per user    |
| Web Search        | 1 per day per user    |
| Company Listings  | 1 active per user     |
| Resume Size       | Max 10MB              |
| Match Results     | 3-10 jobs             |
| Job Count Refresh | Every 12 hours (cron) |

## Search Modes Comparison

| Feature           | Database Search       | Web Search (Exa)      |
| ----------------- | --------------------- | --------------------- |
| **Job Source**    | Platform companies    | Entire internet       |
| **Job Count**     | Curated (ATS-based)   | Thousands online      |
| **Quality**       | Verified companies    | Variable quality      |
| **Freshness**     | Auto-updated (12h)    | Real-time             |
| **Daily Limit**   | 1 search              | 1 search              |
| **Results**       | 3-10 matches          | 3-10 matches          |
| **Match Scoring** | AI-powered (60%+ min) | AI-powered (60%+ min) |
| **Caching**       | Resume + Jobs         | Resume + Jobs         |

## Architecture Highlights

### Cron Job System

- **Frequency**: Every 12 hours
- **Process**: Fetch all companies → Detect ATS → Update job counts
- **Fallback**: Tries URL → HTML → API variations
- **Error Handling**: Sets `job_count: 0` on failure

### Resume Caching Flow

```
First Upload → Extract PDF → AI Analysis → Cache in state
    ↓
Subsequent Requests → Skip extraction → Skip AI → Use cache → 75% token savings
```

### Company Submission Flow

```
Submit → Create DB entry (job_count: 0)
    ↓
Trigger Function → Detect ATS → Fetch jobs
    ↓
Wait for completion → Read updated job_count
    ↓
If 0 jobs → Delete entry + Show error
If >0 jobs → Success toast + Refresh list
```

## Environment Variables

```env
APPWRITE_ENDPOINT=
APPWRITE_PROJECT_ID=
APPWRITE_API_KEY=
DATABASE_ID=
COMPANIES_COLLECTION_ID=
RESUMES_COLLECTION_ID=
BUCKET_ID=
COMPANIES_FUNCTION_ID=

GROQ_API_KEY=
OPENROUTER_API_KEY=
GOOGLE_API_KEY=
EXA_API_KEY=
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Author

Created by [Abhi Varde](https://abhivarde.in)

---

<div align="center">
  <p>Made with ❤️ using Next.js, AI, and Exa</p>
  <p>
    <a href="https://github.com/sponsors/AbhiVarde">Sponsor</a> •
    <a href="https://buymeacoffee.com/abhivarde9h">Buy Me a Coffee</a>
  </p>
</div>
