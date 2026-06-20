import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { TEST_COVERAGE_ANALYZER_PROMPT } from '../prompts/test-coverage-analyzer.prompt.js';

/**
 * Test Coverage Analyzer Subagent
 *
 * Evaluates test completeness by comparing source files against their
 * corresponding test files, identifies untested functions/branches/edge cases,
 * and suggests specific, actionable test cases.
 */
export const testCoverageAnalyzer: AgentDefinition = {
  description:
    'Identifies functions, classes, and branches without test coverage in a ' +
    'changed source file, and suggests specific test cases with meaningful assertions. ' +
    'Use this agent whenever a pull request changes source code and you need to assess ' +
    'whether the change is adequately tested.',
  tools: ['Read', 'Grep', 'Glob', 'Skill'],
  model: 'inherit',
  prompt: TEST_COVERAGE_ANALYZER_PROMPT
};
