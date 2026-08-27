import { describe, it, expect, vi, beforeEach } from "vitest";
import { PipelineClient } from "./client.js";

// Mock the node-fetch module
const fetchMock = vi.fn();
vi.mock("node-fetch", () => {
  return {
    default: (...args: any[]) => fetchMock(...args),
  };
});

describe("PipelineClient", () => {
  let client: PipelineClient;

  beforeEach(() => {
    fetchMock.mockReset();
    client = new PipelineClient({ baseUrl: "http://test", apiKey: "test-key" });
  });

  it("should list rules", async () => {
    const mockResponse = { rules: [{ id: "rule1" }] };
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const res = await client.listRules();
    expect(res).toEqual(mockResponse);
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/remediation/rules", {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer test-key",
      },
      body: undefined,
    });
  });

  it("should add a rule", async () => {
    const newRule = { name: "Test Rule", stagePattern: "build", action: { type: "retry" } };
    const mockResponse = { id: "rule123", ...newRule };
    
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => mockResponse,
    });

    const res = await client.addRule(newRule);
    expect(res).toEqual(mockResponse);
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/remediation/rules", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer test-key",
      },
      body: JSON.stringify(newRule),
    });
  });

  it("should delete a rule", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
    });

    const res = await client.deleteRule("rule1");
    expect(res).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("http://test/api/remediation/rules/rule1", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer test-key",
      },
      body: undefined,
    });
  });

  it("should handle API errors", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: "invalid_rule" }),
    });

    await expect(client.listRules()).rejects.toThrow("API Error 400: {\"error\":\"invalid_rule\"}");
  });
});
