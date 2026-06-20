import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { CODE_QUALITY_ANALYZER_PROMPT } from '../prompts/code-quality-analyzer.prompt.js';

/**
 * Code Quality Analyzer Subagent
 *
 * Analyzes code for security vulnerabilities, performance issues, and
 * maintainability concerns. Leverages Claude Skills (javascript-best-practices,
 * typescript-patterns, security-analysis) for specialized, language-aware analysis.
 */
export const codeQualityAnalyzer: AgentDefinition = {
  description:
    'Analyzes source code files for security vulnerabilities, performance bottlenecks, ' +
    'and maintainability issues. Use this agent whenever a pull request changes or adds ' +
    'JavaScript or TypeScript source files and you need a security/quality assessment ' +
    'with file-level findings, line numbers, and severity ratings.',
  tools: ['Read', 'Grep', 'Glob', 'Skill'],
  model: 'inherit',
  prompt: CODE_QUALITY_ANALYZER_PROMPT
};
