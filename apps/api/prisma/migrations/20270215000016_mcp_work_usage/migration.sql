-- Estimates are counters per tool. Provider-reported totals are immutable per request.
CREATE TABLE agent_work_usage (
  work_id text NOT NULL REFERENCES agent_work(id) ON DELETE CASCADE ON UPDATE CASCADE,
  source text NOT NULL CHECK (source IN ('mcp','reported')),
  key text NOT NULL CHECK (length(key) BETWEEN 1 AND 128),
  input_tokens bigint NOT NULL CHECK (input_tokens >= 0),
  output_tokens bigint NOT NULL CHECK (output_tokens >= 0),
  calls bigint NOT NULL DEFAULT 1 CHECK (calls > 0),
  errors bigint NOT NULL DEFAULT 0 CHECK (errors >= 0 AND errors <= calls),
  PRIMARY KEY(work_id, source, key)
);
