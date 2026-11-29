import 'server-only';

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { db, canUsePrisma } from '@/src/prisma/db';
import { supabaseAdmin } from '@/src/lib/supabase/admin';
import { recordStockAdjustment, recordStockExit } from '@/src/lib/stock';

export interface BlindCountItemInput {
  produtoId: number;
  quantidadeFisica: number;
  notas?: string | null;
}

export interface BlindCountInput {
  turno: 'MANHA' | 'TARDE' | 'NOITE' | 'GERAL';
  observacoes?: string | null;
  itens: BlindCountItemInput[];
}

export interface BlindCountItemRecord {
  produtoId: number;
  produtoCodigo: string;
  produtoNome: string;
  categoriaNome: string;
  quantidadeFisica: number;
  stockSistemaNoMomento: number;
  divergencia: number;
  precoCompraUnitario: number;
  impactoFinanceiro: number;
  notas?: string | null;
}

export interface BlindCountRecord {
  id: string;
  numero: number;
  dataHora: string;
  utilizadorId: number;
  utilizadorNome: string;
  turno: 'MANHA' | 'TARDE' | 'NOITE' | 'GERAL';
  status: 'SUBMETIDA' | 'HOMOLOGADA' | 'REJEITADA';
  observacoes?: string | null;
  totalItensContados: number;
  totalDivergencias: number;
  impactoFinanceiroTotal: number;
  itens: BlindCountItemRecord[];
  homologadoEm?: string | null;
  homologadoPor?: string | null;
}

const BASE_DIR = process.env.VERCEL ? os.tmpdir() : process.cwd();
const DATA_DIR = path.join(BASE_DIR, 'data');
const DATA_FILE = path.join(DATA_DIR, 'blind-counts.json');

let inMemoryCounts: BlindCountRecord[] = [];

function ensureDataFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  } catch {
    // Falha silenciosa
  }
}

async function readAllCounts(): Promise<BlindCountRecord[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from('ContagemCega')
      .select('*')
      .order('dataHora', { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map((row: any) => ({
        id: String(row.id),
        numero: Number(row.numero),
        dataHora: String(row.dataHora),
        utilizadorId: Number(row.utilizadorId),
        utilizadorNome: String(row.utilizadorNome ?? 'Atendente'),
        turno: (row.turno as 'MANHA' | 'TARDE' | 'NOITE' | 'GERAL') || 'GERAL',
        status: (row.status as 'SUBMETIDA' | 'HOMOLOGADA' | 'REJEITADA') || 'SUBMETIDA',
        observacoes: row.observacoes ?? null,
        totalItensContados: Number(row.totalItensContados),
        totalDivergencias: Number(row.totalDivergencias),
        impactoFinanceiroTotal: Number(row.impactoFinanceiroTotal),
        itens: Array.isArray(row.itensJson) ? row.itensJson : [],
        homologadoEm: row.homologadoEm ? String(row.homologadoEm) : null,
        homologadoPor: row.homologadoPor ? String(row.homologadoPor) : null,
      }));
    }
  } catch {
    // Fallback
  }

  ensureDataFile();
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as BlindCountRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback para memória
  }
  return inMemoryCounts;
}

async function saveAllCounts(counts: BlindCountRecord[], updatedRecord?: BlindCountRecord) {
  inMemoryCounts = counts;

  if (updatedRecord) {
    try {
      await supabaseAdmin.from('ContagemCega').upsert({
        id: updatedRecord.id,
        numero: updatedRecord.numero,
        dataHora: updatedRecord.dataHora,
        utilizadorId: updatedRecord.utilizadorId,
        utilizadorNome: updatedRecord.utilizadorNome,
        turno: updatedRecord.turno,
        status: updatedRecord.status,
        observacoes: updatedRecord.observacoes ?? null,
        totalItensContados: updatedRecord.totalItensContados,
        totalDivergencias: updatedRecord.totalDivergencias,
        impactoFinanceiroTotal: updatedRecord.impactoFinanceiroTotal,
        itensJson: updatedRecord.itens,
        homologadoEm: updatedRecord.homologadoEm ?? null,
        homologadoPor: updatedRecord.homologadoPor ?? null,
      });
    } catch {
      // Fallback
    }
  }

  ensureDataFile();
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(counts, null, 2), 'utf-8');
  } catch {
    // Mantém em memória
  }
}

