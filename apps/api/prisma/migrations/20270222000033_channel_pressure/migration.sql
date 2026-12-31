-- One transient aggregate per process. Loss on restart is intentional.
CREATE UNLOGGED TABLE crm_channel_pressure (
 replica uuid PRIMARY KEY,
 sampled_at timestamptz NOT NULL,
 received_ms integer NOT NULL,
 sent_ms integer NOT NULL,
 free integer NOT NULL
);
