-- Purge is opt-in after checking the backup and reference inventories.
CREATE TABLE crm_purge_control (
 id int PRIMARY KEY CHECK (id=1), enabled boolean NOT NULL DEFAULT false
);
INSERT INTO crm_purge_control(id) VALUES(1);
