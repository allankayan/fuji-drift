CREATE TABLE best_laps (
  player TEXT NOT NULL,
  board TEXT NOT NULL,
  name TEXT NOT NULL,
  points INTEGER NOT NULL,
  distance INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  PRIMARY KEY (board, player)
);
--> statement-breakpoint
CREATE INDEX drift_order ON best_laps (board, points DESC, ms ASC);
--> statement-breakpoint
CREATE INDEX time_order ON best_laps (board, ms ASC, points DESC);
