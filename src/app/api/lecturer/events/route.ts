import { getCurrentUser } from "@/lib/auth";
import { getLecturerEvents } from "@/lib/services/data";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "lecturer") return Response.json({ error: "Tidak berwenang" }, { status: 401 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const events = await getLecturerEvents(
    user.id,
    from ? new Date(from) : new Date(Date.now() - 30 * 86_400_000),
    to ? new Date(to) : new Date(Date.now() + 60 * 86_400_000),
  );
  return Response.json({ events });
}