import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { canManageSiteSettings } from "@/lib/roles";
import { readInvestment } from "@/lib/site-config/read-investment";
import { Editor } from "./editor";
export default async function Page() {
  const session = await getServerSession(authOptions);
  if (!canManageSiteSettings(session?.user.role)) redirect("/admin");
  return <Editor initial={await readInvestment()} />;
}
