<div align="left">
  <img src="https://github.com/user-attachments/assets/bf505bae-87f8-4b23-aa98-21447edab575" alt="Jobs Logo" width="80" height="80" />
  
  <h1>Jobs - AI-Powered Job Matching Platform</h1>

  
  <p>
    Semantic job matching powered by AI. Upload your resume, find your perfect opportunity.
  </p>
</div>

## Overview

**Jobs** is an AI-powered job matching platform with dual search capabilities. Companies post their openings, job seekers upload resumes, and intelligent AI finds the perfect matches—either from our curated database or across the entire web using Exa's semantic search.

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
| **Company Management**     | Companies can post, edit, and delete their listings                               |

## Tech Stack

| Component          | Technology                                         |
| ------------------ | -------------------------------------------------- |
| **Framework**      | [Next.js 15](https://nextjs.org)                   |
| **AI Model**       | [Groq (Llama 3.3 70B)](https://groq.com)           |
| **Web Search**     | [Exa AI](https://exa.ai)                           |
| **Backend**        | [Appwrite](https://appwrite.io)                    |
| **Database**       | Appwrite Database                                  |
| **Storage**        | Appwrite Storage                                   |
| **Authentication** | Appwrite OAuth (GitHub)                            |
| **PDF Parser**     | [pdf2json](https://www.npmjs.com/package/pdf2json) |
| **UI Components**  | [shadcn/ui](https://ui.shadcn.com)                 |
| **Styling**        | [Tailwind CSS](https://tailwindcss.com)            |
| **Notifications**  | [Sonner](https://sonner.emilkowal.ski)             |

## How It Works

### Flow 1: Company - Post Job Listing

```
Login with GitHub
         ↓
Click "Add Job Listing"
         ↓
Enter company details:
  • Company name
  • Company website
  • Number of openings
  • Upload job description (md file)
         ↓
Job posted to database
         ↓
Visible to all job seekers
         ↓
Can edit or delete anytime
```

**Key Features:**

- One listing per company (edit to update)
- Your listing appears first in table
- Simple text file upload for job descriptions
- Instant visibility to job seekers

### Flow 2: Job Seeker - Database Search

```
Login with GitHub
         ↓
Navigate to "Job Seekers" tab
         ↓
Select "Database Search"
         ↓
Upload resume (PDF)
         ↓
AI Analysis:
  • Extracts skills and experience
  • Identifies your role and industry
  • Searches company database
  • Computes match scores
         ↓
Get top 3-10 matching jobs
         ↓
Click company website to apply
         ↓
Can expand to see more results (up to 10)
```

**Key Features:**

- Works for ANY profession (not just tech)
- AI extracts your skills automatically
- Limited to jobs posted on platform
- One search per day

### Flow 3: Job Seeker - Web Search

```
Login with GitHub
         ↓
Navigate to "Job Seekers" tab
         ↓
Select "Web Search (Exa AI)"
         ↓
Upload resume (PDF)
         ↓
AI Analysis:
  • Extracts skills and experience
  • Identifies your role and industry
  • Searches entire web with Exa
  • Filters job-related content
  • Computes match scores
         ↓
Get top 3-10 matching jobs from web
         ↓
Click links to apply directly
         ↓
Can expand to see more results (up to 10)
```

**Key Features:**

- Access thousands of jobs online
- AI-powered web search with Exa
- Real-time job listings
- One search per day

## Analysis Process

### Resume Analysis (Both Modes)

1. **PDF Upload**: Resume uploaded to Appwrite Storage
2. **Text Extraction**: pdf2json extracts all text content
3. **AI Skill Extraction**: Groq AI identifies:
   - Top 5-7 key skills (technical and soft skills)
   - Years of experience
   - Current/most recent job title
   - Industry/field
4. **Smart Matching**: AI understands context beyond keywords

### Database Search Mode

1. Fetches all jobs from Appwrite database
2. AI compares resume against each job
3. Scores based on skills, experience, and role fit
4. Returns top 3-10 matches with explanations

### Web Search Mode

1. Constructs intelligent search query from resume
2. Exa AI searches the entire web
3. Filters for job-related URLs and content
4. AI ranks all findings
5. Returns top 3-10 matches with explanations

## Usage Limits

- **Database Search**: 1 per day per user
- **Web Search**: 1 per day per user
- **Company Listings**: 1 active listing per company (can edit)
- **Resume Size**: Max 10MB
- **Job Description**: Text files only

## Features Comparison

| Feature         | Database Search      | Web Search (Exa) |
| --------------- | -------------------- | ---------------- |
| **Job Source**  | Platform companies   | Entire internet  |
| **Job Count**   | Limited to database  | Thousands online |
| **Quality**     | Curated listings     | Variable quality |
| **Freshness**   | Updated by companies | Real-time        |
| **Daily Limit** | 1 search             | 1 search         |
| **Results**     | 3-10 matches         | 3-10 matches     |

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Author

Created by [Abhi Varde](https://abhivarde.in)

---

<div align="center">
  <p>Made with ❤️ using Next.js, AI, and Exa</p>
</div>
