import { describe, it, expect } from 'vitest';
import {
  CodeQualityResultSchema,
  TestCoverageResultSchema,
  RefactoringSuggestionSchema,
  CodeQualityResultJSONSchema,
  TestCoverageResultJSONSchema,
  RefactoringSuggestionJSONSchema
} from '../src/types/analysis-results';
import {
  ReviewReportSchema,
  ReviewReportJSONSchema
} from '../src/types/report-types';
import { withRetry, withTimeout, ReviewError, ErrorCodes, isReviewError, formatError } from '../src/utils/error-handler';
import { RateLimiter } from '../src/utils/rate-limiter';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const validCodeQualityResult = {
  file: 'src/utils/calculator.ts',
  issues: [
    {
      line: 42,
      severity: 'high' as const,
      category: 'security' as const,
      description: 'User input is concatenated directly into a SQL query.',
      suggestion: 'Use a parameterized query instead of string concatenation.'
    }
  ],
  overallScore: 78,
  summary: 'The file has one high-severity SQL injection risk; otherwise reasonably maintainable.'
};

const validTestCoverageResult = {
  file: 'src/utils/calculator.ts',
  hasTests: true,
  testFiles: ['src/utils/calculator.test.ts'],
  untestedPaths: [
    {
      type: 'edge-case' as const,
      location: 'divide()',
      priority: 'high' as const,
      reasoning: 'Division by zero is not covered by any existing test.',
      suggestedTest: 'Test that divide(10, 0) throws a RangeError.'
    }
  ],
  coverageEstimate: 65,
  summary: 'Core paths are tested but the divide-by-zero edge case is missing coverage.'
};

const validRefactoringSuggestion = {
  file: 'src/utils/calculator.ts',
  suggestions: [
    {
      type: 'extract-function' as const,
      location: 'calculateTotal()',
      impact: 'medium' as const,
      description: 'The discount logic should be extracted into its own function.',
      before: 'const total = price - (price * discount / 100);',
      after: 'const total = applyDiscount(price, discount);',
      benefits: 'Improves readability and makes the discount logic independently testable.'
    }
  ],
  summary: 'One moderate-impact extraction opportunity identified.'
};

function buildValidReviewReport() {
  return {
    pullRequest: { owner: 'airaamane', repo: 'simple-todo-app', number: 1 },
    fileReviews: [
      {
        file: 'src/utils/calculator.ts',
        codeQuality: validCodeQualityResult,
        testCoverage: validTestCoverageResult,
        refactorings: validRefactoringSuggestion
      }
    ],
    summary: {
      totalFiles: 1,
      overallScore: 78,
      criticalIssues: 0,
      highPriorityTests: 1,
      refactoringOpportunities: 1
    },
    recommendations: [
      {
        priority: 'high' as const,
        category: 'Security',
        description: 'Fix the SQL injection risk before merging.',
        files: ['src/utils/calculator.ts']
      }
    ],
    metadata: {
      analyzedAt: new Date().toISOString(),
      duration: 12345,
      agentVersions: { orchestrator: '1.0.0' }
    }
  };
}

// ---------------------------------------------------------------------------
// CodeQualityResultSchema
// ---------------------------------------------------------------------------

