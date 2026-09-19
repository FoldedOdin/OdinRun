import { ReactElement, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, GitBranch, Code, CheckCircle, ArrowRight, Loader2 } from "lucide-react";

type SetupStep = "welcome" | "github" | "project" | "yaml" | "complete";

export default function SetupWizard(): ReactElement {
  const navigate = useNavigate();
  const [step, setStep] = useState<SetupStep>("welcome");
  const [repoUrl, setRepoUrl] = useState("");
  const [isDetecting, setIsDetecting] = useState(false);
  const [yamlPreview, setYamlPreview] = useState("");
  const [context, setContext] = useState<any>(null);

  useEffect(() => {
    // Check if setup is already complete
    fetch("/api/setup/status")
      .then(res => res.json())
      .then(data => {
        if (data.setupComplete) {
          navigate("/runs");
        }
      })
      .catch(console.error);
  }, [navigate]);

  const handleDetectProject = async () => {
    setIsDetecting(true);
    try {
      const res = await fetch("/api/setup/initialize-project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl })
      });
      const data = await res.json();
      setYamlPreview(data.yamlPreview);
      setContext(data.context);
      setStep("yaml");
    } catch (err) {
      console.error(err);
    } finally {
      setIsDetecting(false);
    }
  };

  const handleCommit = async () => {
    try {
      const res = await fetch("/api/setup/commit-yaml", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl, yamlContent: yamlPreview })
      });
      if (res.ok) {
        setStep("complete");
      } else {
        console.error("Failed to commit YAML");
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="mx-auto max-w-2xl bg-white/60 backdrop-blur-md rounded-2xl border border-earth-300 ring-1 ring-white/50 p-8 shadow-sm">
      <div className="mb-8 flex items-center justify-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-earth-700 shadow-sm">
          <Box className="w-6 h-6 text-white" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-earth-950">
          Welcome to PipelineOS
        </h1>
      </div>

      {step === "welcome" && (
        <div className="space-y-6 text-center">
          <p className="text-earth-800 text-lg">
            Let's get your first pipeline up and running in less than 2 minutes.
          </p>
          <div className="flex justify-center mt-8">
            <button
              onClick={() => setStep("github")}
              className="flex items-center gap-2 rounded-2xl bg-earth-700 px-6 py-3 font-semibold text-white shadow-sm hover:bg-earth-800 transition-colors"
            >
              Get Started <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {step === "github" && (
        <div className="space-y-6">
          <h2 className="text-xl font-semibold text-earth-950 flex items-center gap-2">
            <GitBranch className="w-5 h-5" /> Connect Repository
          </h2>
          <p className="text-earth-700">
            PipelineOS works with GitHub. Enter a public or private repository URL you've installed the PipelineOS app on.
          </p>
          <div>
            <label className="block text-sm font-medium text-earth-900 mb-1">Repository URL</label>
            <input
              type="text"
              placeholder="https://github.com/org/repo"
              value={repoUrl}
              onChange={e => setRepoUrl(e.target.value)}
              className="w-full rounded-xl border border-earth-300 bg-white px-4 py-2.5 text-earth-950 shadow-sm focus:border-earth-500 focus:outline-none focus:ring-1 focus:ring-earth-500"
            />
          </div>
          <div className="flex justify-end pt-4">
            <button
              onClick={handleDetectProject}
              disabled={!repoUrl || isDetecting}
              className="flex items-center gap-2 rounded-2xl bg-earth-700 px-6 py-2.5 font-semibold text-white shadow-sm hover:bg-earth-800 transition-colors disabled:opacity-50"
            >
              {isDetecting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Next"}
            </button>
          </div>
        </div>
      )}

      {step === "yaml" && (
        <div className="space-y-6">
          <h2 className="text-xl font-semibold text-earth-950 flex items-center gap-2">
            <Code className="w-5 h-5" /> Pipeline Detected
          </h2>
          <p className="text-earth-700">
            We detected a <strong>{context?.primaryLanguage}</strong> project. Here is a recommended <code>.pipelineos.yml</code> configuration for you.
          </p>
          <div className="bg-earth-50 p-4 rounded-xl border border-earth-200 overflow-x-auto text-sm font-mono text-earth-900 shadow-inner">
            <pre>{yamlPreview}</pre>
          </div>
          <p className="text-sm text-earth-600">
            Clicking commit will create this file in your repository on the default branch and trigger your first run.
          </p>
          <div className="flex justify-between pt-4">
            <button
              onClick={() => setStep("github")}
              className="rounded-2xl border border-earth-300 bg-white px-6 py-2.5 font-medium text-earth-700 hover:bg-earth-50 transition-colors"
            >
              Back
            </button>
            <button
              onClick={handleCommit}
              className="flex items-center gap-2 rounded-2xl bg-earth-700 px-6 py-2.5 font-semibold text-white shadow-sm hover:bg-earth-800 transition-colors"
            >
              Commit & Run Pipeline
            </button>
          </div>
        </div>
      )}

      {step === "complete" && (
        <div className="space-y-6 text-center py-8">
          <div className="flex justify-center">
            <CheckCircle className="w-16 h-16 text-emerald-500" />
          </div>
          <h2 className="text-2xl font-bold text-earth-950">Setup Complete!</h2>
          <p className="text-earth-700">
            Your first pipeline is now running.
          </p>
          <div className="flex justify-center pt-8">
            <button
              onClick={() => navigate("/runs")}
              className="flex items-center gap-2 rounded-2xl bg-earth-700 px-6 py-3 font-semibold text-white shadow-sm hover:bg-earth-800 transition-colors"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
