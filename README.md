<div align="left">
  <img src="https://github.com/user-attachments/assets/bf505bae-87f8-4b23-aa98-21447edab575" alt="Jobs Logo" width="80" height="80" />
  
  <h1>Jobs - AI-Powered Job Matching Platform</h1>

  <p>
    Semantic job matching powered by AI. Upload your resume, find your perfect opportunity.
  </p>
</div>

## Overview

**Jobs** is an AI-powered job matching platform with dual search capabilities. Companies submit their careers page URL for automatic job extraction, job seekers upload resumes, and intelligent AI finds the perfect matches—either from our curated database or across the entire web using Exa's semantic search.

**Live Demo:** [jobs.abhivarde.in](https://jobs.abhivarde.in)

## Why Jobs?

Traditional job boards require endless scrolling and manual filtering. Jobs solves this by using AI to understand your skills, experience, and career goals from any field—whether you're a software engineer, designer, mechanical engineer, or any other professional—then automatically matches you with the top opportunities.

## Features

| Feature                    | Description                                                                       |
| -------------------------- | --------------------------------------------------------------------------------- |
| **Dual Search Modes**      | Search our curated database or explore thousands of jobs across the web           |
| **AI Resume Analysis**     | Automatically extracts skills, experience, and qualifications from any profession |
| **Semantic Job Matching**  | Uses AI to understand context and relevance, not just keyword matching            |
| **Live Match Streaming**   | Real-time AI analysis with step-by-step progress visualization                    |
| **Top Matches**            | Get 3-10 best matches based on your profile                                       |
| **Match Scoring**          | Clear percentage-based scoring for each opportunity                               |
| **Direct Company Links**   | One-click access to company websites and application pages                        |
| **Daily Searches**         | One database search + one web search per day                                      |
| **Smart PDF Parsing**      | Extracts text from any resume format automatically                                |
| **Multi-Industry Support** | Works for all professions and industries                                          |
| **GitHub Authentication**  | Secure login via Appwrite OAuth                                                   |
| **Auto Job Updates**       | Companies submit URL once, jobs auto-refresh every 12 hours                       |
| **Zero Maintenance**       | AI-powered extraction, no manual file uploads needed                              |

## Tech Stack

| Component          | Technology                                         |
| ------------------ | -------------------------------------------------- |
| **Framework**      | [Next.js 15](https://nextjs.org)                   |
| **AI Model**       | [Groq (Llama 3.3 70B)](https://groq.com)           |
| **Web Search**     | [Exa AI](https://exa.ai)                           |
| **Web Scraping**   | [Exa AI](https://exa.ai)                           |
| **Backend**        | [Appwrite](https://appwrite.io)                    |
| **Automation**     | Appwrite Functions (cron)                          |
| **Database**       | Appwrite Database                                  |
| **Storage**        | Appwrite Storage                                   |
| **Authentication** | Appwrite OAuth (GitHub)                            |
| **PDF Parser**     | [pdf2json](https://www.npmjs.com/package/pdf2json) |
| **UI Components**  | [shadcn/ui](https://ui.shadcn.com)                 |
| **Styling**        | [Tailwind CSS](https://tailwindcss.com)            |
| **Notifications**  | [Sonner](https://sonner.emilkowal.ski)             |

## How It Works

### For Companies

```
Login with GitHub
    ↓
Submit careers page URL
    ↓
Exa AI fetches page content
    ↓
Groq AI extracts job listings
    ↓
Jobs published to database
    ↓
Auto-refresh every 12 hours
```

**Key Features:**

- One-time URL submission
- Automatic updates every 12 hours
- AI handles all extraction
- Zero manual maintenance

### For Job Seekers - Database Search

```
Login with GitHub
    ↓
Upload resume (PDF)
    ↓
AI extracts skills & experience
    ↓
Searches company database
    ↓
Get top 3-10 matches with scores
    ↓
Click to apply
```

**Key Features:**

- Works for any profession
- Curated job listings
- One search per day
- Smart match scoring

### For Job Seekers - Web Search

```
Login with GitHub
    ↓
Upload resume (PDF)
    ↓
AI extracts skills & experience
    ↓
Exa searches entire web
    ↓
Get top 3-10 matches with scores
    ↓
Click to apply
```

**Key Features:**

- Access thousands of jobs online
- Real-time listings
- One search per day
- AI-powered web search

## Usage Limits

- **Database Search**: 1 per day per user
- **Web Search**: 1 per day per user
- **Company Listings**: 1 active listing per company (auto-updates)
- **Resume Size**: Max 10MB

## Search Modes Comparison

| Feature         | Database Search    | Web Search (Exa) |
| --------------- | ------------------ | ---------------- |
| **Job Source**  | Platform companies | Entire internet  |
| **Job Count**   | Curated listings   | Thousands online |
| **Quality**     | Verified companies | Variable quality |
| **Freshness**   | Auto-updated (12h) | Real-time        |
| **Daily Limit** | 1 search           | 1 search         |
| **Results**     | 3-10 matches       | 3-10 matches     |

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Author

Created by [Abhi Varde](https://abhivarde.in)

---

<div align="center">
  <p>Made with ❤️ using Next.js, AI, and Exa</p>
</div>
