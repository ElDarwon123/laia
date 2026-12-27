import { Suspense } from 'react';
import { connection } from 'next/server';
import LaiaApp from '@/components/LaiaApp';
import {
  getDashboardStats,
  getDb,
  getDocumentBlocks,
  listDocumentsWithCounts,
} from '@/lib/db';

async function LaiaLoader() {
  await connection();
  const db = await getDb();
  const documents = await listDocumentsWithCounts(db);
  const activeDocId = documents[0]?.id ?? null;
  const blocks = activeDocId ? await getDocumentBlocks(db, activeDocId) : [];
  const stats = await getDashboardStats(db);

  return (
    <LaiaApp
      initialDocuments={documents}
      initialActiveDocId={activeDocId}
      initialBlocks={blocks}
      initialStats={stats}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center bg-[#fafaf9] text-sm text-zinc-500">
          Cargando Laia...
        </div>
      }
    >
      <LaiaLoader />
    </Suspense>
  );
}
