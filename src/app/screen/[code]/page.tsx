// OWNER: S3 (big screen)
import { Suspense } from 'react';
import { ScreenApp } from '@/components/screen/ScreenApp';

export const metadata = { title: 'Big screen · Campus Pulse' };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <Suspense fallback={null}>
      <ScreenApp code={code.toUpperCase()} />
    </Suspense>
  );
}
