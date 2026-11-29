export type Tone = "amber" | "green" | "red" | "blue" | "gray" | "navy";

export const requestStatusLabel: Record<string, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
  revision_requested: "Perlu Revisi",
  cancelled: "Dibatalkan",
};
export const requestStatusTone: Record<string, Tone> = {
  pending: "amber",
  approved: "green",
  rejected: "red",
  revision_requested: "blue",
  cancelled: "gray",
};

export const sessionStatusLabel: Record<string, string> = {
  draft: "Draf",
  open: "Dibuka",
  closed: "Ditutup",
  completed: "Selesai",
};
export const sessionStatusTone: Record<string, Tone> = {
  draft: "gray",
  open: "green",
  closed: "amber",
  completed: "navy",
};

export const scheduleStatusLabel: Record<string, string> = {
  scheduled: "Terjadwal",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};
export const scheduleStatusTone: Record<string, Tone> = {
  scheduled: "blue",
  completed: "green",
  cancelled: "gray",
};

export const changeStatusLabel: Record<string, string> = {
  pending: "Menunggu Dosen",
  approved: "Disetujui",
  rejected: "Ditolak",
  offered: "Ditawarkan Waktu Baru",
};
export const changeStatusTone: Record<string, Tone> = {
  pending: "amber",
  approved: "green",
  rejected: "red",
  offered: "blue",
};

export const availabilityKindLabel: Record<string, string> = {
  mengajar: "Mengajar",
  rapat: "Rapat",
  seminar: "Seminar",
  penelitian: "Penelitian",
  tugas_fakultas: "Tugas Fakultas",
  luar_kampus: "Kegiatan Luar Kampus",
  pribadi: "Agenda Pribadi",
  lainnya: "Lainnya",
};

export const decisionActionLabel: Record<string, string> = {
  approve: "Jadwal disetujui",
  reject: "Pengajuan ditolak",
  request_revision: "Meminta revisi waktu",
  offer_alternative: "Menawarkan waktu alternatif",
  respond_revision: "Mengirim alternatif waktu baru",
  accept_offer: "Menerima penawaran waktu",
  decline_offer: "Menolak penawaran waktu",
  complete: "Ujian ditandai selesai",
  request_change: "Meminta perubahan jadwal",
  request_cancel: "Mengajukan pembatalan",
  approve_change: "Perubahan disetujui",
  reject_change: "Perubahan ditolak",
  offer_change: "Menawarkan waktu pengganti",
  accept_change_offer: "Menerima waktu pengganti",
  decline_change_offer: "Menolak waktu pengganti",
};

export const emailStatusLabel: Record<string, string> = {
  queued: "Antre",
  sending: "Mengirim",
  sent: "Terkirim",
  failed: "Gagal",
  skipped: "Dilewati (demo)",
};
export const emailStatusTone: Record<string, Tone> = {
  queued: "gray",
  sending: "blue",
  sent: "green",
  failed: "red",
  skipped: "amber",
};

export const emailKindLabel: Record<string, string> = {
  submission_received: "Konfirmasi Pengajuan",
  approved: "Jadwal Disetujui",
  rejected: "Pengajuan Ditolak",
  revision_requested: "Permintaan Revisi",
  offer_alternative: "Penawaran Waktu",
  change_approved: "Perubahan Disetujui",
  change_rejected: "Perubahan Ditolak",
  change_offered: "Penawaran Waktu Pengganti",
  cancelled: "Pembatalan Disetujui",
  reminder: "Pengingat Jadwal",
};