export async function submitBlindCount(
  utilizadorId: number,
  input: BlindCountInput
): Promise<BlindCountRecord> {
  let utilizador: any = null;
  let produtos: any[] = [];
  let categorias: any[] = [];

  try {
    if (canUsePrisma()) {
      utilizador = await db.orm.public.Utilizador.where({ id: utilizadorId }).first();
      [produtos, categorias] = await Promise.all([
        db.orm.public.Produto.select(
          'id',
          'codigo',
          'nome',
          'categoriaId',
          'precoCompra',
          'stockActual',
          'activo'
        ).all(),
        db.orm.public.Categoria.select('id', 'nome').all(),
      ]);
    } else {
      throw new Error('use_rest');
    }
  } catch {
    try {
      const [uRes, pRes, cRes] = await Promise.all([
        supabaseAdmin.from('Utilizador').select('id, nome').eq('id', utilizadorId).maybeSingle(),
        supabaseAdmin
          .from('Produto')
          .select('id, codigo, nome, categoriaId, precoCompra, stockActual, activo'),
        supabaseAdmin.from('Categoria').select('id, nome'),
      ]);
      utilizador = uRes.data;
      produtos = pRes.data ?? [];
      categorias = cRes.data ?? [];
    } catch {
      // Ignorar
    }
  }

  const produtosMap = new Map(produtos.map((p) => [Number(p.id), p]));
  const categoriasMap = new Map(categorias.map((c) => [Number(c.id), c.nome]));

  const itemRecords: BlindCountItemRecord[] = [];
  let totalDivergencias = 0;
  let impactoFinanceiroTotal = 0;

  for (const item of input.itens) {
    const prod = produtosMap.get(item.produtoId);
    if (!prod) continue;

    const stockSistema = Number(prod.stockActual) || 0;
    const divergencia = item.quantidadeFisica - stockSistema;
    const precoCompra = Number(prod.precoCompra) || 0;
    const impacto = divergencia * precoCompra;

    if (divergencia !== 0) {
      totalDivergencias++;
    }
    impactoFinanceiroTotal += impacto;

    itemRecords.push({
      produtoId: Number(prod.id),
      produtoCodigo: String(prod.codigo),
      produtoNome: String(prod.nome),
      categoriaNome: categoriasMap.get(Number(prod.categoriaId)) ?? 'Geral',
      quantidadeFisica: item.quantidadeFisica,
      stockSistemaNoMomento: stockSistema,
      divergencia,
      precoCompraUnitario: precoCompra,
      impactoFinanceiro: Math.round(impacto * 100) / 100,
      notas: item.notas ?? null,
    });
  }

  const existing = await readAllCounts();
  const nextNum = existing.length > 0 ? Math.max(...existing.map((c) => c.numero)) + 1 : 1;

  const newRecord: BlindCountRecord = {
    id: `BC-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    numero: nextNum,
    dataHora: new Date().toISOString(),
    utilizadorId,
    utilizadorNome: utilizador?.nome ?? 'Operador',
    turno: input.turno,
    status: 'SUBMETIDA',
    observacoes: input.observacoes ?? null,
    totalItensContados: itemRecords.length,
    totalDivergencias,
    impactoFinanceiroTotal: Math.round(impactoFinanceiroTotal * 100) / 100,
    itens: itemRecords,
  };

  existing.unshift(newRecord);
  await saveAllCounts(existing, newRecord);

  return newRecord;
}

export async function getBlindCounts(): Promise<BlindCountRecord[]> {
  return readAllCounts();
}

export async function getBlindCountById(id: string): Promise<BlindCountRecord | null> {
  const counts = await readAllCounts();
  return counts.find((c) => c.id === id) ?? null;
}

export async function homologateBlindCount(
  id: string,
  adminId: number
): Promise<BlindCountRecord> {
  const counts = await readAllCounts();
  const index = counts.findIndex((c) => c.id === id);
  if (index === -1) {
    throw new Error('Contagem não encontrada.');
  }

  const count = counts[index]!;
  if (count.status === 'HOMOLOGADA') {
    throw new Error('Esta contagem já foi homologada.');
  }

  let admin: any = null;
  try {
    const { data } = await supabaseAdmin
      .from('Utilizador')
      .select('nome')
      .eq('id', adminId)
      .maybeSingle();
    admin = data;
  } catch {
    // Ignorar
  }

  for (const item of count.itens) {
    if (item.divergencia !== 0) {
      await recordStockAdjustment(adminId, {
        produtoId: item.produtoId,
        novoStock: item.quantidadeFisica,
        motivo: `Homologação Auditoria Contagem Cega #${count.numero} (${item.divergencia > 0 ? '+' : ''}${item.divergencia} unid.)`,
      });
    }
  }

  count.status = 'HOMOLOGADA';
  count.homologadoEm = new Date().toISOString();
  count.homologadoPor = admin?.nome ?? 'Administrador';

  counts[index] = count;
  await saveAllCounts(counts, count);

  return count;
}

/**
 * Registo de Avaria Técnica / Defeito de Fábrica / Troca em Garantia (RMA)
 */
export async function recordKitchenWaste(
  utilizadorId: number,
  input: {
    produtoId: number;
    quantidade: number;
    motivo: string;
  }
) {
  if (input.quantidade <= 0) {
    throw new Error('A quantidade da avaria/RMA deve ser maior que zero.');
  }
  if (!input.motivo || input.motivo.trim().length === 0) {
    throw new Error('O motivo técnico ou referência de RMA é obrigatório.');
  }

  return recordStockExit(utilizadorId, {
    produtoId: input.produtoId,
    quantidade: input.quantidade,
    motivo: `Avaria / RMA: ${input.motivo.trim()}`,
  });
}
