-- Events drawn on the week grid have a length. "HH:MM", lab local time, like
-- at_time; null for an all-day event or one with only a start.
ALTER TABLE events ADD COLUMN IF NOT EXISTS end_time text;
