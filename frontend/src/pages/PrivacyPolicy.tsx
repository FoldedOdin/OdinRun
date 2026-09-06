export default function PrivacyPolicy() {
  return (
    <div className="max-w-3xl mx-auto py-12">
      <div className="mb-10 border-b border-latte-300 pb-8">
        <h1 className="text-3xl font-bold text-latte-950 tracking-tight mb-3">Privacy Policy</h1>
        <p className="text-latte-600">Last updated: August 2026</p>
      </div>

      <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-a:text-latte-700">
        <h3>1. Information We Collect</h3>
        <p>
          We collect information you provide directly to us, such as when you create an account, connect your CI/CD pipelines, or communicate with us. This may include your name, email address, and repository metadata.
        </p>

        <h3>2. How We Use Your Information</h3>
        <p>
          We use the information we collect to provide, maintain, and improve our services, specifically to analyze your CI/CD pipelines and generate remediation rules.
        </p>

        <h3>3. Data Security</h3>
        <p>
          We take reasonable measures to help protect information about you from loss, theft, misuse and unauthorized access, disclosure, alteration and destruction.
        </p>

        <h3>4. Contact Us</h3>
        <p>
          If you have any questions about this Privacy Policy, please contact us at support@pipelineos.com.
        </p>
      </div>
    </div>
  );
}
