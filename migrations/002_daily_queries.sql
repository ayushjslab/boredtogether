-- The visits primary key starts with guest_id. Daily summaries start with day.
CREATE INDEX visits_day_country_idx ON visits (day, country);
CREATE INDEX activity_results_ended_at_idx ON activity_results (ended_at);
CREATE INDEX guest_notes_status_created_idx ON guest_notes (status, created_at DESC);
