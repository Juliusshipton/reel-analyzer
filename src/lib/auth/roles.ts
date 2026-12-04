import { createClient } from "@/lib/supabase/server";

export type UserRole = "Admin" | "User";

export async function getCurrentUserRole() {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw new Error(`Failed to verify the current user: ${userError.message}`);
  }
  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    if (
      error.code === "PGRST205" ||
      error.message.includes("Could not find the table 'public.user_roles'")
    ) {
      console.error(
        "User roles are not set up in Supabase. Dashboard access is restricted to the User role until src/lib/supabase/migrations/20261201_add_user_roles.sql is applied.",
      );
      return { user, role: "User" as const };
    }
    throw new Error(`Failed to load the current user's role: ${error.message}`);
  }

  const role: UserRole = data?.role === "Admin" ? "Admin" : "User";
  return { user, role };
}
