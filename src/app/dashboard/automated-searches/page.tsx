import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AutomatedSearchSettings } from "@/components/dashboard/AutomatedSearchSettings";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { getCurrentUserRole } from "@/lib/auth/roles";
import { getAutomatedSearches } from "@/lib/video/automatedSearch";

export const metadata: Metadata = {
  title: "Automated Search · Reel Analyzer",
};

export default async function AutomatedSearchesPage() {
  const identity = await getCurrentUserRole();
  if (!identity) {
    redirect("/");
  }
  if (identity.role !== "Admin") {
    redirect("/dashboard");
  }

  const searches = await getAutomatedSearches();

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-black">
      <DashboardHeader email={identity.user.email} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Automated Search
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Choose the searches to run, how often they run, and which YouTube
            filters to apply.
          </p>
        </header>
        <AutomatedSearchSettings searches={searches} />
      </main>
    </div>
  );
}
