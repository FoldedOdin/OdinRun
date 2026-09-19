export default function PrivacyPolicy() {
  return (
    <div className="max-w-3xl mx-auto py-12">
      <div className="mb-10 border-b border-earth-300 pb-8">
        <h1 className="text-3xl font-bold text-earth-950 tracking-tight mb-3">Data Privacy Statement</h1>
        <p className="text-earth-600">Last updated: September 2026</p>
      </div>

      <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-a:text-earth-700">
        <h3>1. 100% Self-Hosted & Local Data Storage</h3>
        <p>
          OdinRun is 100% self-hosted, open-source CI/CD software. Because OdinRun runs entirely on your own infrastructure, all pipeline definitions, execution logs, environment secrets, and database records remain exclusively within your environment.
        </p>

        <h3>2. No Central Data Collection or Telemetry</h3>
        <p>
          We do not collect, store, track, or transmit any user accounts, repository data, usage metrics, or telemetry to external servers. Your instance operates fully isolated under your control.
        </p>

        <h3>3. Data Security & Control</h3>
        <p>
          Because all data resides on your servers, security, access control, and backups are completely within your administration. OdinRun provides built-in secret redacting to prevent accidental disclosure of sensitive credentials within stage logs.
        </p>
      </div>
    </div>
  );
}
