import type { ReactElement } from "react";
import { CheckCircle2, XCircle, Clock, Loader2, MinusCircle } from "lucide-react";

type RunStatus = "queued" | "running" | "success" | "failed" | "cancelled";

const styles: Record<RunStatus, { bg: string, text: string, icon: ReactElement }> = {
  queued: { bg: "bg-latte-100", text: "text-latte-700", icon: <Clock className="w-3.5 h-3.5 mr-1" /> },
  running: { bg: "bg-latte-100", text: "text-latte-800", icon: <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> },
  success: { bg: "bg-emerald-50", text: "text-emerald-700", icon: <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> },
  failed: { bg: "bg-rose-50", text: "text-rose-700", icon: <XCircle className="w-3.5 h-3.5 mr-1" /> },
  cancelled: { bg: "bg-amber-50", text: "text-amber-700", icon: <MinusCircle className="w-3.5 h-3.5 mr-1" /> },
};

export interface StatusBadgeProps {
  status: RunStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps): ReactElement {
  const config = styles[status];
  return (
    <span
      className={`inline-flex items-center rounded-2xl px-2 py-0.5 text-xs font-medium border border-black/5 ${config.bg} ${config.text}`}
    >
      {config.icon}
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
