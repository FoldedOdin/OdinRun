import { useEffect, useState } from "react";
import { apiGetJson } from "../api/client";
import { Server, Database, Activity, GitBranch, LayoutGrid } from "lucide-react";

export function SystemHealthCard() {
  const [health, setHealth] = useState<any>(null);

  useEffect(() => {
    apiGetJson("/api/health/details")
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: "down" }));
  }, []);

  if (!health) {
    return <div className="animate-pulse h-24 bg-earth-100 rounded-2xl"></div>;
  }

  const isUp = health.status === "up";

  return (
    <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm flex flex-col space-y-4">
      <div className="flex items-center gap-2 border-b border-earth-200 pb-4">
        <Activity className={`w-5 h-5 ${isUp ? "text-emerald-500" : "text-amber-500"}`} />
        <h3 className="text-lg font-semibold text-earth-950">System Health</h3>
        <span className={`ml-auto px-2 py-1 rounded-full text-xs font-semibold ${isUp ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
          {isUp ? "All Systems Operational" : "Degraded Performance"}
        </span>
      </div>
      
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="flex flex-col gap-1 p-3 bg-earth-50/50 rounded-xl border border-earth-200">
          <div className="flex items-center gap-2 text-sm text-earth-600 font-medium">
            <Server className="w-4 h-4" /> API
          </div>
          <div className="font-semibold text-earth-950">Up</div>
        </div>
        
        <div className="flex flex-col gap-1 p-3 bg-earth-50/50 rounded-xl border border-earth-200">
          <div className="flex items-center gap-2 text-sm text-earth-600 font-medium">
            <Database className="w-4 h-4" /> Database
          </div>
          <div className="font-semibold text-earth-950 flex items-center gap-2">
            {health.components?.database?.status === "up" ? (
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Up ({health.components.database.provider})</span>
            ) : (
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Down</span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 p-3 bg-earth-50/50 rounded-xl border border-earth-200">
          <div className="flex items-center gap-2 text-sm text-earth-600 font-medium">
            <LayoutGrid className="w-4 h-4" /> Runners
          </div>
          <div className="font-semibold text-earth-950 flex items-center gap-2">
            {health.components?.runners?.status === "up" ? (
               <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> {health.components.runners.activeCount} Active</span>
            ) : (
               <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500"></span> 0 Active</span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 p-3 bg-earth-50/50 rounded-xl border border-earth-200">
          <div className="flex items-center gap-2 text-sm text-earth-600 font-medium">
            <GitBranch className="w-4 h-4" /> GitHub App
          </div>
          <div className="font-semibold text-earth-950 flex items-center gap-2">
            {health.components?.githubApp?.status === "configured" ? (
               <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Connected</span>
            ) : (
               <a href="/help#github-app" className="flex items-center gap-1 hover:underline hover:text-earth-950 transition-colors"><span className="w-2 h-2 rounded-full bg-amber-500"></span> Missing Setup</a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
