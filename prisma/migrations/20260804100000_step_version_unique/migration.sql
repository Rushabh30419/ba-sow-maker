-- Version numbers were assigned by reading the current version and writing
-- version + 1 from three separate call sites. Two saves landing together both
-- read 3 and both wrote 4, and nothing constrained the pair, so history could
-- quietly hold two rows claiming to be the same version.
--
-- Renumber any existing collision before constraining, keeping the oldest row
-- at the contested number. There are none in this database, but a constraint
-- that only works on an empty table is not a constraint.
WITH ranked AS (
  SELECT id,
         project_id,
         step_key,
         version,
         ROW_NUMBER() OVER (
           PARTITION BY project_id, step_key, version ORDER BY created_at, id
         ) AS dup_rank
  FROM step_versions
),
maxima AS (
  SELECT project_id, step_key, MAX(version) AS max_version
  FROM step_versions
  GROUP BY project_id, step_key
)
UPDATE step_versions sv
SET version = m.max_version + r.dup_rank - 1
FROM ranked r
JOIN maxima m ON m.project_id = r.project_id AND m.step_key = r.step_key
WHERE sv.id = r.id AND r.dup_rank > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "step_versions_project_id_step_key_version_key"
  ON "step_versions" ("project_id", "step_key", "version");
