import 'server-only';

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { db, canUsePrisma } from '@/src/prisma/db';
import { supabaseAdmin } from '@/src/lib/supabase/admin';
import { recordStockExit, recordStockEntry } from '@/src/lib/stock';
import { recordSalePayment, encodeSaleMotivo } from '@/src/lib/sales-payments';

export interface ComandaItem {
  id: string;
  produtoId: number;
  codigo: string;
  nome: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
  numeroSerieImei?: string | null;
  garantiaMeses?: number;
  notas?: string | null;
  adicionadoEm: string;
}

export interface Comanda {
  id: string;
  numero: number;
  numeroMesa?: string | null; // Na loja de eletrónicos: Referência da Reserva / Cotação / Contacto
  nomeCliente?: string | null;
  utilizadorId: number;
  utilizadorNome: string;
  status: 'ABERTA' | 'FINALIZADA' | 'CANCELADA';
  itens: ComandaItem[];
  total: number;
  criadoEm: string;
  actualizadoEm: string;
  finalizadoEm?: string | null;
  canceladoEm?: string | null;
  metodoPagamento?: string | null;
  valorRecebido?: number | null;
  troco?: number | null;
  referenciaPagamento?: string | null;
  vendaId?: number | null;
  observacoes?: string | null;
}

export interface NovaComandaInput {
  numeroMesa?: string | null;
  nomeCliente?: string | null;
  observacoes?: string | null;
  itens: Array<{
    produtoId: number;
    quantidade: number;
    numeroSerieImei?: string | null;
    notas?: string | null;
  }>;
}

const BASE_DIR = process.env.VERCEL ? os.tmpdir() : process.cwd();
const DATA_DIR = path.join(BASE_DIR, 'data');
const DATA_FILE = path.join(DATA_DIR, 'comandas.json');

let inMemoryComandas: Comanda[] = [];

function ensureDataFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  } catch {
    // Falha silenciosa em ambientes restritos
  }
}

async function readAllComandas(): Promise<Comanda[]> {
  // 1. Tentar ler da tabela PostgreSQL "Reserva" no Supabase
  try {
    const { data, error } = await supabaseAdmin
      .from('Reserva')
      .select('*')
      .order('criadoEm', { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map((row: any) => ({
        id: String(row.id),
        numero: Number(row.numero),
        numeroMesa: row.referenciaReserva ?? row.contactoCliente ?? null,
        nomeCliente: row.nomeCliente ?? null,
        utilizadorId: Number(row.utilizadorId),
        utilizadorNome: String(row.utilizadorNome ?? 'Atendente'),
        status: row.status as 'ABERTA' | 'FINALIZADA' | 'CANCELADA',
        itens: Array.isArray(row.itensJson) ? row.itensJson : [],
        total: Number(row.total),
        criadoEm: String(row.criadoEm),
        actualizadoEm: String(row.actualizadoEm),
        finalizadoEm: row.finalizadoEm ? String(row.finalizadoEm) : null,
        canceladoEm: row.canceladoEm ? String(row.canceladoEm) : null,
        metodoPagamento: row.metodoPagamento ?? null,
        valorRecebido: row.valorRecebido !== null ? Number(row.valorRecebido) : null,
        troco: row.troco !== null ? Number(row.troco) : null,
        referenciaPagamento: row.referenciaPagamento ?? null,
        vendaId: row.vendaId ? Number(row.vendaId) : null,
        observacoes: row.observacoes ?? null,
      }));
    }
  } catch {
    // Fallback se tabela Reserva ainda não existir
  }

  ensureDataFile();
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Comanda[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback para memória
  }
  return inMemoryComandas;
}

async function saveAllComandas(comandas: Comanda[], updatedRecord?: Comanda) {
  inMemoryComandas = comandas;

  if (updatedRecord) {
    try {
      await supabaseAdmin.from('Reserva').upsert({
        id: updatedRecord.id,
        numero: updatedRecord.numero,
        referenciaReserva: updatedRecord.numeroMesa ?? null,
        nomeCliente: updatedRecord.nomeCliente ?? null,
        utilizadorId: updatedRecord.utilizadorId,
        utilizadorNome: updatedRecord.utilizadorNome,
        status: updatedRecord.status,
        itensJson: updatedRecord.itens,
        total: updatedRecord.total,
        metodoPagamento: updatedRecord.metodoPagamento ?? null,
        valorRecebido: updatedRecord.valorRecebido ?? null,
        troco: updatedRecord.troco ?? null,
        referenciaPagamento: updatedRecord.referenciaPagamento ?? null,
        vendaId: updatedRecord.vendaId ?? null,
        observacoes: updatedRecord.observacoes ?? null,
        criadoEm: updatedRecord.criadoEm,
        actualizadoEm: updatedRecord.actualizadoEm,
        finalizadoEm: updatedRecord.finalizadoEm ?? null,
        canceladoEm: updatedRecord.canceladoEm ?? null,
      });
    } catch {
      // Fallback para ficheiro/memória se tabela Reserva não existir
    }
  }

  ensureDataFile();
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(comandas, null, 2), 'utf-8');
  } catch {
    // Mantém em memória
  }
}

