export function validateJobsMarkdown(content) {
  const errors = [];
  const warnings = [];

  const requiredHeaderRegex = /^# Jobs at .+$/m;
  if (!requiredHeaderRegex.test(content)) {
    errors.push("Missing required header: '# Jobs at [Company Name]'");
  }

  const companyWebsiteRegex = />\s*\*\*Company Website:\*\*\s+https?:\/\/.+$/m;
  if (!companyWebsiteRegex.test(content)) {
    errors.push("Missing required field: 'Company Website' in header");
  }

  const locationRegex = />\s*\*\*Location:\*\*\s+.+$/m;
  if (!locationRegex.test(content)) {
    warnings.push("Missing recommended field: 'Location' in header");
  }

  const lastUpdatedRegex = />\s*\*\*Last Updated:\*\*\s+.+$/m;
  if (!lastUpdatedRegex.test(content)) {
    warnings.push("Missing recommended field: 'Last Updated' in header");
  }

  const jobTitleMatches = content.match(/^##\s+(?!#)(.+)$/gm);
  if (!jobTitleMatches || jobTitleMatches.length === 0) {
    errors.push("No jobs found. Use '## Job Title' format for each position");
  }

  const requiredJobFields = [
    { regex: /\*\*Location:\*\*/g, name: "Location" },
    { regex: /\*\*Type:\*\*/g, name: "Type" },
    { regex: /\*\*Experience:\*\*/g, name: "Experience" },
    { regex: /###\s+Requirements/g, name: "Requirements section" },
    { regex: /###\s+Responsibilities/g, name: "Responsibilities section" },
    { regex: /###\s+Apply/g, name: "Apply section" },
  ];

  requiredJobFields.forEach((field) => {
    const matches = content.match(field.regex);
    const jobCount = jobTitleMatches ? jobTitleMatches.length : 0;
    if (!matches || matches.length < jobCount) {
      warnings.push(`Some jobs missing field: ${field.name}`);
    }
  });

  const applyUrls = content.match(/###\s+Apply\s+\[?(.+?)\]?$/gm);
  if (applyUrls) {
    applyUrls.forEach((url) => {
      if (!url.includes("http") && !url.includes("@")) {
        warnings.push("Apply section should contain URL or email");
      }
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    jobCount: jobTitleMatches ? jobTitleMatches.length : 0,
  };
}

export function getValidationMessage(result) {
  if (result.isValid && result.warnings.length === 0) {
    return {
      type: "success",
      message: `Valid format! Found ${result.jobCount} job(s).`,
    };
  }

  if (!result.isValid) {
    return {
      type: "error",
      message: `Invalid format:\n${result.errors.join("\n")}`,
    };
  }

  return {
    type: "warning",
    message: `Format accepted with ${result.warnings.length} warning(s):\n${result.warnings.join("\n")}`,
  };
}
