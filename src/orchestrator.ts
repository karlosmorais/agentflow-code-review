import { query } from '@anthropic-ai/claude-agent-sdk';
import type { Options, SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { ReviewReport, ReviewReportSchema, ReviewReportJSONSchema } from './types/report-types.js';
import { codeQualityAnalyzer, testCoverageAnalyzer, refactoringSuggester } from './agents/index.js';
import { buildOrchestratorPrompt } from './prompts/orchestrator.prompt.js';
import { mcpServersConfig } from './config/mcp.config.js';
import { logger } from './utils/logger.js';
import { withRetry, withTimeout, ReviewError, ErrorCodes, formatError } from './utils/error-handler.js';

/**
 * Orchestrator configuration options
 */
export interface OrchestratorOptions {
  /** Maximum agentic turns allowed for the full multi-agent review (default: 60) */
  maxTurns?: number;
  /** Overall timeout in milliseconds for a single review (default: 600000 / 10 minutes) */
  timeoutMs?: number;
  /** Number of retry attempts if the orchestrator run fails outright (default: 2) */
  maxRetries?: number;
}

const DEFAULT_MAX_TURNS = 60;
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_MAX_RETRIES = 2;

/**
 * Main Code Review Orchestrator
 * Coordinates subagents to analyze pull requests and generate comprehensive reports
 */
export class CodeReviewOrchestrator {
  private readonly maxTurns: number;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(options: OrchestratorOptions = {}) {
    this.maxTurns = options.maxTurns ?? DEFAULT_MAX_TURNS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  }

  /**
   * Review a pull request using parallel subagent analysis
   * @param owner - Repository owner
   * @param repo - Repository name
   * @param prNumber - Pull request number
   * @returns Complete review report
   */
  async reviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    const startedAt = Date.now();

    logger.info(`Starting review for ${owner}/${repo}#${prNumber}`);

    const runOnce = () =>
      withTimeout(
        () => this.runOrchestratorQuery(owner, repo, prNumber),
        this.timeoutMs,
        `Review of ${owner}/${repo}#${prNumber} timed out after ${this.timeoutMs}ms`
      );

    try {
      const report = await withRetry(runOnce, this.maxRetries, 2000);

      const elapsed = Date.now() - startedAt;
      logger.info(`Completed review for ${owner}/${repo}#${prNumber} in ${elapsed}ms`);

      return report;
    } catch (error) {
      logger.error(`Review failed for ${owner}/${repo}#${prNumber}: ${formatError(error)}`);
      throw error;
    }
  }

  /**
   * Run a single attempt of the orchestrator query against the Claude Agent SDK,
   * iterate the streamed messages, and validate the final structured output.
   */
  private async runOrchestratorQuery(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    const startedAt = Date.now();

    const options: Options = {
      model: process.env.ANTHROPIC_MODEL,
      maxTurns: this.maxTurns,
      permissionMode: 'bypassPermissions',
      mcpServers: {
        github: mcpServersConfig.github,
        eslint: mcpServersConfig.eslint
      },
      allowedTools: [
        'Task',
        'Read',
        'Grep',
        'Glob',
        'Skill',
        'mcp__github__pull_request_read',
        'mcp__github__get_file_contents',
        'mcp__eslint__lint-files'
      ],
      agents: {
        'code-quality-analyzer': codeQualityAnalyzer,
        'test-coverage-analyzer': testCoverageAnalyzer,
        'refactoring-suggester': refactoringSuggester
      },
      outputFormat: {
        type: 'json_schema',
        schema: ReviewReportJSONSchema
      }
    };

    const prompt = buildOrchestratorPrompt(owner, repo, prNumber);

    let structuredOutput: unknown;
    let sawError = false;
    let errorDetail = '';

    for await (const message of query({ prompt, options })) {
      this.logMessage(message);

      if (message.type === 'result') {
        if (message.subtype === 'success') {
          structuredOutput = message.structured_output;
        } else {
          sawError = true;
          errorDetail = `subtype=${message.subtype} errors=${JSON.stringify(
            (message as { errors?: string[] }).errors ?? []
          )}`;
        }
      }
    }

    if (sawError) {
      throw new ReviewError(
        `Agent run finished with an error result: ${errorDetail}`,
        ErrorCodes.AGENT_FAILED,
        { owner, repo, prNumber }
      );
    }

    if (!structuredOutput) {
      throw new ReviewError(
        'Agent run completed without producing structured output',
        ErrorCodes.STRUCTURED_OUTPUT_FAILED,
        { owner, repo, prNumber }
      );
    }

    const validation = ReviewReportSchema.safeParse(structuredOutput);

    if (!validation.success) {
      throw new ReviewError(
        `Structured output failed schema validation: ${validation.error.message}`,
        ErrorCodes.VALIDATION_FAILED,
        { owner, repo, prNumber, issues: validation.error.issues }
      );
    }

    const report = validation.data;

    // Ensure metadata reflects the actual measured duration of this attempt,
    // in case the model's own estimate drifted.
    report.metadata.duration = Date.now() - startedAt;

    return report;
  }

  /**
   * Log SDK stream messages at an appropriate level for observability,
   * without flooding logs with full message payloads.
   */
  private logMessage(message: SDKMessage): void {
    switch (message.type) {
      case 'system':
        if (message.subtype === 'init') {
          logger.info(
            `Session initialized: model=${message.model} agents=${(message.agents ?? []).join(', ')} mcp=${message.mcp_servers
              .map(s => `${s.name}:${s.status}`)
              .join(', ')}`
          );
        }
        break;
      case 'assistant':
        // Keep this at debug level to avoid noisy logs during multi-agent runs
        logger.debug('Assistant message received');
        break;
      case 'result':
        logger.info(
          `Result received: subtype=${message.subtype} turns=${message.num_turns} duration_ms=${message.duration_ms}`
        );
        break;
      default:
        break;
    }
  }
}

/**
 * Backwards-compatible alias used by some entry points / docs.
 */
export { CodeReviewOrchestrator as Orchestrator };
