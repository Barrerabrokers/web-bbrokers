import "server-only";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { DEFAULT_INVESTMENT_CONFIG, mergeConfig } from "./investment";
export const investmentTag = "site-config-home-investment";
const cached = unstable_cache(
  async () => {
    const { data, error } = await supabase
      .from("site_configs")
      .select("content")
      .eq("key", "home_investment")
      .abortSignal(AbortSignal.timeout(4500))
      .maybeSingle();
    if (error) throw error;
    return data?.content ?? null;
  },
  [investmentTag],
  { tags: [investmentTag], revalidate: 300 },
);
export async function readInvestment() {
  try {
    return mergeConfig(await cached());
  } catch {
    console.warn("Configuración de inversión no disponible");
    return DEFAULT_INVESTMENT_CONFIG;
  }
}
