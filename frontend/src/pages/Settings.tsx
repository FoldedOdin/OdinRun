import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSettings, updateSettings, type SettingsPayload } from "../api/settings";
import { useUIMode } from "../hooks/useUIMode";

export default function Settings() {
  const [settings, setSettings] = useState<SettingsPayload>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const { isAdvanced, toggleAdvanced } = useUIMode();

  useEffect(() => {
    getSettings()
      .then((data) => {
        setSettings(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const handleChange = (key: keyof SettingsPayload, value: string | number) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await updateSettings(settings);
      setSuccessMessage("Settings saved successfully.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="animate-pulse flex space-x-4">
        <div className="flex-1 space-y-4 py-1">
          <div className="h-4 bg-earth-200 rounded w-3/4"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-earth-950">Settings</h2>
        <p className="text-sm text-earth-600 mt-1">Configure AI engine parameters and preferences.</p>
      </div>
      
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}
      
      {successMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          {successMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8 rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm">
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-earth-950 border-b border-earth-200 pb-2">User Interface</h3>
          <div className="flex items-center justify-between">
            <div>
              <label className="block text-sm font-medium text-earth-800">Advanced Mode</label>
              <p className="text-xs text-earth-600 mt-1">Show advanced metrics, deep telemetry, and complex configurations.</p>
            </div>
            <button
              type="button"
              onClick={() => toggleAdvanced(!isAdvanced)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-earth-400 focus:ring-offset-2 ${
                isAdvanced ? 'bg-earth-600' : 'bg-earth-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  isAdvanced ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-earth-950 border-b border-earth-200 pb-2">General</h3>
          <div>
            <label className="block text-sm font-medium text-earth-800 mb-1">AI Provider</label>
            <select
              value={settings.PIPELINEOS_AI_PROVIDER || "mock"}
              onChange={(e) => { handleChange("PIPELINEOS_AI_PROVIDER", e.target.value); }}
              className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
            >
              <option value="mock">Mock</option>
              <option value="openai">OpenAI</option>
              <option value="ollama">Ollama</option>
            </select>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-earth-200 pb-2">
            <h3 className="text-lg font-semibold text-earth-950">GitHub Integration</h3>
            <Link to="/help#github-app" className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline">Setup Guide &rarr;</Link>
          </div>
          <div>
            <label className="block text-sm font-medium text-earth-800 mb-1">Personal Access Token (PAT)</label>
            <input
              type="password"
              value={settings.github_pat || ""}
              onChange={(e) => { handleChange("github_pat", e.target.value); }}
              placeholder="ghp_..."
              className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
            />
            <p className="text-xs text-earth-600 mt-1">Used to fetch pipeline configs and source code.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-earth-800 mb-1">Polling Interval (seconds)</label>
            <input
              type="number"
              min="10"
              value={settings.pollingInterval ?? 40}
              onChange={(e) => { handleChange("pollingInterval", Number(e.target.value)); }}
              className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
            />
            <p className="text-xs text-earth-600 mt-1">How often to poll connected repositories for new commits.</p>
          </div>
        </div>

        {settings.PIPELINEOS_AI_PROVIDER === "openai" && (
          <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center justify-between border-b border-earth-200 pb-2">
              <h3 className="text-lg font-semibold text-earth-950">OpenAI Configuration</h3>
              <Link to="/help#openai" className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline">Setup Guide &rarr;</Link>
            </div>
            <div>
              <label className="block text-sm font-medium text-earth-800 mb-1">API Key</label>
              <input
                type="password"
                value={settings.OPENAI_API_KEY || ""}
                onChange={(e) => { handleChange("OPENAI_API_KEY", e.target.value); }}
                placeholder="sk-..."
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-earth-800 mb-1">API URL (Optional)</label>
              <input
                type="text"
                value={settings.OPENAI_API_URL || ""}
                onChange={(e) => { handleChange("OPENAI_API_URL", e.target.value); }}
                placeholder="https://api.openai.com/v1"
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-earth-800 mb-1">Model Name</label>
              <input
                type="text"
                value={settings.OPENAI_API_MODEL || ""}
                onChange={(e) => { handleChange("OPENAI_API_MODEL", e.target.value); }}
                placeholder="gpt-4o"
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
          </div>
        )}

        {settings.PIPELINEOS_AI_PROVIDER === "ollama" && (
          <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center justify-between border-b border-earth-200 pb-2">
              <h3 className="text-lg font-semibold text-earth-950">Ollama Configuration</h3>
              <Link to="/help#ollama" className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline">Setup Guide &rarr;</Link>
            </div>
            <div>
              <label className="block text-sm font-medium text-earth-800 mb-1">API URL</label>
              <input
                type="text"
                value={settings.OLLAMA_API_URL || ""}
                onChange={(e) => { handleChange("OLLAMA_API_URL", e.target.value); }}
                placeholder="http://localhost:11434"
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-earth-800 mb-1">Model Name</label>
              <input
                type="text"
                value={settings.OLLAMA_API_MODEL || ""}
                onChange={(e) => { handleChange("OLLAMA_API_MODEL", e.target.value); }}
                placeholder="llama3"
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end pt-4 border-t border-earth-200">
          <button
            type="submit"
            disabled={saving}
            className="rounded-2xl bg-earth-700 px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-earth-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
