/**
 * Smoke test for the report generation pipeline.
 *
 * This does NOT call the Claude Agent SDK or any external API. It feeds a
 * realistic, schema-valid ReviewReport through ReportGenerator to confirm
 * the JSON/Markdown/HTML output pipeline works end-to-end before running
 * the real orchestrator against the Anthropic API.
 *
 * Usage: npx tsx scripts/smoke-test-reports.ts
 */
import * as fs from 'fs';
import * as path from 'path';
import { ReviewReportSchema } from '../src/types/report-types.js';
import { ReportGenerator } from '../src/utils/report-generator.js';

const sampleReport = {
  pullRequest: { owner: 'airaamane', repo: 'simple-todo-app', number: 1 },
  fileReviews: [
    {
      file: 'src/utils/todoHelpers.js',
      codeQuality: {
        file: 'src/utils/todoHelpers.js',
        issues: [
          {
            line: 14,
            severity: 'high' as const,
            category: 'bug-risk' as const,
            description: 'Loose equality (==) used to compare todo.id against a route param, which is a string.',
            suggestion: 'Use strict equality (===) and coerce both sides to the same type explicitly.'
          },
          {
            line: 27,
            severity: 'medium' as const,
            category: 'maintainability' as const,
            description: 'Duplicate filtering logic also appears in todoList.js.',
            suggestion: 'Extract a shared filterActiveTodos() helper used by both files.'
          }
        ],
        overallScore: 72,
        summary: 'Generally clean utility file with one bug-risk equality issue and one duplication concern.'
      },
      testCoverage: {
        file: 'src/utils/todoHelpers.js',
        hasTests: false,
        testFiles: [],
        untestedPaths: [
          {
            type: 'function' as const,
            location: 'filterActiveTodos()',
            priority: 'high' as const,
            reasoning: 'Core filtering logic with no test file found anywhere in the repository.',
            suggestedTest: 'Test that filterActiveTodos([{done:true},{done:false}]) returns only the incomplete todo.'
          }
        ],
        coverageEstimate: 0,
        summary: 'No test file exists for this module; all exported functions are untested.'
      },
      refactorings: {
        file: 'src/utils/todoHelpers.js',
        suggestions: [
          {
            type: 'extract-function' as const,
            location: 'filterActiveTodos() / todoList.js',
            impact: 'medium' as const,
            description: 'Duplicate filtering logic should be extracted into a single shared helper.',
            before: '// todoHelpers.js\ntodos.filter(t => !t.done);\n\n// todoList.js\ntodos.filter(t => t.done === false);',
            after: 'import { filterActiveTodos } from "./todoHelpers.js";\nfilterActiveTodos(todos);',
            benefits: 'Removes duplication and ensures both call sites stay in sync if the filtering rule changes.'
          }
        ],
        summary: 'One medium-impact extraction opportunity to remove cross-file duplication.'
      }
    }
  ],
  summary: {
    totalFiles: 1,
    overallScore: 72,
    criticalIssues: 0,
    highPriorityTests: 1,
    refactoringOpportunities: 1
  },
  recommendations: [
    {
      priority: 'high' as const,
      category: 'Bug Risk',
      description: 'Fix the loose equality comparison in todoHelpers.js before merging, since it can cause incorrect todo lookups.',
      files: ['src/utils/todoHelpers.js']
    },
    {
      priority: 'medium' as const,
      category: 'Code Structure',
      description: 'Consolidate the duplicated active-todo filtering logic into a single shared helper.',
      files: ['src/utils/todoHelpers.js', 'src/utils/todoList.js']
    }
  ],
  metadata: {
    analyzedAt: new Date().toISOString(),
    duration: 48213,
    agentVersions: {
      orchestrator: '1.0.0',
      'code-quality-analyzer': '1.0.0',
      'test-coverage-analyzer': '1.0.0',
      'refactoring-suggester': '1.0.0'
    }
  }
};

function main() {
  console.log('Validating sample report against ReviewReportSchema...');
  const result = ReviewReportSchema.safeParse(sampleReport);

  if (!result.success) {
    console.error('❌ Sample report failed schema validation:');
    console.error(result.error.issues);
    process.exit(1);
  }

  console.log('✅ Schema validation passed.');

  const generator = new ReportGenerator();
  const outputDir = path.resolve(process.cwd(), 'reports');
  fs.mkdirSync(outputDir, { recursive: true });

  const baseFilename = '_smoke-test-sample';

  const jsonPath = path.join(outputDir, `${baseFilename}.json`);
  const mdPath = path.join(outputDir, `${baseFilename}.md`);
  const htmlPath = path.join(outputDir, `${baseFilename}.html`);

  fs.writeFileSync(jsonPath, generator.generateJSONReport(result.data), 'utf-8');
  fs.writeFileSync(mdPath, generator.generateMarkdownReport(result.data), 'utf-8');
  fs.writeFileSync(htmlPath, generator.generateHTMLReport(result.data), 'utf-8');

  console.log('✅ Generated sample reports:');
  console.log(`   - ${jsonPath}`);
  console.log(`   - ${mdPath}`);
  console.log(`   - ${htmlPath}`);

  // Basic sanity checks on the generated output
  const jsonContent = fs.readFileSync(jsonPath, 'utf-8');
  JSON.parse(jsonContent); // throws if invalid JSON

  const htmlContent = fs.readFileSync(htmlPath, 'utf-8');
  if (!htmlContent.startsWith('<!DOCTYPE html>')) {
    throw new Error('HTML report does not start with a valid DOCTYPE declaration.');
  }

  console.log('✅ JSON parses correctly and HTML has a valid DOCTYPE. Pipeline confirmed working.');
}

main();
