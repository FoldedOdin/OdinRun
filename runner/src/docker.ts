import Docker from "dockerode";

export interface DockerConnectionConfig {
  socketPath?: string;
  host?: string;
  port?: number;
  protocol?: "http" | "https";
}

export function parseDockerHost(dockerHost?: string, socketFallback?: string): DockerConnectionConfig {
  const raw = dockerHost?.trim();
  if (raw) {
    if (raw.startsWith("unix://")) {
      return { socketPath: raw.slice("unix://".length) };
    }
    if (raw.startsWith("tcp://") || raw.startsWith("http://") || raw.startsWith("https://")) {
      const normalized = raw.startsWith("tcp://") ? `http://${raw.slice("tcp://".length)}` : raw;
      const url = new URL(normalized);
      const protocol = url.protocol === "https:" ? "https" : "http";
      const defaultPort = protocol === "https" ? 2376 : 2375;
      const port = url.port ? Number(url.port) : defaultPort;
      return {
        protocol,
        host: url.hostname,
        port: Number.isFinite(port) && port > 0 ? port : defaultPort,
      };
    }
    if (raw.startsWith("/")) {
      return { socketPath: raw };
    }
  }

  return {
    socketPath: socketFallback?.trim() || "/var/run/docker.sock",
  };
}

/**
 * Dockerode client supporting DOCKER_HOST (e.g. tcp://docker-proxy:2375)
 * or Unix socket fallback (DOCKER_SOCKET / /var/run/docker.sock).
 */
export function createDockerClient(socketPath?: string): Docker {
  if (socketPath) {
    return new Docker({ socketPath });
  }
  const conn = parseDockerHost(process.env.DOCKER_HOST, process.env.DOCKER_SOCKET);
  return new Docker(conn);
}
