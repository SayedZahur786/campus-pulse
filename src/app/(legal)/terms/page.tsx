// OWNER: S5
import Link from 'next/link';
import { Logo } from '@/components/shared';

export const metadata = { title: 'Terms · Campus Pulse' };

const RULES = [
  'You must be 18 or older to play.',
  'Campus Pulse is a free party game. There is no money, no betting, no tokens and nothing to win. Points cannot be redeemed for anything.',
  'Roast the situation, never the identity: no jokes about caste, religion, ethnicity, region, body, skin colour, sexuality, gender identity, disability or family.',
  'No sexual content about other players, no threats, no slurs, and no sharing anyone’s phone number, email or address.',
  'Hosts can remove players. Answers that break these rules are removed and may be reported.',
  'The game is provided as is. We may remove rooms or content that break these terms.',
];

export default function Page() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 safe-px safe-pt safe-pb py-8 leading-relaxed">
      <Link href="/"><Logo className="text-xl" /></Link>
      <h1 className="text-3xl font-bold">Terms</h1>
      <ol className="flex list-decimal flex-col gap-3 pl-5 text-muted-foreground">
        {RULES.map((r) => <li key={r}>{r}</li>)}
      </ol>
      <p className="text-sm text-muted-foreground">
        See also the <Link href="/privacy" className="underline">privacy policy</Link>.
      </p>
    </main>
  );
}
