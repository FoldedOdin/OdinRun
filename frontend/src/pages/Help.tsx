import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { BookOpen, GitBranch, Cpu, Database, Server, ChevronRight } from "lucide-react";

export default function Help() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const element = document.getElementById(hash.substring(1));
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    }
  }, [hash]);

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="mb-10 flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-earth-700 shadow-sm text-white">
          <BookOpen className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-earth-950 tracking-tight">Documentation & Guides</h1>
          <p className="text-earth-600 text-lg mt-1">Setup instructions and configuration guides for PipelineOS.</p>
        </div>
      </div>

      <div className="space-y-8">
        {/* GitHub App Setup */}
        <section id="github-app" className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-8 shadow-sm scroll-mt-24">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-earth-100 text-earth-800 rounded-xl">
              <GitBranch className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-earth-950">GitHub App Configuration</h2>
          </div>
          <p className="text-earth-700 mb-6">
            Connecting a GitHub App enables <strong>Advanced Mode</strong>, allowing PipelineOS to receive instant webhooks instead of polling, and enabling advanced features like Pull Request comments and secure code fetching.
          </p>

          <div className="space-y-4 text-earth-800">
            <h3 className="font-semibold text-earth-950">1. Create a GitHub App</h3>
            <ul className="list-disc pl-5 space-y-1 text-sm">
              <li>Go to your GitHub Settings {'>'} Developer Settings {'>'} GitHub Apps {'>'} <strong>New GitHub App</strong>.</li>
              <li><strong>Webhook URL:</strong> <code>https://your-domain.com/api/webhooks/github</code> (or use a service like ngrok/localtunnel for local testing).</li>
              <li><strong>Webhook Secret:</strong> Create a strong random string.</li>
            </ul>

            <h3 className="font-semibold text-earth-950 mt-6">2. Configure Permissions</h3>
            <ul className="list-disc pl-5 space-y-1 text-sm">
              <li><strong>Repository permissions:</strong>
                <ul className="list-circle pl-5 mt-1 space-y-1 text-earth-600">
                  <li>Contents: Read & Write</li>
                  <li>Pull requests: Read & Write</li>
                  <li>Commit statuses: Read & Write</li>
                  <li>Metadata: Read-only</li>
                </ul>
              </li>
              <li><strong>Subscribe to events:</strong> Push, Pull request.</li>
            </ul>

            <h3 className="font-semibold text-earth-950 mt-6">3. Update your `.env`</h3>
            <p className="text-sm">Generate a private key for your app, install it on your repository, and update your PipelineOS <code>.env</code> file:</p>
            <div className="bg-earth-900 text-earth-50 p-4 rounded-xl font-mono text-sm overflow-x-auto shadow-inner">
<pre>{`GITHUB_WEBHOOK_SECRET=your_webhook_secret_here
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n..."
GITHUB_APP_INSTALLATION_ID=7890123`}</pre>
            </div>
            <p className="text-sm text-earth-600 mt-2">Restart your containers after updating the environment variables.</p>
          </div>
        </section>

        {/* Ollama Setup */}
        <section id="ollama" className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-8 shadow-sm scroll-mt-24">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-earth-100 text-earth-800 rounded-xl">
              <Cpu className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-earth-950">Local AI with Ollama</h2>
          </div>
          <p className="text-earth-700 mb-6">
            Run open-source language models locally for Auto-Remediation and log analysis without sending your data to third parties.
          </p>

          <div className="space-y-4 text-earth-800">
            <h3 className="font-semibold text-earth-950">1. Install & Run Ollama</h3>
            <p className="text-sm">Download Ollama from <a href="https://ollama.com" target="_blank" rel="noreferrer" className="text-earth-900 font-medium hover:underline">ollama.com</a>. Start it and pull a model:</p>
            <div className="bg-earth-900 text-earth-50 p-4 rounded-xl font-mono text-sm overflow-x-auto shadow-inner">