/**
 * Abre um novo Orçamento / Reserva de Equipamento com pagamento posterior.
 * Deduz o stock IMEDIATAMENTE para bloquear o aparelho e evitar venda dupla no balcão.
 */
export async function createComanda(
  utilizadorId: number,
  input: NovaComandaInput
): Promise<Comanda> {
  if (!input.itens || input.itens.length === 0) {
    throw new Error('A reserva/orçamento deve conter pelo menos um equipamento.');
  }

  let utilizadorNome = 'Operador';
  try {
    if (canUsePrisma()) {
      const u = await db.orm.public.Utilizador.where({ id: utilizadorId }).first();
      if (u) utilizadorNome = u.nome;
    } else {
      const { data } = await supabaseAdmin
        .from('Utilizador')
        .select('nome')
        .eq('id', utilizadorId)
        .maybeSingle();
      if (data) utilizadorNome = data.nome;
    }
  } catch {
    // Ignora
  }

  let produtos: any[] = [];
  try {
    if (canUsePrisma()) {
      produtos = await db.orm.public.Produto.where({ activo: true }).all();
    } else {
      const { data } = await supabaseAdmin.from('Produto').select('*').eq('activo', true);
      produtos = data ?? [];
    }
  } catch {
    produtos = [];
  }

  const produtosMap = new Map(produtos.map((p) => [Number(p.id), p]));

  const itensCalculados: ComandaItem[] = [];
  let totalComanda = 0;

  for (const item of input.itens) {
    const prod = produtosMap.get(item.produtoId);
    if (!prod) {
      throw new Error(`Produto #${item.produtoId} não encontrado ou inactivo.`);
    }
    const currentStock = Number(prod.stockActual) || 0;
    if (currentStock < item.quantidade) {
      throw new Error(
        `Stock insuficiente para "${prod.nome}". Disponível: ${currentStock}, Solicitado: ${item.quantidade}`
      );
    }

    const precoUnitario = Number(prod.precoVenda) || 0;
    const subtotal = Math.round(precoUnitario * item.quantidade * 100) / 100;
    totalComanda += subtotal;

    itensCalculados.push({
      id: `ITEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      produtoId: Number(prod.id),
      codigo: String(prod.codigo),
      nome: String(prod.nome),
      quantidade: item.quantidade,
      precoUnitario,
      subtotal,
      numeroSerieImei: item.numeroSerieImei?.trim() || null,
      notas: item.notas?.trim() || null,
      adicionadoEm: new Date().toISOString(),
    });
  }

  const existing = await readAllComandas();
  const nextNum = existing.length > 0 ? Math.max(...existing.map((c) => c.numero)) + 1 : 1;
  const comandaId = `RES-${Date.now()}-${nextNum}`;
  const identificador = input.nomeCliente
    ? `Cliente ${input.nomeCliente}`
    : input.numeroMesa
    ? `Ref ${input.numeroMesa}`
    : `Reserva #${nextNum}`;

  for (const item of itensCalculados) {
    await recordStockExit(utilizadorId, {
      produtoId: item.produtoId,
      quantidade: item.quantidade,
      motivo: `Reserva / Orçamento em Aberto: ${identificador}${item.numeroSerieImei ? ` [SN:${item.numeroSerieImei}]` : ''}`,
    });
  }

  const novaComanda: Comanda = {
    id: comandaId,
    numero: nextNum,
    numeroMesa: input.numeroMesa?.trim() || null,
    nomeCliente: input.nomeCliente?.trim() || null,
    utilizadorId,
    utilizadorNome,
    status: 'ABERTA',
    itens: itensCalculados,
    total: Math.round(totalComanda * 100) / 100,
    criadoEm: new Date().toISOString(),
    actualizadoEm: new Date().toISOString(),
    observacoes: input.observacoes?.trim() || null,
  };

  existing.unshift(novaComanda);
  await saveAllComandas(existing, novaComanda);

  return novaComanda;
}

export async function addItemToComanda(
  comandaId: string,
  utilizadorId: number,
  novosItens: Array<{
    produtoId: number;
    quantidade: number;
    numeroSerieImei?: string | null;
    notas?: string | null;
  }>
): Promise<Comanda> {
  const comandas = await readAllComandas();
  const index = comandas.findIndex((c) => c.id === comandaId);
  if (index === -1) {
    throw new Error('Reserva/Orçamento não encontrado.');
  }

  const comanda = comandas[index]!;
  if (comanda.status !== 'ABERTA') {
    throw new Error(
      `A reserva está com status "${comanda.status}" e não pode receber mais artigos.`
    );
  }

  let produtos: any[] = [];
  try {
    const { data } = await supabaseAdmin.from('Produto').select('*').eq('activo', true);
    produtos = data ?? [];
  } catch {
    produtos = [];
  }
  const produtosMap = new Map(produtos.map((p) => [Number(p.id), p]));

  const identificador = comanda.nomeCliente
    ? `Cliente ${comanda.nomeCliente}`
    : comanda.numeroMesa
    ? `Ref ${comanda.numeroMesa}`
    : `Reserva #${comanda.numero}`;

  for (const item of novosItens) {
    const prod = produtosMap.get(item.produtoId);
    if (!prod) {
      throw new Error(`Produto #${item.produtoId} não encontrado ou inactivo.`);
    }
    const currentStock = Number(prod.stockActual) || 0;
    if (currentStock < item.quantidade) {
      throw new Error(
        `Stock insuficiente para "${prod.nome}". Disponível: ${currentStock}, Solicitado: ${item.quantidade}`
      );
    }

    await recordStockExit(utilizadorId, {
      produtoId: Number(prod.id),
      quantidade: item.quantidade,
      motivo: `Adição à reserva em aberto: ${identificador}`,
    });

    const precoUnitario = Number(prod.precoVenda) || 0;
    const subtotal = Math.round(precoUnitario * item.quantidade * 100) / 100;

    comanda.itens.push({
      id: `ITEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      produtoId: Number(prod.id),
      codigo: String(prod.codigo),
      nome: String(prod.nome),
      quantidade: item.quantidade,
      precoUnitario,
      subtotal,
      numeroSerieImei: item.numeroSerieImei?.trim() || null,
      notas: item.notas?.trim() || null,
      adicionadoEm: new Date().toISOString(),
    });
  }

  comanda.total =
    Math.round(comanda.itens.reduce((acc, it) => acc + it.subtotal, 0) * 100) / 100;
  comanda.actualizadoEm = new Date().toISOString();

  comandas[index] = comanda;
  await saveAllComandas(comandas, comanda);

  return comanda;
}

export async function getComandas(
  status?: 'ABERTA' | 'FINALIZADA' | 'CANCELADA'
): Promise<Comanda[]> {
  const comandas = await readAllComandas();
  if (status) {
    return comandas.filter((c) => c.status === status);
  }
  return comandas;
}

export async function getComandaById(id: string): Promise<Comanda | null> {
  const comandas = await readAllComandas();
  return comandas.find((c) => c.id === id) ?? null;
}

/**
 * Liquida / converte uma Reserva/Orçamento em Venda oficial com garantia.
 */
export async function settleComanda(
  comandaId: string,
  utilizadorId: number,
  pagamento: {
    metodoPagamento: string;
    valorRecebido?: number;
    troco?: number;
    referenciaPagamento?: string | null;
    clienteNome?: string | null;
    clienteContacto?: string | null;
    clienteNuit?: string | null;
  }
): Promise<{ comanda: Comanda; vendaId: number }> {
  const comandas = await readAllComandas();
  const index = comandas.findIndex((c) => c.id === comandaId);
  if (index === -1) {
    throw new Error('Reserva/Orçamento não encontrado.');
  }

  const comanda = comandas[index]!;
  if (comanda.status !== 'ABERTA') {
    throw new Error(`Esta reserva já está "${comanda.status}".`);
  }

  const total = comanda.total;
  let vendaId: number;

  const { data: v, error: vErr } = await supabaseAdmin
    .from('Venda')
    .insert({
      utilizadorId,
      total: total.toFixed(2),
    })
    .select()
    .single();

  if (vErr || !v) {
    throw new Error(vErr?.message || 'Falha ao registar encerramento de venda.');
  }
  vendaId = Number(v.id);

  const metodoNorm = (pagamento.metodoPagamento?.toUpperCase() || 'DINHEIRO') as
    | 'DINHEIRO'
    | 'MPESA'
    | 'EMOLA'
    | 'CARTAO'
    | 'OUTRO';

  for (const item of comanda.itens) {
    await supabaseAdmin.from('ItemVenda').insert({
      vendaId,
      produtoId: item.produtoId,
      quantidade: item.quantidade,
      precoUnitario: item.precoUnitario.toFixed(2),
      subtotal: item.subtotal.toFixed(2),
    });
  }

  // Registar pagamento para que o Fecho de Caixa reconheça o método de pagamento real
  recordSalePayment({
    vendaId,
    metodoPagamento: metodoNorm,
    total: total.toFixed(2),
    criadoEm: new Date().toISOString(),
    referenciaPagamento: pagamento.referenciaPagamento ?? null,
    clienteNome: pagamento.clienteNome ?? comanda.nomeCliente ?? null,
    clienteContacto: pagamento.clienteContacto ?? comanda.numeroMesa ?? null,
    clienteNuit: pagamento.clienteNuit ?? null,
  });

  // Registar no MovimentoStock com quantidade 0 apenas como marcador de auditoria da Venda #vendaId [METODO]
  try {
    const firstItem = comanda.itens[0];
    if (firstItem) {
      const { data: prod } = await supabaseAdmin
        .from('Produto')
        .select('stockActual')
        .eq('id', firstItem.produtoId)
        .maybeSingle();
      const st = Number(prod?.stockActual ?? 0);
      await supabaseAdmin.from('MovimentoStock').insert({
        produtoId: firstItem.produtoId,
        utilizadorId,
        tipo: 'AJUSTE',
        quantidade: 0,
        stockAnterior: st,
        stockPosterior: st,
        motivo: encodeSaleMotivo(vendaId, metodoNorm, {
          clienteNome: pagamento.clienteNome ?? comanda.nomeCliente,
          clienteContacto: pagamento.clienteContacto ?? comanda.numeroMesa,
          clienteNuit: pagamento.clienteNuit,
          referenciaPagamento: pagamento.referenciaPagamento,
          numeroSerieImei: firstItem.numeroSerieImei,
          notas: `Liquidação Reserva #${comanda.numero}`,
        }),
      });
    }
  } catch {
    // ignore
  }

  comanda.status = 'FINALIZADA';
  comanda.finalizadoEm = new Date().toISOString();
  comanda.actualizadoEm = new Date().toISOString();
  comanda.metodoPagamento = metodoNorm;
  comanda.valorRecebido = pagamento.valorRecebido ?? null;
  comanda.troco = pagamento.troco ?? null;
  comanda.referenciaPagamento = pagamento.referenciaPagamento ?? null;
  comanda.vendaId = vendaId;

  comandas[index] = comanda;
  await saveAllComandas(comandas, comanda);

  return { comanda, vendaId };
}

