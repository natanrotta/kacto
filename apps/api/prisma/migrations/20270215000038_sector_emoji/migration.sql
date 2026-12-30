-- Sectors from the icon-based preview get a neutral default.
ALTER TABLE sector RENAME COLUMN icon TO emoji;
UPDATE sector SET emoji = '💬';
ALTER TABLE sector DROP COLUMN color;
