
import DashboardNavbar from "@/components/dashboard/DashboardNavbar";
import { getCurrentUserRole } from "@/lib/auth/roles";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await getCurrentUserRole();
  if (!identity) {
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <DashboardNavbar isAdmin={identity.role === "Admin"} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        {children}
      </main>
    </div>
  );
}
