import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { CodeReviewOrchestrator } from './orchestrator.js';
import { ReportGenerator } from './utils/report-generator.js';
import { logger } from './utils/logger.js';
import { formatError, isReviewError } from './utils/error-handler.js';

// Load environment variables
dotenv.config();

/**
 * Main entry point for the Claude Multi-Agent Code Review System
 * Usage: npm run dev <owner> <repo> <pr-number>
 */
async function main() {
  const [owner, repo, prStr] = process.argv.slice(2);

  // --- Validate command line arguments ---
  if (!owner || !repo || !prStr) {
    console.error('Usage: npm run dev -- <owner> <repo> <pr-number>');
    console.error('Example: npm run dev -- airaamane simple-todo-app 1');
    process.exit(1);
  }

  const prNumber = parseInt(prStr, 10);

  if (isNaN(prNumber) || prNumber <= 0 || String(prNumber) !== prStr.trim()) {
    console.error(`Invalid PR number: "${prStr}". PR number must be a positive integer.`);
    process.exit(1);
  }

  // --- Validate authentication (choose ONE method) ---
  const hasAnthropicAPI = !!process.env.ANTHROPIC_API_KEY;
  const hasAWSCredentials = !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY
  );

  if (hasAWSCredentials && !process.env.AWS_REGION) {
    console.error('AWS credentials detected but AWS_REGION is not set.');
    console.error('Set AWS_REGION in your .env file to use AWS Bedrock authentication.');
    process.exit(1);
  }

  if (!hasAnthropicAPI && !hasAWSCredentials) {
    console.error('Authentication required. Set one of:');
    console.error('  - ANTHROPIC_API_KEY, or');
    console.error('  - AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY + AWS_REGION');
    process.exit(1);
  }

  if (hasAnthropicAPI) {
    console.log('🔐 Using Anthropic API authentication');
  } else {
    console.log('🔐 Using AWS Bedrock authentication');
  }

  // --- Validate ANTHROPIC_MODEL environment variable ---
  if (!process.env.ANTHROPIC_MODEL) {
    console.error('ANTHROPIC_MODEL environment variable is required.');
    console.error('  - For Anthropic API, e.g.: ANTHROPIC_MODEL=claude-sonnet-4-5-20250929');
    console.error('  - For AWS Bedrock, e.g.: ANTHROPIC_MODEL=us.anthropic.claude-sonnet-4-5-20250929-v1:0');
    process.exit(1);
  }

  logger.info(`Reviewing pull request ${owner}/${repo}#${prNumber}`);

  try {
    // --- Create orchestrator instance ---
    const orchestrator = new CodeReviewOrchestrator();

    // --- Run the review ---
    const report = await orchestrator.reviewPullRequest(owner, repo, prNumber);

    // --- Generate formatted reports ---
    const reportGenerator = new ReportGenerator();

    const outputDir = path.resolve(process.cwd(), 'reports');
    fs.mkdirSync(outputDir, { recursive: true });

    const baseFilename = `${owner}_${repo}_${prNumber}`;

    const jsonPath = path.join(outputDir, `${baseFilename}.json`);
    const mdPath = path.join(outputDir, `${baseFilename}.md`);
    const htmlPath = path.join(outputDir, `${baseFilename}.html`);

    fs.writeFileSync(jsonPath, reportGenerator.generateJSONReport(report), 'utf-8');
    fs.writeFileSync(mdPath, reportGenerator.generateMarkdownReport(report), 'utf-8');
    fs.writeFileSync(htmlPath, reportGenerator.generateHTMLReport(report), 'utf-8');

    console.log('✅ Review complete. Reports saved to:');
    console.log(`   - ${jsonPath}`);
    console.log(`   - ${mdPath}`);
    console.log(`   - ${htmlPath}`);
  } catch (error) {
    if (isReviewError(error)) {
      console.error(`❌ Review failed: ${formatError(error)}`);
    } else {
      console.error(`❌ Unexpected error: ${formatError(error)}`);
    }
    process.exit(1);
  }
}

main();
