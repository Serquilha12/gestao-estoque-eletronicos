import { NextResponse } from 'next/server';
import { db, canUsePrisma } from '@/src/prisma/db';
import { supabaseAdmin } from '@/src/lib/supabase/admin';

const DEFAULT_SUPABASE_URL = 'https://cdfhnmjcbohmiwpnebln.supabase.co';

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  let prismaWarning: string | undefined;

  // 1. Tentar via Prisma ORM Contract apenas quando habilitado (fora do Cloudflare Workers)
  if (canUsePrisma()) {
    try {
      const [utilizadores, categorias, produtos] = await Promise.all([
        db.orm.public.Utilizador.select('id').all(),
        db.orm.public.Categoria.select('id').all(),
        db.orm.public.Produto.select('id').all(),
      ]);

      return NextResponse.json({
        ok: true,
        driver: 'prisma',
        supabaseUrl,
        hasServiceRoleKey,
        utilizadores: utilizadores.length,
        categorias: categorias.length,
        produtos: produtos.length,
      });
    } catch (prismaError) {
      prismaWarning = prismaError instanceof Error ? prismaError.message : String(prismaError);
    }
  }

  // 2. Consulta direta via Supabase REST (instantâneo no Cloudflare Workers)
  try {
    const [uRes, cRes, pRes] = await Promise.all([
      supabaseAdmin.from('Utilizador').select('id'),
      supabaseAdmin.from('Categoria').select('id'),
      supabaseAdmin.from('Produto').select('id'),
    ]);

    const firstError = uRes.error || cRes.error || pRes.error;
    if (firstError) {
      return NextResponse.json(
        {
          ok: false,
          driver: 'supabase-rest',
          supabaseUrl,
          hasServiceRoleKey,
          utilizadores: 0,
          categorias: 0,
          produtos: 0,
          supabaseError: firstError.message || String(firstError),
          ...(prismaWarning ? { prismaWarning } : {}),
        },
        { status: 500 }
      );
    }

    const utilizadores = uRes.data ?? [];
    const categorias = cRes.data ?? [];
    const produtos = pRes.data ?? [];

    return NextResponse.json({
      ok: true,
      driver: 'supabase-rest',
      supabaseUrl,
      hasServiceRoleKey,
      utilizadores: utilizadores.length,
      categorias: categorias.length,
      produtos: produtos.length,
      ...(prismaWarning ? { prismaWarning } : {}),
    });
  } catch (supabaseError) {
    return NextResponse.json(
      {
        ok: false,
        driver: 'supabase-rest',
        supabaseUrl,
        hasServiceRoleKey,
        utilizadores: 0,
        categorias: 0,
        produtos: 0,
        supabaseError: supabaseError instanceof Error ? supabaseError.message : String(supabaseError),
        ...(prismaWarning ? { prismaWarning } : {}),
      },
      { status: 500 }
    );
  }
}
