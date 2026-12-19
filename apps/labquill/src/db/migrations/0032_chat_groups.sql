-- A name for a group conversation. Who is in it is the conversation key
-- itself (the members' ids, sorted), exactly as for a direct message, so the
-- same access rule covers both: only the people in it can read or write.
CREATE TABLE IF NOT EXISTS chat_groups (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  dm_key text NOT NULL,
  name text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, dm_key)
);