<pre>{`ollama run llama3`}</pre>
            </div>

            <h3 className="font-semibold text-earth-950 mt-6">2. Exposing Ollama to Docker</h3>
            <p className="text-sm">By default, Ollama binds to <code>localhost</code>. If PipelineOS is running in Docker, it cannot access your host's localhost. You must configure Ollama to listen on all interfaces.</p>
            
            <div className="bg-earth-50 border border-earth-200 p-4 rounded-xl">
              <h4 className="font-semibold text-sm mb-2 text-earth-900">macOS / Linux:</h4>
              <p className="text-sm mb-2">Set the environment variable before starting the Ollama server:</p>
              <code className="text-xs bg-white px-2 py-1 rounded border border-earth-200">OLLAMA_HOST=0.0.0.0 ollama serve</code>
            </div>

            <h3 className="font-semibold text-earth-950 mt-6">3. Configure PipelineOS</h3>
            <p className="text-sm">In PipelineOS Settings, set the API URL to reach your host machine:</p>
            <ul className="list-disc pl-5 space-y-1 text-sm">
              <li><strong>Mac/Windows:</strong> <code>http://host.docker.internal:11434</code></li>
              <li><strong>Linux:</strong> Use your machine's local IP (e.g., <code>http://192.168.1.100:11434</code>) or <code>http://172.17.0.1:11434</code> (Docker gateway).</li>
            </ul>
          </div>
        </section>

        {/* OpenAI Setup */}
        <section id="openai" className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-8 shadow-sm scroll-mt-24">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-earth-100 text-earth-800 rounded-xl">
              <Database className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-earth-950">Cloud AI with OpenAI</h2>
          </div>
          <p className="text-earth-700 mb-6">
            Use powerful cloud models like GPT-4o for Auto-Remediation.
          </p>
          <div className="space-y-4 text-earth-800 text-sm">
            <p>1. Get an API key from the <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" className="text-earth-900 font-medium hover:underline">OpenAI Dashboard</a>.</p>
            <p>2. In PipelineOS Settings, select <strong>OpenAI</strong> as the provider.</p>
            <p>3. Enter your API key and the desired model name (e.g., <code>gpt-4o</code>).</p>
            <p>You can also use OpenAI-compatible endpoints (like LiteLLM, vLLM, or LM Studio) by overriding the <strong>API URL</strong> setting.</p>
          </div>
        </section>

        {/* Operating Modes */}
        <section id="modes" className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-8 shadow-sm scroll-mt-24">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-earth-100 text-earth-800 rounded-xl">
              <Server className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-earth-950">Operating Modes</h2>
          </div>
          <p className="text-earth-700 mb-6">
            PipelineOS scales from a single machine to a multi-node cluster by automatically detecting your infrastructure.
          </p>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-earth-50 p-5 rounded-xl border border-earth-200">
              <h3 className="font-bold text-earth-950 mb-2">Simple Mode</h3>
              <p className="text-sm text-earth-700 mb-4">The default, zero-configuration mode for local development.</p>
              <ul className="text-sm space-y-2 text-earth-600">
                <li className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-emerald-500" /> Uses SQLite (file-based DB)</li>
                <li className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-emerald-500" /> In-memory Job Queue</li>
                <li className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-emerald-500" /> Repository Polling</li>
              </ul>
            </div>

            <div className="bg-earth-50 p-5 rounded-xl border border-earth-200">
              <h3 className="font-bold text-earth-950 mb-2">Advanced Mode</h3>
              <p className="text-sm text-earth-700 mb-4">For production, high-availability, and team usage.</p>
              <ul className="text-sm space-y-2 text-earth-600">
                <li className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-emerald-500" /> Uses MongoDB (Persistent)</li>
                <li className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-emerald-500" /> Redis Job Queue</li>
                <li className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-emerald-500" /> GitHub App Webhooks</li>
              </ul>
            </div>
          </div>
          
          <p className="text-sm text-earth-600 mt-6">
            To switch to Advanced mode, provide <code>MONGO_URL</code> and <code>REDIS_URL</code> in your <code>.env</code> file. The startup script will automatically boot the advanced infrastructure.
          </p>
        </section>

      </div>
    </div>
  );
}
