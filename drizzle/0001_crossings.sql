CREATE TABLE crossings (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL,
  state TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX crossing_expiry ON crossings (expires);
