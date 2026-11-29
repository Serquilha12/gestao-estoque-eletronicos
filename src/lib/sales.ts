import 'server-only';

import { db, canUsePrisma, reportPrismaSuccess, reportPrismaFailure } from '@/src/prisma/db';
import { supabaseAdmin } from '@/src/lib/supabase/admin';
import { saleCreateSchema, type SaleCreateInput } from '@/src/lib/validators';
import {
  recordSalePayment,
  getSalePaymentMethod,
  encodeSaleMotivo,
  decodeSaleMotivoMeta,
} from '@/src/lib/sales-payments';
import { decodeElectronicsProduct } from '@/src/lib/catalog';

export type SaleCartItem = {
  produtoId: number;
  quantidade: number;
  numeroSerieImei?: string | null;
  garantiaMeses?: number;
  notas?: string | null;
};

function money(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Preço de produto inválido.');
  }
  return parsed;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function createSale(utilizadorId: number, input: SaleCreateInput) {
  const parsed = saleCreateSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Itens de venda inválidos.');
  }

  // Agregar quantidades e preservar números de série/IMEI e notas por produtoId
  const itensMap = new Map<
    number,
    { quantidade: number; numeroSerieImei: string | null; notas: string | null }
  >();

  for (const item of parsed.data.itens) {
    const existing = itensMap.get(item.produtoId);
    if (existing) {
      const mergedImei = [existing.numeroSerieImei, item.numeroSerieImei]
        .filter(Boolean)
        .join(', ');
      const mergedNotas = [existing.notas, item.notas].filter(Boolean).join('; ');
      itensMap.set(item.produtoId, {
        quantidade: existing.quantidade + item.quantidade,
        numeroSerieImei: mergedImei || null,
        notas: mergedNotas || null,
      });
    } else {
      itensMap.set(item.produtoId, {
        quantidade: item.quantidade,
        numeroSerieImei: item.numeroSerieImei ?? null,
        notas: item.notas ?? null,
      });
    }
  }

  // 1. Tentar primeiro via Prisma ORM (se disponível)
  if (canUsePrisma()) {
    try {
      const res = await db.transaction(async (tx) => {
        const produtos = await tx.orm.public.Produto.select(
          'id',
          'codigo',
          'nome',
          'descricao',
          'precoVenda',
          'stockActual',
          'activo'
        ).all();
        const produtoPorId = new Map(produtos.map((produto) => [produto.id, produto]));
        const calculados: Array<{
          produtoId: number;
          quantidade: number;
          precoUnitario: string;
          subtotal: string;
          numeroSerieImei: string | null;
          garantiaMeses: number;
          notas: string | null;
        }> = [];
        let total = 0;

        for (const [produtoId, info] of itensMap) {
          const produto = produtoPorId.get(produtoId);
          if (!produto) throw new Error('Produto não encontrado.');
          if (!produto.activo) throw new Error(`O produto ${produto.nome} está inactivo.`);
          if (produto.stockActual < info.quantidade) {
            throw new Error(`Stock insuficiente para o produto ${produto.nome}.`);
          }

          const meta = decodeElectronicsProduct(produto);
          const preco = money(produto.precoVenda);
          const subtotal = roundMoney(preco * info.quantidade);
          total = roundMoney(total + subtotal);
          calculados.push({
            produtoId,
            quantidade: info.quantidade,
            precoUnitario: preco.toFixed(2),
            subtotal: subtotal.toFixed(2),
            numeroSerieImei: info.numeroSerieImei,
            garantiaMeses: meta.garantiaMeses,
            notas: info.notas,
          });
        }

        const venda = await tx.orm.public.Venda.create({
          utilizadorId,
          total: total.toFixed(2),
        });

        for (const item of calculados) {
          await tx.orm.public.ItemVenda.create({
            vendaId: venda.id,
            produtoId: item.produtoId,
            quantidade: item.quantidade,
            precoUnitario: item.precoUnitario,
            subtotal: item.subtotal,
          });

          const updatePlan = tx.sql.public.produto
            .update((fields, fns) => ({
              stockActual: fns.raw`${fields.stockActual} - ${item.quantidade}`.returns('pg/int4@1'),
            }))
            .where((fields, fns) =>
              fns.and(
                fns.eq(fields.id, item.produtoId),
                fns.gte(fields.stockActual, item.quantidade)
              )
            )
            .returning('id', 'stockActual')
            .build();
          const updated = await tx.query(updatePlan);

          if (updated.length !== 1) {
            throw new Error('Stock insuficiente para concluir a venda.');
          }

          const postStock = updated[0]!.stockActual;
          const prevStock = postStock + item.quantidade;

          await tx.orm.public.MovimentoStock.create({
            produtoId: item.produtoId,
            utilizadorId,
            tipo: 'SAIDA',
            quantidade: item.quantidade,
            stockAnterior: prevStock,
            stockPosterior: postStock,
            motivo: encodeSaleMotivo(Number(venda.id), parsed.data.metodoPagamento, {
              clienteNome: parsed.data.clienteNome,
              clienteContacto: parsed.data.clienteContacto,
              clienteNuit: parsed.data.clienteNuit,
              referenciaPagamento: parsed.data.referenciaPagamento,
              numeroSerieImei: item.numeroSerieImei,
              garantiaMeses: item.garantiaMeses,
              notas: item.notas,
            }),
          });
        }

        recordSalePayment({
          vendaId: Number(venda.id),
          metodoPagamento: parsed.data.metodoPagamento,
          total: total.toFixed(2),
          criadoEm: new Date().toISOString(),
          referenciaPagamento: parsed.data.referenciaPagamento,
          clienteNome: parsed.data.clienteNome,
          clienteContacto: parsed.data.clienteContacto,
          clienteNuit: parsed.data.clienteNuit,
          itensMeta: calculados.map((c) => ({
            produtoId: c.produtoId,
            numeroSerieImei: c.numeroSerieImei,
            garantiaMeses: c.garantiaMeses,
            notas: c.notas,
          })),
        });

        return {
          id: venda.id,
          total: total.toFixed(2),
          metodoPagamento: parsed.data.metodoPagamento,
          valorRecebido: parsed.data.valorRecebido,
          troco: parsed.data.troco,
          referenciaPagamento: parsed.data.referenciaPagamento,
          clienteNome: parsed.data.clienteNome,
          clienteContacto: parsed.data.clienteContacto,
          clienteNuit: parsed.data.clienteNuit,
          observacoes: parsed.data.observacoes,
          itens: calculados,
        };
      });
      reportPrismaSuccess();
      return res;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('não encontrado') ||
          err.message.includes('inactivo') ||
          err.message.includes('insuficiente'))
      ) {
        throw err;
      }
      reportPrismaFailure(err);
    }
  }

  // 2. Supabase REST (execução direta e instantânea ~40ms)
  const { data: produtosRaw } = await supabaseAdmin
    .from('Produto')
    .select('*');

  const produtos = produtosRaw ?? [];
  const produtoPorId = new Map(produtos.map((p) => [Number(p.id), p]));
  const calculados: Array<{
    produtoId: number;
    quantidade: number;
    precoUnitario: string;
    subtotal: string;
    numeroSerieImei: string | null;
    garantiaMeses: number;
    notas: string | null;
  }> = [];
  let total = 0;

  for (const [produtoId, info] of itensMap) {
    const produto = produtoPorId.get(produtoId);
    if (!produto) throw new Error('Produto não encontrado.');
    if (!produto.activo) throw new Error(`O produto ${produto.nome} está inactivo.`);
    const currentStock = Number(produto.stockActual);
    if (currentStock < info.quantidade) {
      throw new Error(`Stock insuficiente para o produto ${produto.nome}.`);
    }

    const meta = decodeElectronicsProduct(produto);
    const preco = money(produto.precoVenda);
    const subtotal = roundMoney(preco * info.quantidade);
    total = roundMoney(total + subtotal);
    calculados.push({
      produtoId,
      quantidade: info.quantidade,
      precoUnitario: preco.toFixed(2),
      subtotal: subtotal.toFixed(2),
      numeroSerieImei: info.numeroSerieImei,
      garantiaMeses: meta.garantiaMeses,
      notas: info.notas,
    });
  }

  const { data: venda, error: vendaErr } = await supabaseAdmin
    .from('Venda')
    .insert({
      utilizadorId,
      total: total.toFixed(2),
    })
    .select()
    .single();

  if (vendaErr || !venda) throw new Error(vendaErr?.message || 'Erro ao registar venda.');

  for (const item of calculados) {
    await supabaseAdmin.from('ItemVenda').insert({
      vendaId: venda.id,
      produtoId: item.produtoId,
      quantidade: item.quantidade,
      precoUnitario: item.precoUnitario,
      subtotal: item.subtotal,
    });

    const prod = produtoPorId.get(item.produtoId);
    const prevStock = Number(prod?.stockActual ?? 0);
    const postStock = Math.max(0, prevStock - item.quantidade);

    await supabaseAdmin
      .from('Produto')
      .update({ stockActual: postStock })
      .eq('id', item.produtoId);

    await supabaseAdmin.from('MovimentoStock').insert({
      produtoId: item.produtoId,
      utilizadorId,
      tipo: 'SAIDA',
      quantidade: item.quantidade,
      stockAnterior: prevStock,
      stockPosterior: postStock,
      motivo: encodeSaleMotivo(Number(venda.id), parsed.data.metodoPagamento, {
        clienteNome: parsed.data.clienteNome,
        clienteContacto: parsed.data.clienteContacto,
        clienteNuit: parsed.data.clienteNuit,
        referenciaPagamento: parsed.data.referenciaPagamento,
        numeroSerieImei: item.numeroSerieImei,
        garantiaMeses: item.garantiaMeses,
        notas: item.notas,
      }),
    });
  }

  recordSalePayment({
    vendaId: Number(venda.id),
    metodoPagamento: parsed.data.metodoPagamento,
    total: total.toFixed(2),
    criadoEm: new Date().toISOString(),
    referenciaPagamento: parsed.data.referenciaPagamento,
    clienteNome: parsed.data.clienteNome,
    clienteContacto: parsed.data.clienteContacto,
    clienteNuit: parsed.data.clienteNuit,
    itensMeta: calculados.map((c) => ({
      produtoId: c.produtoId,
      numeroSerieImei: c.numeroSerieImei,
      garantiaMeses: c.garantiaMeses,
      notas: c.notas,
    })),
  });

  return {
    id: Number(venda.id),
    total: total.toFixed(2),
    metodoPagamento: parsed.data.metodoPagamento,
    valorRecebido: parsed.data.valorRecebido,
    troco: parsed.data.troco,
    referenciaPagamento: parsed.data.referenciaPagamento,
    clienteNome: parsed.data.clienteNome,
    clienteContacto: parsed.data.clienteContacto,
    clienteNuit: parsed.data.clienteNuit,
    observacoes: parsed.data.observacoes,
    itens: calculados,
  };
}

