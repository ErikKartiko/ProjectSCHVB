import { describe, it, expect } from "vitest";
import { overlaps, jktToUtc, jktParts, addMinutes } from "../src/lib/time";
import { effectiveDuration, effectiveBuffer } from "../src/lib/services/scheduling";
import { verifyToken, hashToken, newReferenceCode, randomToken } from "../src/lib/tokens";
import { submitSchema } from "../src/lib/validators";

describe("Deteksi benturan interval [start, end + buffer)", () => {
  const start = jktToUtc("2026-12-03", "09:00");
  const end = jktToUtc("2026-12-03", "09:20");
  const paddedEnd = addMinutes(end, 5); // buffer 5 menit -> 09:25

  it("mulai tepat di akhir ujian (09:20) masih bentrok karena buffer", () => {
    expect(overlaps(start, paddedEnd, jktToUtc("2026-12-03", "09:20"), jktToUtc("2026-12-03", "09:40"))).toBe(true);
  });

  it("mulai tepat di akhir buffer (09:25) TIDAK bentrok", () => {
    expect(overlaps(start, paddedEnd, jktToUtc("2026-12-03", "09:25"), jktToUtc("2026-12-03", "09:45"))).toBe(false);
  });

  it("interval bersarang terdeteksi bentrok", () => {
    expect(overlaps(start, paddedEnd, jktToUtc("2026-12-03", "09:05"), jktToUtc("2026-12-03", "09:10"))).toBe(true);
  });

  it("interval sebelum ujian tidak bentrok", () => {
    expect(overlaps(start, paddedEnd, jktToUtc("2026-12-03", "08:00"), jktToUtc("2026-12-03", "09:00"))).toBe(false);
  });
});

describe("Konversi zona waktu Asia/Jakarta", () => {
  it("input WIB 09:00 tersimpan sebagai 02:00 UTC", () => {
    expect(jktToUtc("2026-12-03", "09:00").toISOString()).toBe("2026-12-03T02:00:00.000Z");
  });
  it("round-trip UTC -> WIB konsisten", () => {
    const d = jktToUtc("2026-12-03", "23:30");
    expect(jktParts(d)).toEqual({ date: "2026-12-03", time: "23:30" });
  });
});

describe("Pewarisan durasi & buffer", () => {
  const course = { defaultDurationMinutes: 15 };
  const offering = { durationMinutes: 20, bufferMinutes: 5 };
  it("kelompok > sesi > penawaran/mata kuliah", () => {
    expect(effectiveDuration({ durationMinutes: 30 }, { durationMinutes: 25 }, offering, course)).toBe(30);
    expect(effectiveDuration({ durationMinutes: null }, { durationMinutes: 25 }, offering, course)).toBe(25);
    expect(effectiveDuration(null, { durationMinutes: null }, offering, course)).toBe(20);
  });
  it("buffer sesi menimpa buffer kelas", () => {
    expect(effectiveBuffer({ bufferMinutes: 10 }, offering)).toBe(10);
    expect(effectiveBuffer({ bufferMinutes: null }, offering)).toBe(5);
  });
});

describe("Token & kode referensi", () => {
  it("verifikasi hash token benar/salah", () => {
    const t = randomToken(24);
    expect(verifyToken(t, hashToken(t))).toBe(true);
    expect(verifyToken(t + "x", hashToken(t))).toBe(false);
  });
  it("format kode referensi PS-XXXXXX", () => {
    expect(newReferenceCode()).toMatch(/^PS-[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe("Validasi formulir pengajuan", () => {
  const valid = {
    groupName: "Kelompok 9",
    projectTitle: "Aplikasi Ujian",
    leaderName: "Ketua Uji",
    leaderNim: "111",
    leaderEmail: "ketua@student.demo.local",
    members: [{ nim: "222", name: "Anggota Uji" }],
    options: [{ date: "2026-12-03", time: "09:00" }],
  };
  it("menerima data valid", () => {
    expect(submitSchema.safeParse(valid).success).toBe(true);
  });
  it("menolak NIM duplikat dalam kelompok", () => {
    const r = submitSchema.safeParse({ ...valid, members: [{ nim: "111", name: "Duplikat" }] });
    expect(r.success).toBe(false);
  });
  it("menolak lebih dari tiga alternatif", () => {
    const r = submitSchema.safeParse({
      ...valid,
      options: [
        { date: "2026-12-03", time: "09:00" },
        { date: "2026-12-03", time: "10:00" },
        { date: "2026-12-03", time: "11:00" },
        { date: "2026-12-03", time: "12:00" },
      ],
    });
    expect(r.success).toBe(false);
  });
  it("menolak email tidak valid", () => {
    expect(submitSchema.safeParse({ ...valid, leaderEmail: "bukan-email" }).success).toBe(false);
  });
});