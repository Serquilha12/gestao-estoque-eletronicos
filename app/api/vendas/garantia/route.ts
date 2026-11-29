import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/src/lib/auth';
import { verifyWarrantyByQuery } from '@/src/lib/sales';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') ?? '';
  if (!q.trim()) {
    return NextResponse.json({ ok: true, resultados: [] });
  }

  try {
    const resultados = await verifyWarrantyByQuery(q);
    return NextResponse.json({ ok: true, resultados });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Erro ao consultar garantia.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
