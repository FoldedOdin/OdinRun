import type { ReactElement } from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box } from "lucide-react";
import { login } from "../api/auth";

export default function Login(): ReactElement {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(password);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-earth-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-8 shadow-sm">
        <div className="mb-8 flex flex-col items-center justify-center space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-earth-700 shadow-sm">
            <Box className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-earth-950">Welcome to PipelineOS</h2>
          <p className="text-sm text-earth-600">Sign in to manage your CI/CD pipelines.</p>
        </div>

        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-5"
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium text-earth-800">Admin Password</label>
            <input
              type="password"
              className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2.5 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
              placeholder="Enter password"
              required
            />
          </div>
          
          {error && (
            <div className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-600 border border-rose-200">
              {error}
            </div>
          )}
          
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-earth-700 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-earth-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
