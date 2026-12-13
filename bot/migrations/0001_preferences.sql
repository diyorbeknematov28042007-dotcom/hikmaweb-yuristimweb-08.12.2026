-- Bot-only preferences; no Mini App accounts, chat text, tokens or credentials.
CREATE TABLE IF NOT EXISTS bot_preferences (
 telegram_id TEXT PRIMARY KEY NOT NULL CHECK(length(telegram_id) BETWEEN 1 AND 20),
 lang TEXT CHECK(lang IS NULL OR lang IN ('uz','ru','en')),
 consent_until INTEGER NOT NULL DEFAULT 0 CHECK(consent_until >= 0)
) WITHOUT ROWID;