describe('CodeQualityResultSchema', () => {
  it('accepts valid data', () => {
    expect(() => CodeQualityResultSchema.parse(validCodeQualityResult)).not.toThrow();
  });

  it('accepts an empty issues array', () => {
    const data = { ...validCodeQualityResult, issues: [] };
    const result = CodeQualityResultSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it('accepts boundary overallScore of 0', () => {
    const data = { ...validCodeQualityResult, overallScore: 0 };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(true);
  });

  it('accepts boundary overallScore of 100', () => {
    const data = { ...validCodeQualityResult, overallScore: 100 };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(true);
  });

  it('rejects overallScore above 100', () => {
    const data = { ...validCodeQualityResult, overallScore: 101 };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(false);
  });

  it('rejects overallScore below 0', () => {
    const data = { ...validCodeQualityResult, overallScore: -1 };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(false);
  });

  it('rejects an invalid severity enum value', () => {
    const data = {
      ...validCodeQualityResult,
      issues: [{ ...validCodeQualityResult.issues[0], severity: 'extreme' }]
    };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(false);
  });

  it('rejects an invalid category enum value', () => {
    const data = {
      ...validCodeQualityResult,
      issues: [{ ...validCodeQualityResult.issues[0], category: 'not-a-category' }]
    };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(false);
  });

  it('rejects missing required fields', () => {
    const { file, ...withoutFile } = validCodeQualityResult;
    expect(CodeQualityResultSchema.safeParse(withoutFile).success).toBe(false);
  });

  it('rejects wrong types (line as string instead of number)', () => {
    const data = {
      ...validCodeQualityResult,
      issues: [{ ...validCodeQualityResult.issues[0], line: 'forty-two' }]
    };
    expect(CodeQualityResultSchema.safeParse(data).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// TestCoverageResultSchema
// ---------------------------------------------------------------------------

describe('TestCoverageResultSchema', () => {
  it('accepts valid data', () => {
    expect(() => TestCoverageResultSchema.parse(validTestCoverageResult)).not.toThrow();
  });

  it('accepts hasTests: false with an empty testFiles array', () => {
    const data = { ...validTestCoverageResult, hasTests: false, testFiles: [] };
    expect(TestCoverageResultSchema.safeParse(data).success).toBe(true);
  });

  it('accepts an empty untestedPaths array', () => {
    const data = { ...validTestCoverageResult, untestedPaths: [] };
    expect(TestCoverageResultSchema.safeParse(data).success).toBe(true);
  });

  it('accepts boundary coverageEstimate of 0 and 100', () => {
    expect(TestCoverageResultSchema.safeParse({ ...validTestCoverageResult, coverageEstimate: 0 }).success).toBe(true);
    expect(TestCoverageResultSchema.safeParse({ ...validTestCoverageResult, coverageEstimate: 100 }).success).toBe(true);
  });

  it('rejects coverageEstimate out of range', () => {
    expect(TestCoverageResultSchema.safeParse({ ...validTestCoverageResult, coverageEstimate: 150 }).success).toBe(false);
  });

  it('rejects an invalid type enum on untestedPaths', () => {
    const data = {
      ...validTestCoverageResult,
      untestedPaths: [{ ...validTestCoverageResult.untestedPaths[0], type: 'module' }]
    };
    expect(TestCoverageResultSchema.safeParse(data).success).toBe(false);
  });

  it('rejects an invalid priority enum on untestedPaths', () => {
    const data = {
      ...validTestCoverageResult,
      untestedPaths: [{ ...validTestCoverageResult.untestedPaths[0], priority: 'urgent' }]
    };
    expect(TestCoverageResultSchema.safeParse(data).success).toBe(false);
  });

  it('rejects hasTests as a non-boolean', () => {
    const data = { ...validTestCoverageResult, hasTests: 'yes' };
    expect(TestCoverageResultSchema.safeParse(data).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// RefactoringSuggestionSchema
// ---------------------------------------------------------------------------

describe('RefactoringSuggestionSchema', () => {
  it('accepts valid data', () => {
    expect(() => RefactoringSuggestionSchema.parse(validRefactoringSuggestion)).not.toThrow();
  });

  it('accepts an empty suggestions array (well-structured file)', () => {
    const data = { ...validRefactoringSuggestion, suggestions: [] };
    expect(RefactoringSuggestionSchema.safeParse(data).success).toBe(true);
  });

  it('rejects an invalid type enum value', () => {
    const data = {
      ...validRefactoringSuggestion,
      suggestions: [{ ...validRefactoringSuggestion.suggestions[0], type: 'rewrite-everything' }]
    };
    expect(RefactoringSuggestionSchema.safeParse(data).success).toBe(false);
  });

  it('rejects an invalid impact enum value', () => {
    const data = {
      ...validRefactoringSuggestion,
      suggestions: [{ ...validRefactoringSuggestion.suggestions[0], impact: 'massive' }]
    };
    expect(RefactoringSuggestionSchema.safeParse(data).success).toBe(false);
  });

  it('rejects missing before/after fields', () => {
    const { before, ...incompleteSuggestion } = validRefactoringSuggestion.suggestions[0];
    const data = { ...validRefactoringSuggestion, suggestions: [incompleteSuggestion] };
    expect(RefactoringSuggestionSchema.safeParse(data).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// ReviewReportSchema
// ---------------------------------------------------------------------------

describe('ReviewReportSchema', () => {
  it('accepts a fully valid report', () => {
    const report = buildValidReviewReport();
    expect(() => ReviewReportSchema.parse(report)).not.toThrow();
  });

  it('accepts an empty fileReviews array (PR with no analyzable files)', () => {
    const report = buildValidReviewReport();
    report.fileReviews = [];
    report.summary.totalFiles = 0;
    expect(ReviewReportSchema.safeParse(report).success).toBe(true);
  });

  it('accepts an empty recommendations array', () => {
    const report = buildValidReviewReport();
    report.recommendations = [];
    expect(ReviewReportSchema.safeParse(report).success).toBe(true);
  });

  it('rejects a report missing the pullRequest field', () => {
    const report = buildValidReviewReport();
    const { pullRequest, ...withoutPR } = report;
    expect(ReviewReportSchema.safeParse(withoutPR).success).toBe(false);
  });

  it('rejects a report with an invalid recommendation priority', () => {
    const report = buildValidReviewReport();
    report.recommendations[0] = { ...report.recommendations[0], priority: 'urgent' as never };
    expect(ReviewReportSchema.safeParse(report).success).toBe(false);
  });

  it('rejects a report where pullRequest.number is a string', () => {
    const report = buildValidReviewReport();
    const malformed = {
      ...report,
      pullRequest: { ...report.pullRequest, number: '1' as never }
    };
    expect(ReviewReportSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects a fileReviews entry with an invalid nested codeQuality', () => {
    const report = buildValidReviewReport();
    report.fileReviews[0] = {
      ...report.fileReviews[0],
      codeQuality: { ...validCodeQualityResult, overallScore: 999 }
    };
    expect(ReviewReportSchema.safeParse(report).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// JSON Schema export validation (for SDK structured outputs)
// ---------------------------------------------------------------------------

describe('JSON Schema exports', () => {
  it('CodeQualityResultJSONSchema is a non-empty object with required properties', () => {
    expect(CodeQualityResultJSONSchema).toBeTypeOf('object');
    expect(CodeQualityResultJSONSchema.type).toBe('object');
    expect(CodeQualityResultJSONSchema.properties).toBeDefined();
    expect(CodeQualityResultJSONSchema.required).toEqual(
      expect.arrayContaining(['file', 'issues', 'overallScore', 'summary'])
    );
  });

  it('TestCoverageResultJSONSchema marks required properties correctly', () => {
    expect(TestCoverageResultJSONSchema.required).toEqual(
      expect.arrayContaining(['file', 'hasTests', 'testFiles', 'untestedPaths', 'coverageEstimate', 'summary'])
    );
  });

  it('RefactoringSuggestionJSONSchema marks required properties correctly', () => {
    expect(RefactoringSuggestionJSONSchema.required).toEqual(
      expect.arrayContaining(['file', 'suggestions', 'summary'])
    );
  });

  it('ReviewReportJSONSchema marks top-level required properties correctly', () => {
    expect(ReviewReportJSONSchema.type).toBe('object');
    expect(ReviewReportJSONSchema.required).toEqual(
      expect.arrayContaining(['pullRequest', 'fileReviews', 'summary', 'recommendations', 'metadata'])
    );
  });

  it('ReviewReportJSONSchema does not use top-level $ref (root strategy inlines definitions)', () => {
    expect(ReviewReportJSONSchema.$ref).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Error handler utilities
// ---------------------------------------------------------------------------

describe('withRetry', () => {
  it('returns the result on first success without retrying', async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      return 'ok';
    }, 3, 10);

    expect(result).toBe('ok');
    expect(calls).toBe(1);
  });

  it('retries on failure and eventually succeeds', async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      if (calls < 3) throw new Error('transient failure');
      return 'recovered';
    }, 5, 1);

    expect(result).toBe('recovered');
    expect(calls).toBe(3);
  });

  it('throws ReviewError with RETRY_EXHAUSTED when all attempts fail', async () => {
    await expect(
      withRetry(async () => {
        throw new Error('always fails');
      }, 2, 1)
    ).rejects.toMatchObject({ code: ErrorCodes.RETRY_EXHAUSTED });
  });
});

describe('withTimeout', () => {
  it('resolves when the function completes before the timeout', async () => {
    const result = await withTimeout(async () => 'fast', 1000);
    expect(result).toBe('fast');
  });

  it('rejects with ReviewError AGENT_TIMEOUT when the function is too slow', async () => {
    await expect(
      withTimeout(() => new Promise(resolve => setTimeout(() => resolve('slow'), 200)), 20)
    ).rejects.toMatchObject({ code: ErrorCodes.AGENT_TIMEOUT });
  });
});

describe('ReviewError helpers', () => {
  it('isReviewError correctly identifies ReviewError instances', () => {
    const err = new ReviewError('boom', ErrorCodes.UNKNOWN_ERROR);
    expect(isReviewError(err)).toBe(true);
    expect(isReviewError(new Error('plain'))).toBe(false);
  });

  it('formatError formats a ReviewError with its code', () => {
    const err = new ReviewError('boom', ErrorCodes.AGENT_FAILED);
    expect(formatError(err)).toBe('[AGENT_FAILED] boom');
  });

  it('formatError formats a plain Error by message', () => {
    expect(formatError(new Error('plain failure'))).toBe('plain failure');
  });
});

// ---------------------------------------------------------------------------
// Rate limiter
// ---------------------------------------------------------------------------

describe('RateLimiter', () => {
  it('allows requests under the concurrent and rate limits', () => {
    const limiter = new RateLimiter({ maxConcurrent: 2, maxRequestsPerMinute: 10, maxTokensPerMinute: 10000 });
    expect(limiter.canProceed(100)).toBe(true);
  });

  it('blocks further requests once maxConcurrent is reached', async () => {
    const limiter = new RateLimiter({ maxConcurrent: 1, maxRequestsPerMinute: 10, maxTokensPerMinute: 10000 });
    await limiter.acquire(100);
    expect(limiter.canProceed(100)).toBe(false);
    limiter.release();
    expect(limiter.canProceed(100)).toBe(true);
  });

  it('blocks further requests once maxTokensPerMinute would be exceeded', async () => {
    const limiter = new RateLimiter({ maxConcurrent: 10, maxRequestsPerMinute: 10, maxTokensPerMinute: 500 });
    await limiter.acquire(400);
    limiter.release();
    expect(limiter.canProceed(200)).toBe(false);
  });

  it('reports accurate status via getStatus()', async () => {
    const limiter = new RateLimiter({ maxConcurrent: 5, maxRequestsPerMinute: 10, maxTokensPerMinute: 1000 });
    await limiter.acquire(300);
    const status = limiter.getStatus();
    expect(status.requestsInWindow).toBe(1);
    expect(status.tokensInWindow).toBe(300);
    limiter.release();
  });
});
