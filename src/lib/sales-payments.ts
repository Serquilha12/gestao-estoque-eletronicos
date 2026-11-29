import 'server-only';

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export interface SaleItemMeta {
  produtoId: number;
  numeroSerieImei?: string | null;
  garantiaMeses?: number;
  notas?: string | null;
}

export interface SalePaymentInfo {
  vendaId: number;
  metodoPagamento: 'DINHEIRO' | 'MPESA' | 'EMOLA' | 'CARTAO' | 'OUTRO';
  total?: string;
  criadoEm?: string;
  referenciaPagamento?: string | null;
  clienteNome?: string | null;
  clienteContacto?: string | null;
  clienteNuit?: string | null;
  itensMeta?: SaleItemMeta[];
}

const SALE_META_PREFIX = '<!--SALE_META:';
const SALE_META_SUFFIX = ':END_SALE_META-->';

export function encodeSaleMotivo(
  vendaId: number,
  metodoPagamento: string,
  extra?: {
    clienteNome?: string | null;
    clienteContacto?: string | null;
    clienteNuit?: string | null;
    referenciaPagamento?: string | null;
    numeroSerieImei?: string | null;
    garantiaMeses?: number;
    notas?: string | null;
  }
): string {
  const base = `Venda #${vendaId} [${metodoPagamento.toUpperCase()}]`;
  if (!extra) return base;
  const clean = {
    cn: extra.clienteNome || undefined,
    cc: extra.clienteContacto || undefined,
    nu: extra.clienteNuit || undefined,
    rf: extra.referenciaPagamento || undefined,
    sn: extra.numeroSerieImei || undefined,
    gm: extra.garantiaMeses,
    nt: extra.notas || undefined,
  };
  return `${base}${extra.numeroSerieImei ? ` SN:${extra.numeroSerieImei}` : ''} ${SALE_META_PREFIX}${JSON.stringify(clean)}${SALE_META_SUFFIX}`;
}

export function decodeSaleMotivoMeta(motivo?: string | null): {
  clienteNome?: string;
  clienteContacto?: string;
  clienteNuit?: string;
  referenciaPagamento?: string;
  numeroSerieImei?: string;
  garantiaMeses?: number;
  notas?: string;
} {
  if (!motivo) return {};
  const s = motivo.indexOf(SALE_META_PREFIX);
  const e = motivo.indexOf(SALE_META_SUFFIX);
  if (s !== -1 && e !== -1 && e > s) {
    try {
      const parsed = JSON.parse(motivo.slice(s + SALE_META_PREFIX.length, e));
      return {
        clienteNome: parsed.cn,
        clienteContacto: parsed.cc,
        clienteNuit: parsed.nu,
        referenciaPagamento: parsed.rf,
        numeroSerieImei: parsed.sn,
        garantiaMeses: typeof parsed.gm === 'number' ? parsed.gm : undefined,
        notas: parsed.nt,
      };
    } catch {
      return {};
    }
  }
  return {};
}

const BASE_DIR = process.env.VERCEL ? os.tmpdir() : process.cwd();
const DATA_DIR = path.join(BASE_DIR, 'data');
const DATA_FILE = path.join(DATA_DIR, 'sales_payments.json');

let inMemoryPayments: Record<number, SalePaymentInfo> = {};

function ensureDataFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify({}, null, 2), 'utf-8');
    }
  } catch {
    // Falha silenciosa
  }
}

export function getAllSalePayments(): Record<number, SalePaymentInfo> {
  ensureDataFile();
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...parsed, ...inMemoryPayments };
      }
    }
  } catch {
    // Fallback
  }
  return inMemoryPayments;
}

export function recordSalePayment(payment: SalePaymentInfo) {
  inMemoryPayments[payment.vendaId] = payment;
  ensureDataFile();
  try {
    const current = getAllSalePayments();
    current[payment.vendaId] = payment;
    fs.writeFileSync(DATA_FILE, JSON.stringify(current, null, 2), 'utf-8');
  } catch {
    // Mantém em memória
  }
}

export function getSalePaymentMethod(
  vendaId: number,
  fallbackFromMotivo?: string | null
): 'DINHEIRO' | 'MPESA' | 'EMOLA' | 'CARTAO' | 'OUTRO' {
  const all = getAllSalePayments();
  if (all[vendaId]?.metodoPagamento) {
    return all[vendaId].metodoPagamento;
  }

  if (fallbackFromMotivo) {
    const match = fallbackFromMotivo.match(/\[(DINHEIRO|MPESA|EMOLA|CARTAO|OUTRO)\]/i);
    if (match?.[1]) {
      return match[1].toUpperCase() as 'DINHEIRO' | 'MPESA' | 'EMOLA' | 'CARTAO' | 'OUTRO';
    }
  }

  return 'DINHEIRO';
}
