import { redirect } from "next/navigation";
import { getVerifiedSession } from "@/lib/session";

export const instant = false;

export default async function Home() {
  const session = await getVerifiedSession();
  if (session) redirect("/dashboard");
  redirect("/login");
}
