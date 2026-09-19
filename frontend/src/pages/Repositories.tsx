import React, { useEffect, useState } from "react";
import { getRepositories, connectRepository, disconnectRepository, triggerRepositoryRun, type PipelineDTO } from "../api/repositories";
import { getSettings } from "../api/settings";
import { GitBranch, Trash2, Link as LinkIcon, RefreshCcw, Play, AlertTriangle, Key } from "lucide-react";
import { useNavigate, Link } from "react-router-dom";

export default function Repositories() {
  const [repositories, setRepositories] = useState<PipelineDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [repoFullName, setRepoFullName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState(`${window.location.protocol}//${window.location.host}/api/webhooks/github`);
  const [autoConfigureWebhook, setAutoConfigureWebhook] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [missingToken, setMissingToken] = useState(false);
  const navigate = useNavigate();

  const fetchRepos = async () => {
    try {
      const data = await getRepositories();
      setRepositories(data);
      const settings = await getSettings();
      setMissingToken(!settings.github_pat);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRepos();
  }, []);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoFullName) return;
    setIsConnecting(true);
    setError(null);
    setWarning(null);
    try {
      const result: any = await connectRepository(repoFullName, webhookUrl, autoConfigureWebhook);
      if (result.warning) {
        setWarning(result.warning);
      }
      setRepoFullName("");
      await fetchRepos();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async (pipelineId: string) => {
    if (!window.confirm(`Are you sure you want to disconnect ${pipelineId}?`)) return;
    try {
      await disconnectRepository(pipelineId);
      await fetchRepos();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleTriggerRun = async (pipelineId: string) => {
    try {
      await triggerRepositoryRun(pipelineId);
      navigate(`/runs`);
    } catch (err: any) {
      setError(err.message);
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
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-earth-950">Repositories</h2>
        <p className="text-sm text-earth-600 mt-1">Connect GitHub repositories to trigger pipelines on push and pull requests.</p>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {warning && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {warning}
        </div>
      )}

      {missingToken && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0" />
          <div>
            <p className="font-medium text-amber-800">GitHub Token Missing</p>
            <p className="mt-1">
              You haven't configured a GitHub Personal Access Token (PAT). Polling and fetching configs won't work.
              <Link to="/settings" className="font-semibold underline ml-1 hover:text-amber-900">Configure it in Settings.</Link>
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleConnect} className="flex flex-col gap-4 rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm">
        <div className="flex gap-4 items-end">
          <div className="flex-1">
            <label className="block text-sm font-medium text-earth-800 mb-1">GitHub Repository</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <GitBranch className="h-5 w-5 text-earth-500" />
              </div>
              <input
                type="text"
                required
                value={repoFullName}
                onChange={(e) => setRepoFullName(e.target.value)}
                placeholder="e.g. username/repository"
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 pl-10 pr-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-earth-800 mb-1">Webhook URL</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <LinkIcon className="h-5 w-5 text-earth-500" />
              </div>
              <input
                type="url"
                required
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="e.g. https://your-domain.ngrok.app/api/webhooks/github"
                className="w-full rounded-2xl border border-earth-300 bg-earth-50 pl-10 pr-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isConnecting}
            className="rounded-2xl bg-earth-700 px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-earth-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isConnecting ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <LinkIcon className="w-4 h-4" />}
            Connect
          </button>
        </div>
        
        <div className="flex items-center gap-2 pt-2">
          <input 
            type="checkbox" 
            id="autoConfigureWebhook"
            checked={autoConfigureWebhook}
            onChange={(e) => setAutoConfigureWebhook(e.target.checked)}
            className="w-4 h-4 text-earth-600 rounded border-earth-300 focus:ring-earth-500"
          />
          <label htmlFor="autoConfigureWebhook" className="text-sm text-earth-700">
            Automatically configure Webhook in GitHub (requires PAT in Settings)
          </label>
        </div>
      </form>

      <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 overflow-hidden shadow-sm">
        {repositories.length === 0 ? (
          <div className="p-8 text-center text-earth-600">
            <GitBranch className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p>No repositories connected yet.</p>
          </div>
        ) : (
          <table className="w-full text-left text-sm text-earth-700">
            <thead className="bg-earth-50 text-xs font-semibold text-earth-800 border-b border-earth-300">
              <tr>
                <th className="px-4 py-3">Repository</th>
                <th className="px-4 py-3">Last Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {repositories.map((repo) => (
                <tr key={repo.pipelineId} className="hover:bg-earth-50/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-earth-950">
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-earth-500" />
                      {repo.pipelineId}
                    </div>
                  </td>
                  <td className="px-4 py-3">{new Date(repo.updatedAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleTriggerRun(repo.pipelineId)}
                      className="p-1.5 text-earth-500 hover:text-earth-700 hover:bg-earth-50 rounded-2xl transition-colors"
                      title="Trigger Run"
                    >
                      <Play className="w-4 h-4" />
                    </button>
                    <Link
                      to={`/repositories/${encodeURIComponent(repo.pipelineId)}/secrets`}
                      className="p-1.5 text-earth-500 hover:text-amber-600 hover:bg-amber-50 rounded-2xl transition-colors"
                      title="Manage Secrets"
                    >
                      <Key className="w-4 h-4" />
                    </Link>
                    <button
                      onClick={() => handleDisconnect(repo.pipelineId)}
                      className="p-1.5 text-earth-500 hover:text-rose-600 hover:bg-rose-50 rounded-2xl transition-colors"
                      title="Disconnect Repository"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
