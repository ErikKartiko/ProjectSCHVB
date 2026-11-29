-- Project Scheduler: constraint integritas tingkat database.
-- Jalankan setelah `npx drizzle-kit push` (seed menjalankannya otomatis).

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Satu dosen tidak boleh memiliki dua jadwal aktif yang bertumpang tindih,
-- dihitung pada interval [start_at, end_at + buffer).
DO $$ BEGIN
  ALTER TABLE confirmed_schedules ADD CONSTRAINT no_lecturer_overlap
  EXCLUDE USING gist (
    lecturer_id WITH =,
    tsrange(
      start_at AT TIME ZONE 'UTC',
      (end_at AT TIME ZONE 'UTC') + (buffer_minutes * interval '1 minute'),
      '[)'
    ) WITH &&
  ) WHERE (is_active AND status <> 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Maksimal tiga alternatif per pengajuan (priority unik 1..3 + unique(request_id, priority)).
DO $$ BEGIN
  ALTER TABLE schedule_options ADD CONSTRAINT options_priority_range CHECK (priority BETWEEN 1 AND 3);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE schedule_options ADD CONSTRAINT options_time_order CHECK (end_at > start_at);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE lecturer_availability ADD CONSTRAINT availability_time_order CHECK (end_at > start_at);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE confirmed_schedules ADD CONSTRAINT confirmed_time_order CHECK (end_at > start_at);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE confirmed_schedules ADD CONSTRAINT confirmed_duration_positive CHECK (duration_minutes > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE courses ADD CONSTRAINT courses_duration_positive CHECK (default_duration_minutes > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE course_offerings ADD CONSTRAINT offerings_duration_positive CHECK (duration_minutes > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE assessment_sessions ADD CONSTRAINT sessions_duration_positive CHECK (duration_minutes IS NULL OR duration_minutes > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE project_groups ADD CONSTRAINT groups_duration_positive CHECK (duration_minutes IS NULL OR duration_minutes > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE assessment_sessions ADD CONSTRAINT sessions_submission_order CHECK (submission_end > submission_start);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE assessment_sessions ADD CONSTRAINT sessions_exam_order CHECK (exam_end_date >= exam_start_date);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;