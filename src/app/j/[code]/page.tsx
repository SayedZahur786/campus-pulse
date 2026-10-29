// OWNER: S5 (join flow)
import { JoinClient } from './JoinClient';

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinClient code={code.toUpperCase()} />;
}
