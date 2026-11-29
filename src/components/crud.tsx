"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { Button, Card, Dialog, EmptyState, Field, Input, Select, TableWrap, Td, Th, PageHeader, useToast, Badge } from "./ui";
import { crudAction } from "@/lib/actions/admin";
import type { CrudEntity } from "@/lib/validators";

export interface CrudField {
  key: string;
  label: string;
  type: "text" | "email" | "password" | "number" | "select" | "checkbox" | "date" | "textarea";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  defaultValue?: string | number | boolean;
}

export interface CrudRow {
  id: string;
  display: Record<string, string>;
  raw: Record<string, unknown>;
  inactive?: boolean;
}

export function CrudManager({
  entity,
  title,
  desc,
  columns,
  fields,
  rows,
  deleteMessage,
}: {
  entity: CrudEntity;
  title: string;
  desc?: string;
  columns: { key: string; label: string }[];
  fields: CrudField[];
  rows: CrudRow[];
  deleteMessage?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CrudRow | null>(null);
  const [deleting, setDeleting] = useState<CrudRow | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    if (!q.trim()) return rows;
    const s = q.toLowerCase();
    return rows.filter((r) => Object.values(r.display).some((v) => v.toLowerCase().includes(s)));
  }, [rows, q]);

  function openCreate() {
    const init: Record<string, unknown> = {};
    for (const f of fields) init[f.key] = f.defaultValue ?? (f.type === "checkbox" ? true : f.type === "number" ? 0 : "");
    setValues(init);
    setEditing(null);
    setOpen(true);
  }
  function openEdit(row: CrudRow) {
    const init: Record<string, unknown> = {};
    for (const f of fields) {
      const v = row.raw[f.key];
      init[f.key] = f.type === "password" ? "" : v ?? (f.type === "checkbox" ? false : "");
    }
    setValues(init);
    setEditing(row);
    setOpen(true);
  }

  function save() {
    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      let v = values[f.key];
      if (f.type === "number") v = v === "" || v === null ? null : Number(v);
      if ((f.type === "select" || f.type === "text" || f.type === "email" || f.type === "password") && v === "") v = f.required ? "" : f.type === "select" ? null : "";
      if (f.type === "checkbox") v = Boolean(v);
      payload[f.key] = v;
    }
    startTransition(async () => {
      const res = await crudAction(entity, editing ? "update" : "create", editing?.id ?? null, payload);
      if (res.ok) {
        toast.push(res.message ?? "Tersimpan.", "success");
        setOpen(false);
        router.refresh();
      } else {
        toast.push(res.error, "error");
      }
    });
  }

  function doDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const res = await crudAction(entity, "delete", deleting.id, {});
      if (res.ok) {
        toast.push(res.message ?? "Dihapus.", "success");
        setDeleting(null);
        router.refresh();
      } else {
        toast.push(res.error, "error");
      }
    });
  }

  return (
    <div>
      <PageHeader
        title={title}
        desc={desc}
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Tambah
          </Button>
        }
      />
      <Card>
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-xs">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input placeholder="Cari..." className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="Belum ada data" desc="Klik tombol Tambah untuk membuat data baru." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                {columns.map((c) => (
                  <Th key={c.key}>{c.label}</Th>
                ))}
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/60">
                  {columns.map((c) => (
                    <Td key={c.key}>
                      {c.key === "status" ? (
                        <Badge tone={row.display[c.key] === "Aktif" ? "green" : "gray"}>{row.display[c.key]}</Badge>
                      ) : (
                        <span className={c.key === columns[0].key ? "font-semibold text-slate-900" : ""}>{row.display[c.key]}</span>
                      )}
                    </Td>
                  ))}
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(row)} aria-label="Ubah">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-red-500 hover:bg-red-50" onClick={() => setDeleting(row)} aria-label="Hapus">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} title={`${editing ? "Ubah" : "Tambah"} ${title}`} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
              <Field label={f.label} required={f.required} help={f.help}>
                {f.type === "select" ? (
                  <Select value={String(values[f.key] ?? "")} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}>
                    <option value="">— Pilih —</option>
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                ) : f.type === "checkbox" ? (
                  <label className="flex h-10 cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                      checked={Boolean(values[f.key])}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked }))}
                    />
                    Aktif
                  </label>
                ) : f.type === "textarea" ? (
                  <Input value={String(values[f.key] ?? "")} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} placeholder={f.placeholder} />
                ) : (
                  <Input
                    type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type}
                    value={String(values[f.key] ?? "")}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                  />
                )}
              </Field>
            </div>
          ))}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button onClick={save} loading={pending}>
            Simpan
          </Button>
        </div>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Konfirmasi Hapus">
        <p className="text-sm text-slate-600">
          {deleteMessage ?? "Data yang dihapus tidak dapat dikembalikan. Data yang masih digunakan akan ditolak oleh sistem."}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleting(null)}>
            Batal
          </Button>
          <Button variant="danger" onClick={doDelete} loading={pending}>
            Hapus
          </Button>
        </div>
      </Dialog>
    </div>
  );
}