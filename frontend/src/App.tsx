import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Box, LogOut } from "lucide-react";
import LiveLogs from "./pages/LiveLogs";
import Dashboard from "./pages/Dashboard";
import RemediationRules from "./pages/RemediationRules";
import RunDetail from "./pages/RunDetail";
import RunsList from "./pages/RunsList";
import RunnersList from "./pages/RunnersList";
import Login from "./pages/Login";
import Settings from "./pages/Settings";
import AiHistory from "./pages/AiHistory";
import NotFound from "./pages/NotFound";
import Support from "./pages/Support";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsConditions from "./pages/TermsConditions";
import Repositories from "./pages/Repositories";
import PipelineSecrets from "./pages/PipelineSecrets";
import SetupWizard from "./pages/SetupWizard";
import Metrics from "./pages/Metrics";
import Help from "./pages/Help";

export default function App(): ReactElement {
  const location = useLocation();
  const navigate = useNavigate();
  const isLoginPage = location.pathname === "/login";
  const isSetupPage = location.pathname === "/setup";

  useEffect(() => {
    if (!isSetupPage && !isLoginPage) {
      fetch("/api/setup/status")
        .then(res => res.json())
        .then(data => {
          if (!data.setupComplete && data.setupComplete !== undefined) {
            navigate("/setup");
          }
        })
        .catch(() => undefined);
    }
  }, [location.pathname, isSetupPage, isLoginPage, navigate]);

  return (
    <div className="min-h-screen bg-earth-50 text-earth-950 selection:bg-earth-200 selection:text-earth-950 font-sans flex flex-col">
      {!isLoginPage && !isSetupPage && (
        <header className="sticky top-0 z-50 border-b border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50/80 px-6 py-3.5 shadow-sm">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link to="/runs" className="flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 focus-visible:ring-offset-2 rounded-2xl">
                <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-earth-700 shadow-sm transition-transform group-hover:scale-105">
                  <Box className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-base font-bold tracking-tight text-earth-950 flex items-center gap-2">
                    PipelineOS
                    <span className="inline-flex items-center rounded-2xl bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                      Active
                    </span>
                  </h1>
                </div>
              </Link>
            </div>
            <nav className="flex items-center gap-1 text-sm font-medium">
              <NavLink to="/runs" current={location.pathname}>Runs</NavLink>
              <NavLink to="/runners" current={location.pathname}>Runners</NavLink>
              <NavLink to="/dashboard" current={location.pathname}>Dashboard</NavLink>
              <NavLink to="/repositories" current={location.pathname}>Repositories</NavLink>
              <NavLink to="/rules" current={location.pathname}>Rules</NavLink>
              <NavLink to="/history" current={location.pathname}>History</NavLink>
              <NavLink to="/settings" current={location.pathname}>Settings</NavLink>
              
              <button
                onClick={() => {
                  void (async () => {
                    const { logout } = await import("./api/auth");
                    await logout().catch(() => undefined);
                    window.location.href = "/login";
                  })();
                }}
                className="ml-4 flex items-center gap-1.5 rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 px-3 py-1.5 text-xs font-medium text-earth-700 shadow-sm transition-all hover:bg-earth-50 hover:text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 focus-visible:ring-offset-1"
                aria-label="Log out"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </nav>
          </div>
        </header>
      )}

      <main className={`mx-auto max-w-6xl w-full px-6 py-8 flex-1 ${isSetupPage ? 'flex flex-col justify-center' : ''}`}>
        <Routes>
          <Route path="/" element={<Navigate to="/runs" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/setup" element={<SetupWizard />} />
          <Route path="/runs" element={<RunsList />} />
          <Route path="/runs/:id" element={<RunDetail />} />
          <Route path="/runs/:id/logs" element={<LiveLogs />} />
          <Route path="/runners" element={<RunnersList />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/repositories" element={<Repositories />} />
          <Route path="/repositories/:id/secrets" element={<PipelineSecrets />} />
          <Route path="/rules" element={<RemediationRules />} />
          <Route path="/history" element={<AiHistory />} />
          <Route path="/metrics" element={<Metrics />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/support" element={<Support />} />
          <Route path="/help" element={<Help />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsConditions />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      {!isLoginPage && !isSetupPage && (
        <footer className="mx-auto max-w-6xl w-full px-6 py-8 mt-auto border-t border-earth-300">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-earth-600">
            <p>© {new Date().getFullYear()} PipelineOS. All rights reserved.</p>
            <div className="flex items-center gap-4">
              <Link to="/support" className="hover:text-earth-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 rounded">Support</Link>
              <Link to="/help" className="hover:text-earth-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 rounded">Help & Guides</Link>
              <Link to="/privacy" className="hover:text-earth-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 rounded">Privacy Policy</Link>
              <Link to="/terms" className="hover:text-earth-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 rounded">Terms of Service</Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

function NavLink({ to, current, children }: { to: string; current: string; children: React.ReactNode }) {
  const isActive = current.startsWith(to);
  return (
    <Link
      to={to}
      className={`rounded-2xl px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 focus-visible:ring-offset-1 ${
        isActive 
          ? "bg-earth-100 text-earth-950 font-semibold" 
          : "text-earth-700 hover:bg-earth-100 hover:text-earth-950"
      }`}
    >
      {children}
    </Link>
  );
}
