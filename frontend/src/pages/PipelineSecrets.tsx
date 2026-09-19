import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getPipelineSecrets, addPipelineSecret, deletePipelineSecret, type PipelineSecretDTO } from "../api/secrets";
import { Key, Trash2, ArrowLeft, Plus } from "lucide-react";

export default function PipelineSecrets() {
  const { id } = useParams<{ id: string }>();
  const pipelineId = id ? decodeURIComponent(id) : "";
  const [secrets, setSecrets] = useState<PipelineSecretDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  const fetchSecrets = async () => {
    try {
      setLoading(true);
      const data = await getPipelineSecrets(pipelineId);
      setSecrets(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchSecrets();
  }, [pipelineId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey || !newValue) return;
    setIsAdding(true);
    setError(null);
    try {
      await addPipelineSecret(pipelineId, newKey, newValue);
      setNewKey("");
      setNewValue("");
      await fetchSecrets();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsAdding(false);
    }
  };

  const handleDelete = async (key: string) => {
    if (!window.confirm(`Are you sure you want to delete the secret ${key}?`)) return;
    try {
      await deletePipelineSecret(pipelineId, key);
      await fetchSecrets();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link to="/repositories" className="text-sm font-medium text-earth-600 hover:text-earth-950 flex items-center gap-1 mb-2">
          <ArrowLeft className="w-4 h-4" />
          Back to Repositories
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-earth-950 flex items-center gap-2">
          <Key className="w-6 h-6 text-earth-500" />
          Secrets for {pipelineId}
        </h2>
        <p className="text-sm text-earth-600 mt-1">Manage environment variables securely injected into runner containers during pipeline execution.</p>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      <form onSubmit={handleAdd} className="flex gap-4 items-end rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm">
        <div className="flex-1">
          <label className="block text-sm font-medium text-earth-800 mb-1">Key</label>
          <input
            type="text"
            required
            value={newKey}
            onChange={(e) => setNewKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
            placeholder="e.g. AWS_ACCESS_KEY_ID"
            className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
          />
        </div>
        <div className="flex-1">
          <label className="block text-sm font-medium text-earth-800 mb-1">Value</label>
          <input
            type="password"
            required
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder="Secret value"
            className="w-full rounded-2xl border border-earth-300 bg-earth-50 px-4 py-2 text-earth-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400"
          />
        </div>
        <button
          type="submit"
          disabled={isAdding}
          className="rounded-2xl bg-earth-700 px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-earth-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-earth-400 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" />
          Add Secret
        </button>
      </form>

      <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-earth-600 animate-pulse">Loading secrets...</div>
        ) : secrets.length === 0 ? (
          <div className="p-8 text-center text-earth-600">
            <Key className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p>No secrets defined for this pipeline.</p>
          </div>
        ) : (
          <table className="w-full text-left text-sm text-earth-700">
            <thead className="bg-earth-50 text-xs font-semibold text-earth-800 border-b border-earth-300">
              <tr>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {secrets.map((secret) => (
                <tr key={secret.key} className="hover:bg-earth-50/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-earth-950 font-mono">
                    {secret.key}
                  </td>
                  <td className="px-4 py-3 font-mono text-earth-500">
                    {secret.value}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDelete(secret.key)}
                      className="p-1.5 text-earth-500 hover:text-rose-600 hover:bg-rose-50 rounded-2xl transition-colors inline-block"
                      title="Delete Secret"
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
