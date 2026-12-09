import Link from "next/link";
import { BookOpen, Code2, KeyRound } from "lucide-react";

import FutureAtlasHeader from "@/components/shell/FutureAtlasHeader";
import AdminGate from "@/components/auth/AdminGate";
import ApiTokensPanel from "@/components/tokens/ApiTokensPanel";
import ApiDocs from "@/components/docs/ApiDocs";

const TABS = [
  { id: "keys", href: "/tokens", label: "API keys", icon: KeyRound },
  { id: "docs", href: "/docs", label: "API documentation", icon: Code2 },
  { id: "manual", href: "/manual", label: "User manual", icon: BookOpen },
] as const;

type Tab = (typeof TABS)[number]["id"];

/** The account owners' portal: one sign-in, three tabs. Nothing renders until the email is a registered owner. */
export default function DeveloperPortal({ tab }: { tab: Tab }) {
  return (
    <main className="min-h-screen bg-[#F8F9FC] text-slate-900">
      <FutureAtlasHeader />
      <section className="mx-auto max-w-7xl px-6 pb-20 pt-12 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-600">Developer portal</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
          Build with Future Atlas
          <span className="text-slate-400"> on your platform.</span>
        </h1>
        <p className="mt-4 max-w-2xl leading-7 text-slate-500">
          Create API keys, read the documentation, and follow the manual. For registered account owners only.
        </p>

        <nav className="mt-8 flex gap-2 overflow-x-auto">
          {TABS.map(({ id, href, label, icon: Icon }) => (
            <Link key={id} href={href}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition ${
                id === tab ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"}`}>
              <Icon size={15} /> {label}
            </Link>
          ))}
        </nav>

        <div className="mt-8">
          <AdminGate>
            {tab === "keys" ? <div className="max-w-3xl"><ApiTokensPanel /></div> : <ApiDocs variant={tab === "docs" ? "api" : "manual"} />}
          </AdminGate>
        </div>
      </section>
    </main>
  );
}
