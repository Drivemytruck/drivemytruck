/**
 * Contact details are only shared after a booking, so free-text fields must not contain
 * phone numbers, email addresses or ways to move the conversation off the platform
 * (WhatsApp, social media). Returns an error message, or null if the text is fine.
 * It won't catch everything — it's there to stop the obvious ways round it.
 */
const EMAIL = /[A-Z0-9._%+-]+\s*(@|\(at\)|\[at\]|\bat\b|małpa|malpa)\s*[A-Z0-9.-]+\s*(\.|\(dot\)|\[dot\]|\bdot\b|kropka)\s*[A-Z]{2,}/i;
// UK-style numbers: 07xxx xxxxxx, +44 7xxx, 01xx / 02x landlines — allowing spaces, dots and dashes.
const PHONE = /(\+?44[\s.-]*\(?0?\)?|\b0)[\s.-]*\d(?:[\s.-]*\d){8,9}\b/;
const LONG_DIGITS = /(?:\d[\s.-]*){10,}/;
// Moving the chat elsewhere: messaging apps, social media, email providers, @handles.
const OFF_PLATFORM =
  /\b(whats\s?app|wh?atsap+|wa\.me|telegram|viber|signal\s?app|messenger|facebook|fb\.com|instagram|insta|snapchat|tiktok|linkedin|gmail|hotmail|outlook\.|yahoo|icloud|proton\s?mail|wp\.pl|onet\.pl|o2\.pl|interia)\b|(^|\s)@[a-z0-9_.]{3,}|\b(dot|kropka)\s*(com|co\.?uk|pl)\b/i;

// Numbers written as words ("zero seven seven…", "zero siedem siedem…").
const NUMBER_WORDS = new Set(
  "zero oh nought one two three four five six seven eight nine jeden jedna dwa dwie trzy cztery pięć piec sześć szesc siedem osiem dziewięć dziewiec double triple podwójne".split(" "),
);

function spelledOutNumber(text: string) {
  let run = 0;
  for (const token of text.toLowerCase().split(/[\s,.;:/()+-]+/)) {
    if (!token) continue;
    if (/^\d+$/.test(token)) run += token.length;
    else if (NUMBER_WORDS.has(token)) run += 1;
    else run = 0;
    if (run >= 9) return true;
  }
  return false;
}

export function contactDetailsError(...texts: (string | null | undefined)[]) {
  for (const t of texts) {
    if (!t) continue;
    if (EMAIL.test(t) || PHONE.test(t) || LONG_DIGITS.test(t) || OFF_PLATFORM.test(t) || spelledOutNumber(t)) {
      return "Please keep contact on Drive My Truck — no phone numbers, emails, WhatsApp or social media. Contact details are shared automatically once a booking is confirmed.";
    }
  }
  return null;
}
