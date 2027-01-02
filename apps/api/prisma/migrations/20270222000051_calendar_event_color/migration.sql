-- Existing events keep their stable, automatic color until explicitly changed.
ALTER TABLE "calendar_event" ADD COLUMN "color" "tag_color";
