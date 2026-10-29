// OWNER: S3
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <main className="grid min-h-dvh place-items-center safe-px text-center">
      <p className="text-muted-foreground">big screen · {code}</p>
    </main>
  );
}
