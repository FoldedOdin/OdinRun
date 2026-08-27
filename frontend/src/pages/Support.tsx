import { Mail, MessageSquare } from "lucide-react";

export default function Support() {
  return (
    <div className="max-w-3xl mx-auto py-12">
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-slate-900 tracking-tight mb-3">Support</h1>
        <p className="text-slate-500 text-lg">We're here to help. Choose an option below to get in touch with our team.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-storm-50 text-storm-600 mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-2">Email Support</h3>
          <p className="text-slate-500 mb-6">Drop us an email and we'll get back to you within 24 hours.</p>
          <a href="mailto:support@pipelineos.com" className="inline-flex items-center text-sm font-medium text-storm-600 hover:text-storm-700">
            support@pipelineos.com
          </a>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-storm-50 text-storm-600 mb-4">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-2">Community Discord</h3>
          <p className="text-slate-500 mb-6">Join our community to chat with other users and the core team.</p>
          <a href="#" className="inline-flex items-center text-sm font-medium text-storm-600 hover:text-storm-700">
            Join the Discord
          </a>
        </div>
      </div>
    </div>
  );
}
