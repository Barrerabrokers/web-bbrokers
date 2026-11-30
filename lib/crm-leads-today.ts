// Keep this predicate in SQL: filtering after LIMIT would omit eligible leads and
// make total/pageCount incorrect. PostgreSQL now() is stable within each query.
export const CRM_TODAY_CONDITION = `(
  EXISTS (
    SELECT 1 FROM crm_activities followup
    WHERE followup.lead_id = l.id
      AND followup.type IN ('tarea', 'follow_up')
      AND (followup.scheduled_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
        = (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  )
  OR EXISTS (
    SELECT 1 FROM (VALUES
      (to_jsonb(l)->>'nextFollowUp'), (to_jsonb(l)->>'followUpAt'),
      (to_jsonb(l)->>'next_follow_up'), (to_jsonb(l)->>'follow_up_at')
    ) AS dates(value)
    WHERE (NULLIF(dates.value, '')::timestamptz AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
      = (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  )
  OR (
    lower(btrim(l.status)) IN ('nuevo', 'new', 'open')
    AND (l.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
      = (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  )
  OR (lower(btrim(l.status)) = 'no contesta' AND l.updated_at < now() - interval '48 hours')
)`;
