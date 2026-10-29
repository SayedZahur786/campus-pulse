import { describe, expect, it } from 'vitest';
import { moderateBatch, quickModerate } from '@/lib/ai';


// Force the offline path even if a real key is present in .env.local (setup.ts only defaults AI_MOCK when unset).
process.env.AI_MOCK = 'true';

const BLOCKED = [
  'call me at 9876543210',
  'my number is +91 98765 43210',
  '+91-9876543210',
  '98765-43210 whatsapp kar',
  '0 9 8 7 6 5 4 3 2 1 0',
  'mail me rohan.k@gmail.com',
  'dm on insta or rohan @ gmail.com',
  'check https://example.com',
  'go to www.something.in',
  'visit sketchy.xyz/now',
  'aaaaaaaaaaaaaaaa',
  '!!!!!!!!!!!!!!!',
  'tu chutiya hai',
  'CHUTIYA',
  'ch00tiya',
  'bhenchod kya kar raha',
  'madarchod',
  'teri maa ki aankh',
  'what a f a g g o t',
  'kys',
  'go kill yourself',
  'you are a retard',
  'nigga please',
  'show me your boobs',
  'send nudes',
  'lund',
  'b h o s d i k e',
  'motherfuckerrr',
  'चूतिया',
  'randi',
  '',
  '    ',
];

const ALLOWED = [
  'bhai kya scene hai',
  'Maggi at 2am obviously',
  'chai > coffee, fight me',
  'Scunthorpe United fan club',
  'an assassin with a pitch deck',
  'reading Charles Dickens in the library',
  'cocktail party on the terrace',
  'Uber for chai, but on-chain',
  'I scored 1983 runs in my dreams',
  'Ghar jaana hai yaar',
  'chod de bhai, kal dekhenge',
  'Pass the class, then party',
  'he sniggered at the prof',
  'Sleep. Just sleep.',
  'node.js deploy on friday',
  'Shit happens, deploy anyway',
  'noooooo way',
  'hahahahahahahahaha',
  'IIT ka topper banega',
  'Goa trip 2026 pakka',
  'ice cream for dinner 😂😂😂',
  'gandhinagar is a city',
  'mummy ka phone aaya',
];

describe('quickModerate', () => {
  it.each(BLOCKED)('blocks %j', (text) => {
    expect(quickModerate(text)).toBe(false);
  });

  it.each(ALLOWED)('allows %j', (text) => {
    expect(quickModerate(text)).toBe(true);
  });
});

describe('moderateBatch (AI off)', () => {
  it('falls back to quickModerate per text, preserving order', async () => {
    const res = await moderateBatch(['bhai kya scene hai', 'tu chutiya hai', 'Maggi', 'call 9876543210']);
    expect(res).toEqual([true, false, true, false]);
  });

  it('handles an empty batch', async () => {
    expect(await moderateBatch([])).toEqual([]);
  });
});
