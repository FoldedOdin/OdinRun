import { Mail, MessageSquare } from "lucide-react";

export default function Support() {
  return (
    <div className="max-w-3xl mx-auto py-12">
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-earth-950 tracking-tight mb-3">Support</h1>
        <p className="text-earth-600 text-lg">We're here to help. Choose an option below to get in touch with our team.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-earth-50 text-earth-700 mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-earth-950 mb-2">Email Support</h3>
          <p className="text-earth-600 mb-6">Drop us an email and we'll get back to you within 24 hours.</p>
          <a href="mailto:support@pipelineos.com" className="inline-flex items-center text-sm font-medium text-earth-700 hover:text-earth-800">
            support@pipelineos.com
          </a>
        </div>

        <div className="rounded-2xl border border-earth-300 bg-white/60 backdrop-blur-md ring-1 ring-white/50 p-6 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-earth-50 text-earth-700 mb-4">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-earth-950 mb-2">Community Discord</h3>
          <p className="text-earth-600 mb-6">Join our community to chat with other users and the core team.</p>
          <a href="#" className="inline-flex items-center text-sm font-medium text-earth-700 hover:text-earth-800">
            Join the Discord
          </a>
        </div>
      </div>
    </div>
  );
}
