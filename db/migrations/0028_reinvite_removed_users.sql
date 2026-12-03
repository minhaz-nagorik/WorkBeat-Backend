-- A removed user (disabled_at set) keeps their row for history, but no longer holds the email:
-- they can be invited again. One account per email now counts only users who are not removed.
BEGIN;
ALTER TABLE users DROP CONSTRAINT users_email_key;
CREATE UNIQUE INDEX users_email_active ON users (email) WHERE disabled_at IS NULL;

CREATE OR REPLACE FUNCTION email_has_user(p_email citext) RETURNS bool
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM users WHERE email = p_email AND disabled_at IS NULL)
$$;
COMMIT;
