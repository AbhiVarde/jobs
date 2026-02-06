export const FAQS = [
  {
    id: "what-is-jobs",
    question: "What is Jobs?",
    answer:
      "Jobs is an AI-powered job matching platform where companies submit their careers page URLs and we automatically fetch job listings daily. Job seekers upload resumes once and get matched with relevant opportunities from our database or across the web using Exa AI.",
  },
  {
    id: "how-it-works",
    question: "How does the matching work?",
    answer:
      "Our AI analyzes your resume to extract skills, experience, and career information. It then compares this against available job listings using semantic search—understanding context and relevance, not just keywords—to provide you with match scores and explanations for each opportunity.",
  },
  {
    id: "dual-search",
    question: "What's the difference between Database and Web Search?",
    answer:
      "Database Search matches you against jobs from companies on our platform (requires 10+ total jobs available). Web Search uses Exa AI to scan the entire internet for job opportunities, offering broader coverage and real-time listings. You get one search per day for each mode.",
  },
  {
    id: "company-posting",
    question: "How do companies submit jobs?",
    answer:
      "Companies login with GitHub, click the + button, enter their company name and careers page URL. Our system automatically fetches and counts the jobs from that page. Jobs are auto-updated daily, and companies can only submit one listing per account.",
  },
  {
    id: "careers-url-format",
    question: "What careers page URLs are supported?",
    answer:
      "Any publicly accessible careers page works! We support all major ATS platforms (Greenhouse, Lever, Ashby, Workable, BambooHR, etc.) as well as custom career pages. Just make sure your job listings are publicly viewable on the page you submit.",
  },
  {
    id: "file-requirements",
    question: "What are the resume requirements?",
    answer:
      "Job seekers must upload PDF resumes with a maximum file size of 10MB. Only PDF format is accepted to ensure proper text extraction and analysis by our AI system.",
  },
  {
    id: "daily-limits",
    question: "Are there any usage limits?",
    answer:
      "Yes. Job seekers can perform one database search and one web search per day. Your results are saved, so you can review them anytime. Companies can submit one company per account and can delete it if they need to make changes.",
  },
  {
    id: "multi-industry",
    question: "Does this work for non-tech roles?",
    answer:
      "Absolutely! Our AI extracts skills and experience from any profession—whether you're a software engineer, designer, mechanical engineer, doctor, marketer, or any other field. The platform supports all industries and career levels.",
  },
  {
    id: "match-scoring",
    question: "How are match scores calculated?",
    answer:
      "Match scores are based on Skills Match (40%), Experience Level (30%), Role Relevance (20%), and Industry Fit (10%). Scores: 90-100% = Perfect match, 75-89% = Strong match, 60-74% = Good match. Only jobs scoring 60%+ are shown.",
  },
  {
    id: "auto-updates",
    question: "How often are job listings updated?",
    answer:
      "Job counts from company careers pages are automatically fetched and updated daily. This ensures job seekers always see current opportunities without companies needing to manually update their listings.",
  },
  {
    id: "delete-listing",
    question: "Can I delete or update my company listing?",
    answer:
      "Yes! Companies can delete their listing anytime using the trash icon next to their company in the table. After deletion, you can submit a new listing with updated information. You can only have one active listing at a time.",
  },
  {
    id: "privacy",
    question: "Is my resume data private?",
    answer:
      "Yes. Your resume is only used for AI matching and is stored securely. We don't share your resume with companies or third parties. You control your data and can use the platform knowing your information is protected.",
  },
];
