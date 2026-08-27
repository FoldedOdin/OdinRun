import fetch from 'node-fetch';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), 'deploy/.env') });
const internalApiKey = process.env.INTERNAL_API_KEY;
const apiBase = 'http://localhost:3001';

async function testScenarioA() {
  console.log('--- SCENARIO A: The Transient Network Flake ---');
  console.log('Error Log: "npm ERR! network timeout at: https://registry.npmjs.org/express"');

  // Evaluate failure with network timeout log
  const res = await fetch(`${apiBase}/internal/runs/run_test_scenario_a/stages/lint/evaluate-remediation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-api-key': internalApiKey },
    body: JSON.stringify({
      stageError: 'npm ERR! network timeout at: https://registry.npmjs.org/express',
      exitCode: 1
    })
  });

  const evaluation = await res.json();
  console.log('\n[1] Rule Engine Match Evaluation:');
  console.log('Action Taken:', evaluation.action?.action || 'No rule matched');
  console.log('Matched Rule ID:', evaluation.action?.ruleId || 'N/A');
  console.log('Backoff Seconds:', evaluation.action?.backoffSeconds || 0);

  if (evaluation.action?.ruleId) {
    console.log('\n[2] Auto-Retrying Stage after backoff delay...');
    // Simulate retried stage succeeding (save)
    const outcomeRes = await fetch(`${apiBase}/internal/remediation/rules/${evaluation.action.ruleId}/outcomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-api-key': internalApiKey },
      body: JSON.stringify({ outcome: 'save' })
    });
    const updatedRule = await outcomeRes.json();
    console.log('\n[3] Outcome Recorded: SUCCESS / SAVE');
    console.log('Updated Rule Stats:', updatedRule.stats);
  }
}

testScenarioA().catch(console.error);
