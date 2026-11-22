CREATE TABLE IF NOT EXISTS club_events(
  event_id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  opponent VARCHAR(120) NULL,
  is_home TINYINT(1) NOT NULL DEFAULT 1,
  event_date DATETIME NOT NULL,
  venue VARCHAR(160) NULL,
  competition VARCHAR(120) NULL,
  description TEXT NULL,
  stream_url VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_event_date(event_date)
) ENGINE=InnoDB;