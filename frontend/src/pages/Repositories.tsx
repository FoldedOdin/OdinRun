import React, { useEffect, useState } from "react";
import { getRepositories, connectRepository, disconnectRepository, triggerRepositoryRun, type PipelineDTO } from "../api/repositories";
import { GitBranch, Trash2, Link as LinkIcon, RefreshCcw, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Repositories() {
  const [repositories, setRepositories] = useState<PipelineDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [repoFullName, setRepoFullName] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchRepos = async () => {
    try {
      const data = await getRepositories();
      setRepositories(data);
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
    try {
      // Determine base URL dynamically based on where the UI is hosted
      const webhookUrl = `${window.location.protocol}//${window.location.host}/api/webhooks/github`;
      await connectRepository(repoFullName, webhookUrl);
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
          <div className="h-4 bg-slate-200 rounded w-3/4"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Repositories</h2>
        <p className="text-sm text-slate-500 mt-1">Connect GitHub repositories to trigger pipelines on push and pull requests.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      <form onSubmit={handleConnect} className="flex gap-4 items-end rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex-1">
          <label className="block text-sm font-medium text-slate-700 mb-1">GitHub Repository</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <GitBranch className="h-5 w-5 text-slate-400" />
            </div>
            <input
              type="text"
              required
              value={repoFullName}
              onChange={(e) => setRepoFullName(e.target.value)}
              placeholder="e.g. foldedodin/kpm-clinic"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={isConnecting}
          className="rounded-lg bg-storm-600 px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-storm-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-storm-400 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isConnecting ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <LinkIcon className="w-4 h-4" />}
          Connect
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        {repositories.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            <GitBranch className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p>No repositories connected yet.</p>
          </div>
        ) : (
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Repository</th>
                <th className="px-4 py-3">Last Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {repositories.map((repo) => (
                <tr key={repo.pipelineId} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-slate-400" />
                      {repo.pipelineId}
                    </div>
                  </td>
                  <td className="px-4 py-3">{new Date(repo.updatedAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleTriggerRun(repo.pipelineId)}
                      className="p-1.5 text-slate-400 hover:text-storm-600 hover:bg-storm-50 rounded-lg transition-colors"
                      title="Trigger Run"
                    >
                      <Play className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDisconnect(repo.pipelineId)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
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