export async function cancelComanda(
  comandaId: string,
  utilizadorId: number,
  motivo?: string
): Promise<Comanda> {
  const comandas = await readAllComandas();
  const index = comandas.findIndex((c) => c.id === comandaId);
  if (index === -1) {
    throw new Error('Reserva não encontrada.');
  }

  const comanda = comandas[index]!;
  if (comanda.status !== 'ABERTA') {
    throw new Error(`Esta reserva já está "${comanda.status}".`);
  }

  const identificador = comanda.nomeCliente
    ? `Cliente ${comanda.nomeCliente}`
    : comanda.numeroMesa
    ? `Ref ${comanda.numeroMesa}`
    : `Reserva #${comanda.numero}`;

  for (const item of comanda.itens) {
    await recordStockEntry(utilizadorId, {
      produtoId: item.produtoId,
      quantidade: item.quantidade,
      motivo: `Cancelamento de Reserva (${identificador}): ${motivo || 'Cancelado pelo cliente'}`,
    });
  }

  comanda.status = 'CANCELADA';
  comanda.canceladoEm = new Date().toISOString();
  comanda.actualizadoEm = new Date().toISOString();
  comanda.observacoes = motivo
    ? `${comanda.observacoes ? comanda.observacoes + ' | ' : ''}Cancelamento: ${motivo}`
    : comanda.observacoes;

  comandas[index] = comanda;
  await saveAllComandas(comandas, comanda);

  return comanda;
}
