// OWNER: S5
import Link from 'next/link';
import { Logo } from '@/components/shared';

export const metadata = { title: 'Privacy · Campus Pulse' };

export default function Page() {
  return (
    <main className="prose-invert mx-auto flex max-w-xl flex-col gap-5 safe-px safe-pt safe-pb py-8 leading-relaxed">
      <Link href="/"><Logo className="text-xl" /></Link>
      <h1 className="text-3xl font-bold">Privacy, in plain words</h1>

      <Section title="Who can play">Campus Pulse is for adults only (18+). You confirm this when you join.</Section>
      <Section title="What we collect">
        A random anonymous account id (no email, no phone, no password), the nickname and emoji you pick, any optional
        &quot;fun facts&quot; you type, and what you answer and vote during a game.
      </Section>
      <Section title="What stays in the room">
        Answers, facts and votes are only shown to the people in that room. We never sell them, never use them for ads,
        and never use private room content for anything outside the room.
      </Section>
      <Section title="AI">
        To write questions and host lines, short snippets (questions, answers, nicknames, the facts you chose to share)
        are sent to our AI provider to generate a response. They are not used to identify you.
      </Section>
      <Section title="How long we keep it">Rooms and everything in them expire after 7 days.</Section>
      <Section title="Moderation">
        Answers are checked for slurs, explicit content and personal details (phone numbers, emails, addresses) before
        they appear on screen. Anyone can report an answer; the host can remove players.
      </Section>
      <Section title="No money">There is no money, betting, tokens or prizes. Points are just for fun.</Section>
      <Section title="Delete your data">
        Go to <Link href="/me" className="underline">My data</Link> and tap &quot;Delete my data&quot;. It removes your
        account and everything you submitted, immediately.
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground">{children}</p>
    </section>
  );
}
