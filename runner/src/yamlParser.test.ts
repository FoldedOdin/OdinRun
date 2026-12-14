import { describe, expect, it } from "vitest";
import { parsePipelineYaml } from "./yamlParser.js";

describe("parsePipelineYaml", () => {
  it("parses stages with dependencies, env, and timeout", () => {
    const pipeline = parsePipelineYaml(`
name: Node CI
on:
  - push
stages:
  - name: install
    image: node:20-alpine
    run: npm ci
    env:
      NODE_ENV: test
    timeout_minutes: 5
  - name: test
    image: node:20-alpine
    run: npm test
    depends_on:
      - install
`);

    expect(pipeline.name).toBe("Node CI");
    expect(pipeline.stages[0]).toMatchObject({
      name: "install",
      env: { NODE_ENV: "test" },
      timeout_minutes: 5,
    });
    expect(pipeline.stages[1]?.depends_on).toEqual(["install"]);
  });

  it("rejects duplicate stage names", () => {
    expect(() =>
      parsePipelineYaml(`
name: duplicate
on:
  - push
stages:
  - name: test
    image: alpine:3.20
    run: echo one
  - name: test
    image: alpine:3.20
    run: echo two
`),
    ).toThrow('duplicate stage name "test"');
  });

  it("rejects dependencies that reference missing stages", () => {
    expect(() =>
      parsePipelineYaml(`
name: missing dependency
on:
  - pull_request
stages:
  - name: build
    image: alpine:3.20
    run: echo build
    depends_on:
      - install
`),
    ).toThrow('depends_on missing stage "install"');
  });

  it("parses GitHub Actions workflow format seamlessly", () => {
    const pipeline = parsePipelineYaml(`
name: Generic Pipeline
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
        run: echo "Eveythings OK!"
`);

    expect(pipeline.name).toBe("Generic Pipeline");
    expect(pipeline.on).toEqual(["push"]);
    expect(pipeline.stages.length).toBe(1);
    expect(pipeline.stages[0].name).toBe("build");
    expect(pipeline.stages[0].run).toContain('echo "Eveythings OK!"');
  });

  it("reports line-accurate errors for invalid env shapes and circular dependencies", () => {
    try {
      parsePipelineYaml(`
name: bad-env
stages:
  - name: build
    image: node:20
    run: npm test
    env:
      PORT: 3000
`);
      expect.fail("expected schema error");
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      const msg = (err as Error).message;
      expect(msg).toContain("line 8");
      expect(msg).toContain("expected string");
    }

    expect(() =>
      parsePipelineYaml(`
name: cycle
stages:
  - name: a
    image: alpine:3.20
    run: echo a
    depends_on: [b]
  - name: b
    image: alpine:3.20
    run: echo b
    depends_on: [a]
`),
    ).toThrow(/circular dependency/i);
  });

  it("parses named cache volume syntax", () => {
    const pipeline = parsePipelineYaml(`
name: cached
stages:
  - name: build
    image: node:20-alpine
    run: npm ci
    cache:
      volume: npm-store
      mountPath: /root/.npm
`);
    expect(pipeline.stages[0]?.cache).toEqual({
      key: "npm-store",
      volume: "npm-store",
      mountPath: "/root/.npm",
      paths: ["/root/.npm"],
    });
  });
});
