import { describe, it, expect } from "vitest";
import { parseDockerHost } from "./docker.js";

describe("parseDockerHost", () => {
  it("parses tcp:// proxy URLs for docker-socket-proxy", () => {
    expect(parseDockerHost("tcp://docker-proxy:2375")).toEqual({
      protocol: "http",
      host: "docker-proxy",
      port: 2375,
    });
  });

  it("parses https:// and unix:// URLs", () => {
    expect(parseDockerHost("https://docker.internal:2376")).toEqual({
      protocol: "https",
      host: "docker.internal",
      port: 2376,
    });
    expect(parseDockerHost("unix:///run/podman/podman.sock")).toEqual({
      socketPath: "/run/podman/podman.sock",
    });
  });

  it("falls back to DOCKER_SOCKET or /var/run/docker.sock", () => {
    expect(parseDockerHost(undefined, "/custom/docker.sock")).toEqual({
      socketPath: "/custom/docker.sock",
    });
    expect(parseDockerHost(undefined, undefined)).toEqual({
      socketPath: "/var/run/docker.sock",
    });
  });
});
