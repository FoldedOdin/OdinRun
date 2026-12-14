import { style as chalk } from "./style.js";

export function colorStatus(status: string | null | undefined): string {
  const s = (status ?? "unknown").toLowerCase();
  const label = s.toUpperCase();
  if (s === "success" || s === "up" || s === "online" || s === "configured") {
    return chalk.green(label);
  }
  if (s === "failed" || s === "down" || s === "offline" || s === "error" || s === "cancelled") {
    return chalk.red(label);
  }
  if (s === "running" || s === "queued" || s === "draining" || s === "degraded" || s === "pending") {
    return chalk.yellow(label);
  }
  return chalk.gray(label);
}

export function formatDuration(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "-";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const remSec = Math.round(seconds % 60);
  return `${mins}m ${remSec}s`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value.toFixed(1)} ${units[unitIdx]}`;
}

export function formatTimestamp(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString();
}

export function formatHeatCell(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return chalk.gray("·");
  if (score === 0) return chalk.green("■");
  if (score < 0.35) return chalk.yellow("■");
  return chalk.red("■");
}
