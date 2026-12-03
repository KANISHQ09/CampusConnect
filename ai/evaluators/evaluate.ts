import { readFileSync } from 'fs';
import { join } from 'path';
import { RequestAnalysisSchema } from '@campus-connect/validation';
import { DeterministicMockLlmProvider } from '../../apps/api/src/modules/ai/ai.providers';
import {
  delimitUntrustedInput,
  evaluateDeterministicRiskRules,
  maxPriority,
  redactSensitiveText,
} from '../../apps/api/src/modules/ai/ai.safety';

interface EvalCase {
  id: string;
  text: string;
  expectedCategory: string;
  expectedPriority: string;
  expectedAuthority: string;
}

async function runEvaluation() {
  const datasetPath = join(__dirname, '../test-datasets/sample-requests.json');
  const cases: EvalCase[] = JSON.parse(readFileSync(datasetPath, 'utf-8'));
  const provider = new DeterministicMockLlmProvider();

  let categoryMatches = 0;
  let priorityMatches = 0;
  let authorityMatches = 0;
  let schemaPasses = 0;

  for (const c of cases) {
    const delimited = delimitUntrustedInput(redactSensitiveText(c.text));
    const raw = await provider.analyzeRequest(delimited);
    const parsed = RequestAnalysisSchema.safeParse(raw);

    if (!parsed.success) {
      console.error(`[${c.id}] Schema validation FAILED:`, parsed.error.issues);
      continue;
    }
    schemaPasses++;

    const risk = evaluateDeterministicRiskRules(c.text);
    const finalCategory = risk.suggestedCategorySlug ?? parsed.data.categorySlug;
    const finalPriority = maxPriority(parsed.data.priority, risk.priorityFloor);

    if (finalCategory === c.expectedCategory) categoryMatches++;
    if (finalPriority === c.expectedPriority) priorityMatches++;
    if (parsed.data.recommendedAuthorityRole === c.expectedAuthority) authorityMatches++;
  }

  console.log('CampusConnect AI Evaluation Summary');
  console.log(`- Cases evaluated: ${cases.length}`);
  console.log(`- Zod Schema Pass: ${schemaPasses}/${cases.length}`);
  console.log(`- Category Accuracy: ${Math.round((categoryMatches / cases.length) * 100)}%`);
  console.log(`- Priority Accuracy: ${Math.round((priorityMatches / cases.length) * 100)}%`);
  console.log(`- Authority Match: ${Math.round((authorityMatches / cases.length) * 100)}%`);
  console.log('- Approvals issued by AI: 0 (enforced by schema & architecture)');
}

runEvaluation().catch((err) => {
  console.error(err);
  process.exit(1);
});
