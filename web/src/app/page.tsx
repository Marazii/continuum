import { redirect } from "next/navigation";

/**
 * Root page — redirects to /dashboard (authenticated) or /login.
 * Auth check will be refined once the AuthProvider middleware is wired up;
 * for now we always redirect to the dashboard so the layout shell is reachable.
 */
export default function RootPage() {
  // TODO: check auth state via cookies / server session
  // const session = await getSession();
  // if (!session) redirect("/login");

  redirect("/dashboard");
}
