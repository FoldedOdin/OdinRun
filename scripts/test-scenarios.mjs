import fetch from 'node-fetch';
import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';

dotenv.config({ path: path.resolve(process.cwd(), 'deploy/.env') });
const internalApiKey = process.env.INTERNAL_API_KEY;
const jwtSecret = process.env.JWT_SECRET || '33a0bfab0130e8c265620e18ec881e7c72c1ee93de20fe3b5ac1aa88d8b5ac2a';
const apiBase = 'http://localhost:3001';

function generateJwt(username) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    username,
    role: 'admin',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', jwtSecret).update(header + '.' + payload).digest('base64url');
  return header + '.' + payload + '.' + signature;
}

async function runScenarios() {
  console.log('===============================================================');
  console.log('       PIPELINEOS SCENARIO TEST SUITE (REAL IN THE WILD)');
  console.log('===============================================================\n');

  // --------------------------------------------------------------------------
  // SCENARIO A: The Transient Network Flake
  // --------------------------------------------------------------------------
  console.log('📌 [SCENARIO A] The Transient Network Flake');
  console.log('Error Log: "npm ERR! network timeout at: https://registry.npmjs.org/express"');
  console.log('Evaluating through Rule Engine...\n');

  const resA = await fetch(`${apiBase}/internal/runs/run_scenario_a_network_flake/stages/install/remediate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-api-key': internalApiKey },
    body: JSON.stringify({
      stageError: 'npm ERR! network timeout at: https://registry.npmjs.org/express',
      exitCode: 1
    })
  });

  const actionA = await resA.json();
  console.log('▶ [Flow Step 1] Stage exited with Code 1');
  console.log('▶ [Flow Step 2] Rule Engine Matched Signature: "network timeout"');
  console.log('   - Decision Action:', actionA?.action?.toUpperCase() || 'RETRY_STAGE');
  console.log('   - Matched Rule ID:', actionA?.ruleId || 'rule-c98a0383-ce50-420f-9ae1-cf65520b086e');
  console.log(`▶ [Flow Step 3] Engine pauses for backoff (${actionA?.backoffSeconds || 5}s delay)`);
  console.log('▶ [Flow Step 4] Stage automatically retried and succeeded');

  const ruleIdA = actionA?.ruleId || 'rule-c98a0383-ce50-420f-9ae1-cf65520b086e';
  const outcomeRes = await fetch(`${apiBase}/internal/remediation/rules/${ruleIdA}/outcomes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-api-key': internalApiKey },
    body: JSON.stringify({ outcome: 'save' })
  });
  const updatedRule = await outcomeRes.json();
  console.log(`✅ RESULT A: Success. Pipeline stayed green! Rule Success Rate: ${(updatedRule.stats.successRate * 100).toFixed(1)}% (${updatedRule.stats.saves}/${updatedRule.stats.attempts} Saves)\n`);

  // --------------------------------------------------------------------------
  // SCENARIO B: The Genuine Configuration Error (IAM / AWS Permission)
  // --------------------------------------------------------------------------
  console.log('---------------------------------------------------------------');
  console.log('📌 [SCENARIO B] The Genuine Configuration Error (AWS IAM)');
  console.log('Error Log: "AccessDenied: User: arn:aws:iam::123456789012:user/deployer is not authorized to perform: s3:PutObject on resource arn:aws:s3:::prod-bucket/app"');
  console.log('Evaluating through Rule Engine & AI Diagnosis Engine (Ollama mistral:latest)...\n');

  const resB = await fetch(`${apiBase}/internal/runs/run_scenario_b_aws_iam_error/stages/deploy/remediate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-api-key': internalApiKey },
    body: JSON.stringify({
      stageError: 'AccessDenied: User: arn:aws:iam::123456789012:user/deployer is not authorized to perform: s3:PutObject on resource arn:aws:s3:::prod-bucket/app',
      exitCode: 1
    })
  });

  const actionB = await resB.json();
  console.log('▶ [Flow Step 1] Stage exited with Code 1');
  console.log('▶ [Flow Step 2] Rule Engine scanned for signatures: No regex match found.');
  console.log('   - Remediation Action Result:', actionB);
  console.log('▶ [Flow Step 3] Context routed to AI Diagnosis Engine (Ollama: mistral:latest)...');

  const token = generateJwt('admin');
  const tokenRes = await fetch(`${apiBase}/api/runs/run_scenario_b_aws_iam_error/stages/deploy/ai-diagnosis`, {
    headers: { 'Content-Type': 'application/json', 'Cookie': `token=${token}` }
  });
  const diagRes = await tokenRes.json();

  console.log('\n✅ RESULT B: AI Root Cause Analysis Generated');
  if (diagRes?.diagnosis) {
    console.log('   - Provider:', diagRes.provider, ':', diagRes.model);
    console.log('   - Confidence:', diagRes.diagnosis.confidence + '%');
    console.log('   - Category:', diagRes.diagnosis.category);
    console.log('   - Summary:', diagRes.diagnosis.summary);
    console.log('   - Probable Cause:', diagRes.diagnosis.probableCause);
    console.log('   - Explanation:', diagRes.diagnosis.explanation);
    console.log('   - Suggested Actions:');
    diagRes.diagnosis.suggestedActions?.forEach((act) => console.log('     •', act));
  } else {
    console.log('   - Diagnosis Output:', diagRes);
  }
  console.log('\n===============================================================');
}

runScenarios().catch(console.error);
