-- How an ADMIN wants an agent to work, for the AI client connected as it.
-- Every agent starts with none. To undo it, drop the column: only these texts
-- are lost.
ALTER TABLE "agent" ADD COLUMN "instructions" TEXT;

-- None is NULL, never a blank text (`MAX_AGENT_INSTRUCTIONS`).
ALTER TABLE "agent" ADD CONSTRAINT "agent_instructions_chk" CHECK (
    char_length("instructions") <= 8000 AND "instructions" ~ '\S'
);
