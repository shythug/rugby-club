USE rugby_club;
ALTER TABLE fixtures ADD COLUMN video_url VARCHAR(255) NULL AFTER match_report;
ALTER TABLE news ADD COLUMN video_url VARCHAR(255) NULL AFTER image_url;
