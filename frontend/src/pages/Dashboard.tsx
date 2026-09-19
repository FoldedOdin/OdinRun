import type { ReactElement } from "react";
import { Link } from "react-router-dom";
import { SystemHealthCard } from "../components/SystemHealthCard";
import { AlertCircle, ArrowRight, Activity } from "lucide-react";
import { useUIMode } from "../hooks/useUIMode";

export default function Dashboard(): ReactElement {
  const { isAdvanced } = useUIMode();

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <h2 className="text-2xl font-semibold text-earth-950 tracking-tight">Dashboard</h2>
        <p className="text-sm text-earth-600 mt-1">
          Welcome to PipelineOS. Here is your system at a glance.
        </p>
      </div>

      <SystemHealthCard />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm flex flex-col h-full">
          <div className="flex items-center gap-2 mb-4">
            <AlertCircle className="w-5 h-5 text-earth-700" />
            <h3 className="text-lg font-semibold text-earth-950">Needs Attention</h3>
          </div>
          
          <div className="flex-1 flex flex-col justify-center items-center text-center p-6 bg-earth-50/50 rounded-xl border border-earth-200 border-dashed">
            <p className="text-sm text-earth-600 mb-2">No failed pipelines or active alerts.</p>
            <p className="text-xs text-earth-400">Everything is running smoothly.</p>
          </div>
        </div>

        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm flex flex-col h-full">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-5 h-5 text-earth-700" />
            <h3 className="text-lg font-semibold text-earth-950">Quick Actions</h3>
          </div>
          
          <div className="flex flex-col gap-3">
            <Link to="/runs" className="flex items-center justify-between p-4 bg-earth-50 hover:bg-earth-100 rounded-xl border border-earth-200 transition-colors group">
              <span className="font-medium text-earth-900">View Recent Runs</span>
              <ArrowRight className="w-4 h-4 text-earth-400 group-hover:text-earth-600 transition-colors" />
            </Link>
            
            <Link to="/runners" className="flex items-center justify-between p-4 bg-earth-50 hover:bg-earth-100 rounded-xl border border-earth-200 transition-colors group">
              <span className="font-medium text-earth-900">Manage Runner Fleet</span>
              <ArrowRight className="w-4 h-4 text-earth-400 group-hover:text-earth-600 transition-colors" />
            </Link>

            {isAdvanced && (
              <Link to="/metrics" className="flex items-center justify-between p-4 bg-earth-50 hover:bg-earth-100 rounded-xl border border-earth-200 transition-colors group">
                <span className="font-medium text-earth-900">View Advanced Metrics</span>
                <ArrowRight className="w-4 h-4 text-earth-400 group-hover:text-earth-600 transition-colors" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
