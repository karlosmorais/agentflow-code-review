import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { REFACTORING_SUGGESTER_PROMPT } from '../prompts/refactoring-suggester.prompt.js';

/**
 * Refactoring Suggester Subagent
 *
 * Identifies opportunities to apply design patterns, modernize language
 * features, extract methods/classes, and remove dead or redundant code.
 */
export const refactoringSuggester: AgentDefinition = {
  description:
    'Identifies refactoring opportunities in a source file: design pattern ' +
    'improvements, modernization to current language features, extract method/class ' +
    'candidates, and dead or redundant code. Use this agent whenever a pull request ' +
    'changes source code and you need structural improvement suggestions with ' +
    'before/after code examples.',
  tools: ['Read', 'Grep', 'Glob', 'Skill'],
  model: 'inherit',
  prompt: REFACTORING_SUGGESTER_PROMPT
};
