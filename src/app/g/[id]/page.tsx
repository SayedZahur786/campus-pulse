// OWNER: S5
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="grid min-h-dvh place-items-center safe-px text-center">
      <p className="text-muted-foreground">groups (P1) · {id}</p>
    </main>
  );
}
