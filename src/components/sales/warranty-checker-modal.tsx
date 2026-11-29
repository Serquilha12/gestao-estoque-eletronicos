'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldIcon,
  SearchIcon,
  QrCodeIcon,
  CloseIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  EyeIcon,
} from '@/src/components/ui/icons';
import { QrBarcodeScannerModal } from '@/src/components/scanner/qr-barcode-scanner-modal';
import { formatDateTimeMaputo } from '@/src/lib/date';
import type { WarrantyCheckResult } from '@/src/lib/sales';

export interface WarrantyCheckerModalProps {
  isOpen: boolean;
  initialQuery?: string;
  onClose: () => void;
}

export function WarrantyCheckerModal({
  isOpen,
  initialQuery = '',
  onClose,
}: WarrantyCheckerModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [resultados, setResultados] = useState<WarrantyCheckResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const performSearch = useCallback(async (q: string) => {
    const cleaned = q.trim();
    if (!cleaned) return;
    setIsLoading(true);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/vendas/garantia?q=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      setResultados(data.resultados ?? []);
    } catch {
      setResultados([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && initialQuery.trim()) {
      setQuery(initialQuery);
      performSearch(initialQuery);
    }
  }, [isOpen, initialQuery, performSearch]);

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="relative w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                <ShieldIcon size={20} />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                  Verificador de Garantia, IMEI & Recibo
                </h2>
                <p className="text-xs text-slate-500">
                  Bipe o QR Code do talão ou pesquise pelo Nº da Venda, IMEI/Série ou Contacto
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <CloseIcon size={18} />
            </button>
          </div>

          {/* Search & QR Scan Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              performSearch(query);
            }}
            className="my-4 flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <SearchIcon
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ex: #15, IMEI 3589..., ou Nome/Telefone do Cliente"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                autoFocus
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 transition cursor-pointer shrink-0"
              >
                <QrCodeIcon size={15} />
                <span>Ler QR do Talão / IMEI</span>
              </button>

              <button
                type="submit"
                disabled={isLoading}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                {isLoading ? 'A procurar...' : 'Verificar'}
              </button>
            </div>
          </form>

          {/* Results Area */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {isLoading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                A consultar registos de garantia e números de série...
              </div>
            ) : !hasSearched ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-2">
                <QrCodeIcon size={28} className="mx-auto text-slate-400" />
                <p className="text-xs font-bold text-slate-700">
                  Pronto para Verificação de Garantia
                </p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  Aponte a câmara para o QR Code impresso no recibo do cliente ou digite o número do talão / IMEI do equipamento para validar a cobertura de garantia.
                </p>
              </div>
            ) : resultados.length === 0 ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center space-y-1.5">
                <AlertTriangleIcon size={24} className="mx-auto text-rose-500" />
                <p className="text-xs font-bold text-rose-900">
                  Nenhum registo encontrado para &quot;{query}&quot;
                </p>
                <p className="text-[11px] text-rose-700">
                  Verifique se o número do talão, IMEI/Série ou nome do cliente está correto.
                </p>
              </div>
            ) : (
              resultados.map((res) => (
                <div
                  key={res.vendaId}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-black text-white">
                          Recibo #{res.vendaId}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          {formatDateTimeMaputo(res.dataVenda)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        <span className="font-bold">Cliente:</span>{' '}
                        {res.clienteNome || 'Consumidor Balcão'}
                        {res.clienteContacto ? ` • Tel: ${res.clienteContacto}` : ''}
                        {res.clienteNuit ? ` • NUIT: ${res.clienteNuit}` : ''}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="block text-sm font-black text-emerald-800">
                        {Number(res.total).toFixed(2)} MT
                      </span>
                      <Link
                        href={`/app/vendas/${res.vendaId}`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-black underline mt-0.5"
                      >
                        <EyeIcon size={12} />
                        <span>Abrir Comprovativo</span>
                      </Link>
                    </div>
                  </div>

                  {/* Items & Warranty Status */}
                  <div className="space-y-2">
                    {res.itens.map((it, idx) => (
                      <div
                        key={`${it.produtoId}-${idx}`}
                        className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
                              {it.codigo}
                            </span>
                            <span className="text-xs font-bold text-slate-900">
                              {it.quantidade}x {it.nome}
                            </span>
                          </div>
                          {(it.marca || it.modelo) && (
                            <p className="text-[11px] text-slate-500">
                              {[it.marca, it.modelo].filter(Boolean).join(' • ')}
                            </p>
                          )}
                          {it.numeroSerieImei && (
                            <p className="text-[11px] font-mono font-bold text-indigo-800">
                              IMEI / Nº Série: {it.numeroSerieImei}
                            </p>
                          )}
                        </div>

                        <div className="sm:text-right shrink-0 space-y-1">
                          {it.garantiaActiva ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-[10px] font-black">
                              <CheckCircleIcon size={12} />
                              <span>GARANTIA ACTIVA ({it.diasRestantes} dias)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[10px] font-black">
                              <AlertTriangleIcon size={12} />
                              <span>GARANTIA EXPIRADA</span>
                            </span>
                          )}
                          <p className="text-[10px] text-slate-500">
                            Cobertura: {it.garantiaMeses} meses (Até{' '}
                            {new Date(it.dataExpiracaoGarantia).toLocaleDateString('pt-PT')})
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>

      <QrBarcodeScannerModal
        isOpen={scannerOpen}
        title="Ler QR Code do Talão ou IMEI"
        subtitle="Aponte a câmara para o QR Code impresso no recibo ou para o código IMEI do aparelho"
        onScan={(code) => {
          setScannerOpen(false);
          setQuery(code);
          performSearch(code);
        }}
        onClose={() => setScannerOpen(false)}
      />
    </>
  );
}
