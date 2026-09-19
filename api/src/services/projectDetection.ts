export interface ProjectContext {
  primaryLanguage: string;
  hasDocker: boolean;
  packageManager: string;
}

export function resolveProjectContext(repoUrl: string): ProjectContext {
  // In a real implementation this would fetch repo details via GitHub API
  // or clone the repo and analyze the root.
  // For the SetupWizard, we return a default context.
  
  // Example heuristic:
  const isNode = repoUrl.toLowerCase().includes("node") || repoUrl.toLowerCase().includes("js");
  const isPython = repoUrl.toLowerCase().includes("py");
  
  if (isPython) {
    return {
      primaryLanguage: "python",
      hasDocker: false,
      packageManager: "pip",
    };
  }
  
  if (isNode) {
    return {
      primaryLanguage: "typescript",
      hasDocker: false,
      packageManager: "npm",
    };
  }

  // Default fallback for unknown projects
  return {
    primaryLanguage: "unknown",
    hasDocker: true,
    packageManager: "unknown",
  };
}

export function generatePipelineYaml(context: ProjectContext): string {
  if (context.primaryLanguage === "python") {
    return `name: Python Application
on:
  push:
    branches:
      - main
jobs:
  test:
    runs-on: self-hosted
    steps:
      - name: Checkout code
        uses: actions/checkout@v3
      - name: Install dependencies
        run: pip install -r requirements.txt
      - name: Run tests
        run: pytest
`;
  }
  
  if (context.primaryLanguage === "typescript" || context.primaryLanguage === "javascript") {
    return `name: Node.js CI
on:
  push:
    branches:
      - main
jobs:
  build:
    runs-on: self-hosted
    steps:
      - name: Checkout code
        uses: actions/checkout@v3
      - name: Install dependencies
        run: npm ci
      - name: Build and Test
        run: |
          npm run build
          npm test
`;
  }

  // Generic Docker fallback
  return `name: Generic Pipeline
on:
  push:
    branches:
      - main
jobs:
  build:
    runs-on: self-hosted
    steps:
      - name: Checkout code
        uses: actions/checkout@v3
      - name: Run tests
        run: echo "Replace this with your test command"
`;
}
