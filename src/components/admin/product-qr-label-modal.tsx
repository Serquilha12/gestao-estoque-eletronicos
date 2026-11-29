'use client';

import React, { useState } from 'react';
import { QrCodeSvg } from '@/src/components/scanner/qr-code-svg';
import { CloseIcon, PrinterIcon, QrCodeIcon } from '@/src/components/ui/icons';

export interface ProductLabelInfo {
  id: number;
  codigo: string;
  nome: string;
  marca?: string | null;
  modelo?: string | null;
  garantiaMeses?: number;
  precoVenda: string | number;
}

export interface ProductQrLabelModalProps {
  product: ProductLabelInfo | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ProductQrLabelModal({ product, isOpen, onClose }: ProductQrLabelModalProps) {
  const [quantidadeEtiquetas, setQuantidadeEtiquetas] = useState<number>(4);
  const [mostrarPreco, setMostrarPreco] = useState<boolean>(true);

  if (!isOpen || !product) return null;

  const copies = Array.from({ length: Math.min(24, Math.max(1, quantidadeEtiquetas)) });
  const qrPayload = `TECHSTORE:SKU:${product.codigo}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header (Hidden on Print) */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 print:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <QrCodeIcon size={18} />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Gerador de Etiquetas QR Code
              </h2>
              <p className="text-xs text-slate-500">
                [{product.codigo}] {product.nome}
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

        {/* Options Toolbar (Hidden on Print) */}
        <div className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3 print:hidden">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-700">Qtd. de Etiquetas:</label>
            <div className="flex items-center gap-1">
              {[1, 2, 4, 8, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setQuantidadeEtiquetas(n)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                    quantidadeEtiquetas === n
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {n}x
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={mostrarPreco}
              onChange={(e) => setMostrarPreco(e.target.checked)}
              className="rounded border-slate-300 text-slate-900"
            />
            <span>Exibir Preço na Etiqueta</span>
          </label>
        </div>

        {/* Printable Grid Area */}
        <div className="flex-1 overflow-y-auto py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 print:grid-cols-2 print:gap-2">
            {copies.map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-3.5 print:border-solid print:border-black print:rounded-lg"
              >
                <div className="shrink-0 border border-slate-100 rounded-xl p-1 bg-white">
                  <QrCodeSvg value={qrPayload} size={84} />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                    TECHSTORE MZ • ELETRÓNICOS
                  </p>
                  <p className="text-xs font-black text-slate-900 leading-tight line-clamp-2">
                    {product.nome}
                  </p>
                  {(product.marca || product.modelo) && (
                    <p className="text-[10px] font-semibold text-slate-600 truncate">
                      {[product.marca, product.modelo].filter(Boolean).join(' • ')}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-900">
                      {product.codigo}
                    </span>
                    {product.garantiaMeses !== undefined && product.garantiaMeses > 0 && (
                      <span className="inline-block rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                        Garantia: {product.garantiaMeses}m
                      </span>
                    )}
                  </div>
                  {mostrarPreco && (
                    <p className="text-sm font-black text-slate-900 pt-1">
                      {Number(product.precoVenda).toLocaleString('pt-PT', {
                        minimumFractionDigits: 2,
                      })}{' '}
                      MT
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Actions (Hidden on Print) */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer shadow-sm"
          >
            <PrinterIcon size={14} />
            <span>Imprimir Etiquetas (Ctrl+P)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
