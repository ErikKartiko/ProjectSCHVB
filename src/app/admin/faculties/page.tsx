import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { faculties } from "@/db/schema";
import { CrudManager, type CrudRow } from "@/components/crud";

export const dynamic = "force-dynamic";

export default async function FacultiesPage() {
  await requireAdmin();
  const rows = await db.select().from(faculties).orderBy(faculties.name);
  const data: CrudRow[] = rows.map((f) => ({
    id: f.id,
    display: { code: f.code, name: f.name },
    raw: { code: f.code, name: f.name },
  }));
  return (
    <CrudManager
      entity="faculties"
      title="Fakultas"
      desc="Kelola data fakultas di lingkungan perguruan tinggi."
      columns={[{ key: "code", label: "Kode" }, { key: "name", label: "Nama Fakultas" }]}
      fields={[
        { key: "code", label: "Kode Fakultas", type: "text", required: true, placeholder: "FIK" },
        { key: "name", label: "Nama Fakultas", type: "text", required: true, placeholder: "Fakultas Ilmu Komputer" },
      ]}
      rows={data}
    />
  );
}