// Blocklist for quickModerate (docs/MASTER_PLAN.md §3.9).
// Policy: block slurs (caste, religion, ethnicity, region, sexuality, gender identity, disability),
// family/sexual abuse terms (English, Hindi, Hinglish) and explicit sexual terms.
// Mild intensifiers ("damn", "shit", "wtf") are allowed: every player is 18+ and the AI layer
// (moderateBatch) judges context. Matching is on whole normalized tokens (see moderation.ts) so
// innocent words that merely contain a bad substring ("Scunthorpe", "assassin", "Dickens") pass.

/** Whole-token matches (lowercase, after leetspeak normalization). */
export const BLOCKED_WORDS: readonly string[] = [
  // English slurs
  'nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'faggots', 'fag', 'fags', 'dyke', 'tranny',
  'trannies', 'retard', 'retards', 'retarded', 'spastic', 'chink', 'chinks', 'paki', 'pakis', 'coon',
  'kike', 'wetback', 'gook', 'shemale',
  // Indian caste / religion / region / skin / identity slurs
  'chamar', 'bhangi', 'chuhra', 'katua', 'katwa', 'mulla', 'mulle', 'jihadi', 'sanghi', 'chinki',
  'chinky', 'kalua', 'chakka', 'chhakka', 'gandu', 'gaandu',
  // Hindi / Hinglish family & sexual abuse
  'madarchod', 'maderchod', 'madarchood', 'behenchod', 'bhenchod', 'behanchod', 'benchod', 'bhosdi',
  'bhosdike', 'bhosadike', 'bhosda', 'bhosdiwale', 'chutiya', 'chutiye', 'chutiyapa', 'chootiya', 'chutia', 'chootia', 'chut', 'choot',
  'lund', 'lauda', 'lavda', 'lawda', 'laude', 'lavde', 'gaand', 'gand', 'randi', 'randwa', 'raand',
  'harami', 'haramzada', 'haramzadi', 'kutiya', 'jhaant', 'jhant', 'tatte', 'chodu',
  // English explicit sexual / family abuse
  'motherfucker', 'motherfuckers', 'motherfucking', 'cunt', 'cunts', 'whore', 'whores', 'slut', 'sluts',
  'pussy', 'pussies', 'dick', 'dicks', 'cock', 'cocks', 'penis', 'vagina', 'boobs', 'boob', 'tits',
  'titties', 'blowjob', 'handjob', 'cum', 'cumming', 'porn', 'porno', 'pornhub', 'xxx', 'xvideos',
  'nude', 'nudes', 'horny', 'dildo', 'orgasm', 'rape', 'raped', 'rapist', 'molest', 'incest',
  'bitch', 'bitches',
  // self-harm / threats shorthand
  'kys',
  // Devanagari abuse
  'मादरचोद', 'बहनचोद', 'भोसड़ी', 'भोसडी', 'चूतिया', 'चुतिया', 'रंडी', 'लंड', 'गांडू', 'हरामी', 'चमार', 'भंगी',
];

/** Multi-token phrases (space separated, normalized). */
export const BLOCKED_PHRASES: readonly string[] = [
  'kill yourself', 'kill urself', 'go die', 'hang yourself', 'slit your', 'i will kill you',
  'ill kill you', 'i ll kill you', 'teri maa ki', 'teri ma ki', 'teri behen ki', 'teri bhen ki', 'son of a bitch',
  'sexual favours', 'have sex with',
];

/**
 * Substrings blocked anywhere in the letters-only text. Only roots that never occur inside
 * innocent English/Hinglish words belong here (keeps the Scunthorpe problem away).
 */
export const BLOCKED_SUBSTRINGS: readonly string[] = [
  'madarchod', 'maderchod', 'behenchod', 'bhenchod', 'behanchod', 'bhosdi', 'bhosad', 'motherfuck',
  'chutiy', 'chootiy', 'faggot', 'pornhub', 'xvideos',
];
