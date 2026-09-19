export default function TermsConditions() {
  return (
    <div className="max-w-3xl mx-auto py-12">
      <div className="mb-10 border-b border-earth-300 pb-8">
        <h1 className="text-3xl font-bold text-earth-950 tracking-tight mb-3">Terms of Service</h1>
        <p className="text-earth-600">Last updated: September 2026</p>
      </div>

      <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-a:text-earth-700">
        <h3>1. Acceptance of Terms</h3>
        <p>
          By accessing and using OdinRun, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our software.
        </p>

        <h3>2. Use of Service</h3>
        <p>
          You agree to use OdinRun only for its intended purpose of orchestrating, running, and managing CI/CD pipelines. You must not use the software for any illegal or unauthorized purpose.
        </p>

        <h3>3. Intellectual Property</h3>
        <p>
          The software and its original source code, features, and branding are owned by OdinRun and are distributed as open-source software under its respective license.
        </p>

        <h3>4. Self-Hosted Responsibility</h3>
        <p>
          As OdinRun is self-hosted software, you are solely responsible for maintaining the infrastructure, security, backups, and network environment on which your OdinRun instance operates.
        </p>
      </div>
    </div>
  );
}