export async function getSales(utilizadorId: number, perfil: 'ADMINISTRADOR' | 'ATENDENTE') {
  let vendas: any[] = [];
  let utilizadores: any[] = [];
  let movimentos: any[] = [];

  if (canUsePrisma()) {
    try {
      [vendas, utilizadores, movimentos] = await Promise.all([
        db.orm.public.Venda.select('id', 'utilizadorId', 'total', 'criadoEm')
          .orderBy((venda) => venda.criadoEm.desc())
          .all(),
        db.orm.public.Utilizador.select('id', 'nome').all(),
        db.orm.public.MovimentoStock.select('id', 'produtoId', 'motivo').all(),
      ]);
      reportPrismaSuccess();
    } catch (err) {
      reportPrismaFailure(err);
    }
  }

  if (vendas.length === 0 && !canUsePrisma()) {
    try {
      const [vRes, uRes, mRes] = await Promise.all([
        supabaseAdmin
          .from('Venda')
          .select('id, utilizadorId, total, criadoEm')
          .order('criadoEm', { ascending: false }),
        supabaseAdmin.from('Utilizador').select('id, nome'),
        supabaseAdmin.from('MovimentoStock').select('id, produtoId, motivo'),
      ]);
      vendas = vRes.data ?? [];
      utilizadores = uRes.data ?? [];
      movimentos = mRes.data ?? [];
    } catch {
      vendas = [];
    }
  }

  const motivoPorVenda = new Map<number, string>();
  for (const m of movimentos) {
    if (m.motivo) {
      const match = String(m.motivo).match(/Venda #(\d+)/i);
      if (match?.[1]) {
        const vId = Number(match[1]);
        if (!motivoPorVenda.has(vId)) {
          motivoPorVenda.set(vId, String(m.motivo));
        }
      }
    }
  }

  const filtered =
    perfil === 'ATENDENTE'
      ? vendas.filter((venda) => Number(venda.utilizadorId) === utilizadorId)
      : vendas;

  return filtered.map((venda) => {
    const vId = Number(venda.id);
    const mot = motivoPorVenda.get(vId);
    const meta = decodeSaleMotivoMeta(mot);
    return {
      id: vId,
      utilizadorId: Number(venda.utilizadorId),
      total: String(venda.total),
      criadoEm: String(venda.criadoEm),
      metodoPagamento: getSalePaymentMethod(vId, mot),
      clienteNome: meta.clienteNome ?? null,
      clienteContacto: meta.clienteContacto ?? null,
      utilizadorNome:
        utilizadores.find(
          (utilizador) => Number(utilizador.id) === Number(venda.utilizadorId)
        )?.nome ?? 'Utilizador',
    };
  });
}

export type SaleDetailItem = {
  id: number;
  vendaId: number;
  produtoId: number;
  quantidade: number;
  precoUnitario: string;
  subtotal: string;
  numeroSerieImei?: string | null;
  garantiaMeses: number;
  notas?: string | null;
  produto?: {
    id: number;
    codigo: string;
    nome: string;
    marca?: string | null;
    modelo?: string | null;
  };
};

export type SaleDetail = {
  id: number;
  utilizadorId: number;
  total: string;
  criadoEm: string;
  metodoPagamento: 'DINHEIRO' | 'MPESA' | 'EMOLA' | 'CARTAO' | 'OUTRO';
  clienteNome?: string | null;
  clienteContacto?: string | null;
  clienteNuit?: string | null;
  referenciaPagamento?: string | null;
  utilizadorNome: string;
  itens: SaleDetailItem[];
};

export async function getSaleById(
  id: number,
  utilizadorId: number,
  perfil: 'ADMINISTRADOR' | 'ATENDENTE'
): Promise<SaleDetail | null> {
  let vData: any = null;
  let itemsList: any[] = [];
  let prodList: any[] = [];
  let utilizadorNome = 'Utilizador';
  let movimentosVenda: any[] = [];

  if (canUsePrisma()) {
    try {
      const venda = await db.orm.public.Venda.where({ id }).first();
      if (!venda || (perfil === 'ATENDENTE' && venda.utilizadorId !== utilizadorId)) return null;
      vData = venda;
      const [itens, produtos, utilizador, allMovs] = await Promise.all([
        db.orm.public.ItemVenda.where({ vendaId: id }).all(),
        db.orm.public.Produto.select('id', 'codigo', 'nome', 'descricao').all(),
        db.orm.public.Utilizador.where({ id: venda.utilizadorId }).first(),
        db.orm.public.MovimentoStock.select('produtoId', 'motivo').all(),
      ]);
      itemsList = itens;
      prodList = produtos;
      utilizadorNome = utilizador?.nome ?? 'Utilizador';
      movimentosVenda = allMovs.filter(
        (m) => m.motivo && new RegExp(`Venda #${id}\\b`, 'i').test(String(m.motivo))
      );
      reportPrismaSuccess();
    } catch (err) {
      reportPrismaFailure(err);
    }
  }

  if (!vData) {
    try {
      const { data } = await supabaseAdmin.from('Venda').select('*').eq('id', id).maybeSingle();
      if (!data || (perfil === 'ATENDENTE' && Number(data.utilizadorId) !== utilizadorId)) {
        return null;
      }
      vData = data;

      const [iRes, pRes, uRes, mRes] = await Promise.all([
        supabaseAdmin.from('ItemVenda').select('*').eq('vendaId', id),
        supabaseAdmin.from('Produto').select('*'),
        supabaseAdmin
          .from('Utilizador')
          .select('id, nome')
          .eq('id', vData.utilizadorId)
          .maybeSingle(),
        supabaseAdmin
          .from('MovimentoStock')
          .select('produtoId, motivo')
          .ilike('motivo', `%Venda #${id}%`),
      ]);

      itemsList = iRes.data ?? [];
      prodList = pRes.data ?? [];
      utilizadorNome = uRes.data?.nome ?? 'Utilizador';
      movimentosVenda = mRes.data ?? [];
    } catch {
      return null;
    }
  }

  const firstMotivo = movimentosVenda[0]?.motivo ? String(movimentosVenda[0].motivo) : null;
  const headerMeta = decodeSaleMotivoMeta(firstMotivo);

  return {
    id: Number(vData.id),
    utilizadorId: Number(vData.utilizadorId),
    total: String(vData.total),
    criadoEm: String(vData.criadoEm),
    metodoPagamento: getSalePaymentMethod(Number(vData.id), firstMotivo),
    clienteNome: headerMeta.clienteNome ?? null,
    clienteContacto: headerMeta.clienteContacto ?? null,
    clienteNuit: headerMeta.clienteNuit ?? null,
    referenciaPagamento: headerMeta.referenciaPagamento ?? null,
    utilizadorNome,
    itens: itemsList.map((item) => {
      const prodRaw = prodList.find((p) => Number(p.id) === Number(item.produtoId));
      const prodMeta = prodRaw ? decodeElectronicsProduct(prodRaw) : null;
      const itemMov = movimentosVenda.find(
        (m) => Number(m.produtoId) === Number(item.produtoId)
      );
      const itemMeta = decodeSaleMotivoMeta(itemMov?.motivo ? String(itemMov.motivo) : null);

      return {
        id: Number(item.id),
        vendaId: Number(item.vendaId),
        produtoId: Number(item.produtoId),
        quantidade: Number(item.quantidade),
        precoUnitario: String(item.precoUnitario),
        subtotal: String(item.subtotal),
        numeroSerieImei: itemMeta.numeroSerieImei ?? null,
        garantiaMeses: itemMeta.garantiaMeses ?? prodMeta?.garantiaMeses ?? 12,
        notas: itemMeta.notas ?? null,
        produto: prodRaw
          ? {
              id: Number(prodRaw.id),
              codigo: String(prodRaw.codigo),
              nome: String(prodRaw.nome),
              marca: prodMeta?.marca ?? null,
              modelo: prodMeta?.modelo ?? null,
            }
          : undefined,
      };
    }),
  };
}

export interface WarrantyCheckResult {
  vendaId: number;
  dataVenda: string;
  total: string;
  metodoPagamento: string;
  clienteNome: string | null;
  clienteContacto: string | null;
  clienteNuit: string | null;
  utilizadorNome: string;
  itens: Array<{
    produtoId: number;
    codigo: string;
    nome: string;
    marca: string | null;
    modelo: string | null;
    quantidade: number;
    precoUnitario: string;
    subtotal: string;
    numeroSerieImei: string | null;
    garantiaMeses: number;
    dataExpiracaoGarantia: string;
    garantiaActiva: boolean;
    diasRestantes: number;
  }>;
}

/**
 * Pesquisa e verifica o estado da garantia pelo QR Code do recibo (ex: TECHSTORE:GARANTIA:#12),
 * número da venda (#12), Número de Série/IMEI ou Contacto do Cliente.
 */
export async function verifyWarrantyByQuery(rawQuery: string): Promise<WarrantyCheckResult[]> {
  const q = rawQuery
    .trim()
    .replace(/^TECHSTORE:GARANTIA:/i, '')
    .replace(/^#/, '')
    .trim();

  if (!q) return [];

  let vendas: any[] = [];
  let itensVenda: any[] = [];
  let produtos: any[] = [];
  let utilizadores: any[] = [];
  let movimentos: any[] = [];

  try {
    const [vRes, iRes, pRes, uRes, mRes] = await Promise.all([
      supabaseAdmin.from('Venda').select('*').order('criadoEm', { ascending: false }).limit(250),
      supabaseAdmin.from('ItemVenda').select('*'),
      supabaseAdmin.from('Produto').select('*'),
      supabaseAdmin.from('Utilizador').select('id, nome'),
      supabaseAdmin
        .from('MovimentoStock')
        .select('produtoId, motivo')
        .ilike('motivo', '%Venda #%'),
    ]);
    vendas = vRes.data ?? [];
    itensVenda = iRes.data ?? [];
    produtos = pRes.data ?? [];
    utilizadores = uRes.data ?? [];
    movimentos = mRes.data ?? [];
  } catch {
    return [];
  }

  const movsPorVenda = new Map<number, Array<{ produtoId: number; motivo: string }>>();
  for (const m of movimentos) {
    if (!m.motivo) continue;
    const match = String(m.motivo).match(/Venda #(\d+)/i);
    if (match?.[1]) {
      const vId = Number(match[1]);
      const arr = movsPorVenda.get(vId) ?? [];
      arr.push({ produtoId: Number(m.produtoId), motivo: String(m.motivo) });
      movsPorVenda.set(vId, arr);
    }
  }

  const isNumericId = /^\d+$/.test(q) && q.length <= 7;
  const qLower = q.toLowerCase();
  const matchedVendaIds = new Set<number>();

  for (const v of vendas) {
    const vId = Number(v.id);
    if (isNumericId && vId === Number(q)) {
      matchedVendaIds.add(vId);
      continue;
    }

    const vMovs = movsPorVenda.get(vId) ?? [];
    for (const vm of vMovs) {
      if (vm.motivo.toLowerCase().includes(qLower)) {
        matchedVendaIds.add(vId);
        break;
      }
    }
  }

  const now = new Date();
  const results: WarrantyCheckResult[] = [];

  for (const v of vendas) {
    const vId = Number(v.id);
    if (!matchedVendaIds.has(vId)) continue;

    const vMovs = movsPorVenda.get(vId) ?? [];
    const firstMot = vMovs[0]?.motivo ?? null;
    const headMeta = decodeSaleMotivoMeta(firstMot);
    const dataVendaDate = new Date(v.criadoEm);

    const itensDaVenda = itensVenda.filter((i) => Number(i.vendaId) === vId);
    const itensFormatados = itensDaVenda.map((item) => {
      const prodRaw = produtos.find((p) => Number(p.id) === Number(item.produtoId));
      const prodMeta = prodRaw ? decodeElectronicsProduct(prodRaw) : null;
      const itemMov = vMovs.find((m) => m.produtoId === Number(item.produtoId));
      const itemMeta = decodeSaleMotivoMeta(itemMov?.motivo ?? null);

      const garantiaMeses = itemMeta.garantiaMeses ?? prodMeta?.garantiaMeses ?? 12;
      const expDate = new Date(dataVendaDate);
      expDate.setMonth(expDate.getMonth() + garantiaMeses);

      const diffMs = expDate.getTime() - now.getTime();
      const diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      const garantiaActiva = garantiaMeses > 0 && diasRestantes >= 0;

      return {
        produtoId: Number(item.produtoId),
        codigo: prodRaw ? String(prodRaw.codigo) : '-',
        nome: prodRaw ? String(prodRaw.nome) : `Produto #${item.produtoId}`,
        marca: prodMeta?.marca ?? null,
        modelo: prodMeta?.modelo ?? null,
        quantidade: Number(item.quantidade),
        precoUnitario: String(item.precoUnitario),
        subtotal: String(item.subtotal),
        numeroSerieImei: itemMeta.numeroSerieImei ?? null,
        garantiaMeses,
        dataExpiracaoGarantia: expDate.toISOString(),
        garantiaActiva,
        diasRestantes: Math.max(0, diasRestantes),
      };
    });

    results.push({
      vendaId: vId,
      dataVenda: String(v.criadoEm),
      total: String(v.total),
      metodoPagamento: getSalePaymentMethod(vId, firstMot),
      clienteNome: headMeta.clienteNome ?? null,
      clienteContacto: headMeta.clienteContacto ?? null,
      clienteNuit: headMeta.clienteNuit ?? null,
      utilizadorNome:
        utilizadores.find((u) => Number(u.id) === Number(v.utilizadorId))?.nome ?? 'Operador',
      itens: itensFormatados,
    });
  }

  return results.slice(0, 10);
}
