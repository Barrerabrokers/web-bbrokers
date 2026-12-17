import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canManageSiteSettings } from "@/lib/roles";
import { getServerSupabase } from "@/lib/supabase";
import { schema, types, limit, assetRoot } from "@/lib/site-config/investment";
import { investmentTag } from "@/lib/site-config/read-investment";
import { revalidatePath, revalidateTag } from "next/cache";
import sharp from "sharp";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !canManageSiteSettings(session.user.role))
    return new Response(null, { status: 403 });
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return new Response(null, { status: 415 });
  try {
    const body = await req.json();
    const db = getServerSupabase();
    if (body.upload) {
      const i = types.indexOf(body.type);
      if (i < 0 || !(body.size > 0 && body.size <= limit))
        return new Response(null, { status: 400 });
      const path =
        "home-inversion/" +
        crypto.randomUUID() +
        "." +
        ["jpg", "png", "webp"][i];
      const { data, error } = await db.storage
        .from("site-assets")
        .createSignedUploadUrl(path, { upsert: false });
      if (error) throw error;
      return Response.json({
        path,
        token: data.token,
        url: assetRoot + path.split("/")[1],
      });
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return new Response(null, { status: 400 });
    const content = parsed.data;
    await Promise.all(
      [...new Set([content.roof, content.building])]
        .filter(Boolean)
        .map(async (url) => {
          const res = await fetch(url, {
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
          });
          const bytes = Buffer.from(await res.arrayBuffer());
          if (!res.ok || bytes.length > limit) throw Error();
          const img = sharp(bytes, { limitInputPixels: 50000000 });
          const { format } = await img.metadata();
          if (
            !types.includes("image/" + format) ||
            res.headers.get("content-type")?.split(";")[0] !== "image/" + format
          )
            throw Error();
          await img.resize(1, 1).toBuffer();
        }),
    );
    const { error } = await db
      .from("site_configs")
      .upsert({
        key: "home_investment",
        content,
        updated_at: new Date().toISOString(),
        updated_by: session.user.id,
      });
    if (error) throw error;
    revalidateTag(investmentTag);
    revalidatePath("/");
    return Response.json({ ok: true });
  } catch {
    return new Response(null, { status: 500 });
  }
}
