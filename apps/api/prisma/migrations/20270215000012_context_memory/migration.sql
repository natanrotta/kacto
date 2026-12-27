-- Last confirmed summaries of a single agent and subject, independent of
-- the volume of unrelated work in the account.
CREATE INDEX agent_work_context_summary_idx
  ON agent_work (account_id, agent_id, subject_type, subject_id, confirmed_at DESC, id DESC)
  WHERE status = 'done' AND confirmed_at IS NOT NULL AND summary IS NOT NULL;
