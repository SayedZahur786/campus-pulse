// OWNER: S6
export default async function Page({ params }: { params: Promise<{ roundId: string }> }) {
  const { roundId } = await params;
  return (
    <main className="grid min-h-dvh place-items-center safe-px text-center">
      <p className="text-muted-foreground">verify (P1) · {roundId}</p>
    </main>
  );
}
