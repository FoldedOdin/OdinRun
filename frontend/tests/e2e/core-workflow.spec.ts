import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';

const REPO_PATH = '/home/foldedodin/Storage/Projects/FOSS/PipelineOS/scratch/test-repo';

function breakPipeline() {
  const badYaml = `name: Test Pipeline
stages:
  - name: Build
    image: alpine:latest
    commands:
      - echo "Building..."
      - exit 1
`;
  execSync(`echo '${badYaml}' > .pipelineos.yml && git add . && git commit -m "Break pipeline"`, { cwd: REPO_PATH });
}

function restorePipeline() {
  const goodYaml = `name: Test Pipeline
stages:
  - name: Build
    image: alpine:latest
    commands:
      - echo "Building..."
      - sleep 1
`;
  execSync(`echo '${goodYaml}' > .pipelineos.yml && git add . && git commit -m "Restore pipeline"`, { cwd: REPO_PATH });
}

test.describe('AI Remediation Core Workflow', () => {
  test.setTimeout(120000); 

  test.beforeAll(() => {
    restorePipeline();
  });

  test('Complete Dogfooding Loop', async ({ page }) => {
    // 1. Setup & Login
    await page.goto('http://localhost:3005');
    
    // 2. Successful Pipeline Baseline
    await page.goto('http://localhost:3005/runs');
    await page.click('button:has-text("Trigger Run")');
    await page.fill('input[placeholder="Pipeline ID"]', 'local/test-repo');
    await page.fill('input[placeholder="Branch/Ref"]', 'master');
    await page.click('button:has-text("Start Run")');

    await expect(page).toHaveURL(/.*\/runs\/.+/);
    
    // Verify Success
    await expect(page.locator('.status-badge', { hasText: 'Success' })).toBeVisible({ timeout: 15000 });
    
    // 3. Fail the pipeline
    breakPipeline();

    // Trigger another run
    await page.goto('http://localhost:3005/runs');
    await page.click('button:has-text("Trigger Run")');
    await page.fill('input[placeholder="Pipeline ID"]', 'local/test-repo');
    await page.fill('input[placeholder="Branch/Ref"]', 'master');
    await page.click('button:has-text("Start Run")');

    await expect(page).toHaveURL(/.*\/runs\/.+/);

    // Verify Failure
    await expect(page.locator('.status-badge', { hasText: 'Failed' })).toBeVisible({ timeout: 15000 });

    // 4. AI Diagnosis
    // Click AI Diagnosis to open the card
    await page.click('button:has-text("AI Diagnosis")');
    
    // Wait for the diagnosis details to load
    await expect(page.locator('text=Confidence:')).toBeVisible({ timeout: 15000 });
    
    // 5. Create Permanent Rule
    // We create the rule first using "Automate with Rule" button in DiagnosisCard
    await page.click('button:has-text("Automate with Rule")');
    
    // Handle the window alert for rule creation success
    page.on('dialog', dialog => dialog.accept());

    // 6. Retry the run (Human Approval / Run Fix alternative)
    await page.click('button:has-text("Replay")');
    
    // Wait for the new run URL
    await expect(page).toHaveURL(/.*\/runs\/.+/);

    // 7. Auto Remediation (Wait for it to pass)
    // The rule engine should kick in since we created the rule, wait for Success
    await expect(page.locator('.status-badge', { hasText: 'Success' })).toBeVisible({ timeout: 30000 });
  });
});
