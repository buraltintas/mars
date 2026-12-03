-- Letters to Mars, shown on the Yeşil Vadi page. The portfolio's contact API writes
-- them (it checks the captcha and mails Burak); this site reads them. The sender's
-- email address is not kept here.
CREATE TABLE letters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  -- The secret in the "remove from the wall" link of Burak's email.
  remove_key TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX letters_shown ON letters (hidden, created_at);
