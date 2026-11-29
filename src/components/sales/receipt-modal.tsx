'use client';

import React, { useEffect, useRef } from 'react';
import { Button } from '@/src/components/ui/button';
import { PrinterIcon, CheckCircleIcon, CloseIcon, ShieldIcon } from '@/src/components/ui/icons';
import { QrCodeSvg } from '@/src/components/scanner/qr-code-svg';

export interface ReceiptItem {
  id: number;
  nome: string;
  marca?: string | null;
  modelo?: string | null;
  quantidade: number;
  precoVenda: string | number;
  numeroSerieImei?: string | null;
  garantiaMeses?: number;
  notas?: string;
}

export interface ReceiptData {
  id: number;
  dataHora: string;
  atendenteNome?: string;
  clienteNome?: string;
  clienteContacto?: string;
  clienteNuit?: string;
  numeroMesa?: string;
  metodoPagamento: string;
  valorRecebido?: number;
  troco?: number;
  referenciaPagamento?: string;
  total: number;
  itens: ReceiptItem[];
}

export interface ReceiptModalProps {
  receipt: ReceiptData;
  isOpen: boolean;
  onClose: () => void;
  onNewSale: () => void;
}

export function ReceiptModal({ receipt, isOpen, onClose, onNewSale }: ReceiptModalProps) {
  const receiptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'p' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        window.print();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onNewSale();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onNewSale]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const getMetodoLabel = (metodo: string) => {
    switch (metodo?.toUpperCase()) {
      case 'MPESA':
      case 'M-PESA':
        return 'M-Pesa (Vodacom)';
      case 'EMOLA':
      case 'E-MOLA':
        return 'e-Mola (Movitel)';
      case 'CARTAO':
      case 'POS':
        return 'Cartão / POS';
      case 'DINHEIRO':
        return 'Dinheiro Físico';
      default:
        return 'Transferência / Outro';
    }
  };

  const qrVerifyValue = `TECHSTORE:GARANTIA:#${receipt.id}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
        {/* Header Action Bar (Hidden on Print) */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 print:hidden">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircleIcon size={18} />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                Venda & Certificado de Garantia Emitidos!
              </h2>
              <p className="text-xs text-slate-500">
                Talão com QR Code verificador pronto para impressão
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Scrollable Receipt Body */}
        <div className="overflow-y-auto my-4 px-1 py-1 flex-1 flex justify-center">
          <div
            ref={receiptRef}
            id="thermal-receipt"
            className="w-full max-w-[350px] rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-5 font-mono text-xs text-slate-800 shadow-inner print:max-w-none print:border-none print:p-0 print:shadow-none print:bg-white"
          >
            {/* Header info */}
            <div className="text-center pb-3 border-b border-dashed border-slate-300 space-y-1">
              <p className="text-sm font-black uppercase tracking-wider text-slate-900">
                TECHSTORE MZ • ELETRÓNICOS
              </p>
              <p className="text-[10px] text-slate-600">
                Smartphones, Computadores, Componentes & Acessórios
              </p>
              <p className="text-[10px] text-slate-500">Moçambique • Fuso Africa/Maputo</p>
              <p className="text-[10px] font-bold text-slate-700">
                RECIBO DE VENDA & CERTIFICADO DE GARANTIA
              </p>
            </div>

            {/* Sale metadata */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Recibo Nº:</span>
                <span className="font-bold text-slate-900">#{receipt.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Data/Hora:</span>
                <span className="text-slate-700 font-semibold">{receipt.dataHora}</span>
              </div>
              {receipt.clienteNome && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Cliente:</span>
                  <span className="font-bold text-slate-900">{receipt.clienteNome}</span>
                </div>
              )}
              {receipt.clienteContacto && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Contacto:</span>
                  <span className="font-semibold text-slate-800">{receipt.clienteContacto}</span>
                </div>
              )}
              {receipt.clienteNuit && (
                <div className="flex justify-between">
                  <span className="text-slate-500">NUIT / Doc:</span>
                  <span className="font-semibold text-slate-800">{receipt.clienteNuit}</span>
                </div>
              )}
              {receipt.atendenteNome && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Operador:</span>
                  <span className="text-slate-700">{receipt.atendenteNome}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Pagamento:</span>
                <span className="font-semibold text-emerald-800">
                  {getMetodoLabel(receipt.metodoPagamento)}
                </span>
              </div>
              {receipt.referenciaPagamento && (
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-500">Ref:</span>
                  <span className="font-mono text-slate-700">{receipt.referenciaPagamento}</span>
                </div>
              )}
            </div>

            {/* Items list */}
            <div className="py-3 border-b border-dashed border-slate-300 space-y-2.5">
              <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>Qtd • Equipamento / Artigo</span>
                <span>Subtotal</span>
              </div>
              {receipt.itens.map((item, idx) => {
                const subtotal = Number(item.precoVenda) * item.quantidade;
                const gMeses = item.garantiaMeses ?? 12;
                return (
                  <div key={`${item.id}-${idx}`} className="text-[11px] space-y-0.5">
                    <div className="flex justify-between items-baseline gap-2">
                      <span className="font-bold text-slate-900">
                        {item.quantidade}x {item.nome}
                      </span>
                      <span className="font-bold text-slate-900 shrink-0">
                        {subtotal.toFixed(2)} MT
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>@ {Number(item.precoVenda).toFixed(2)} MT / un</span>
                      <span>
                        Garantia: {gMeses > 0 ? `${gMeses} meses` : 'Sem garantia'}
                      </span>
                    </div>
                    {item.numeroSerieImei && (
                      <p className="text-[10px] font-bold text-slate-900 bg-slate-200/70 px-1.5 py-0.5 rounded">
                        IMEI / Nº Série: {item.numeroSerieImei}
                      </p>
                    )}
                    {item.notas && (
                      <p className="text-[10px] italic text-amber-800">Obs: {item.notas}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Financial Totals */}
            <div className="py-3 border-b border-dashed border-slate-300 space-y-1.5 text-xs">
              <div className="flex justify-between text-sm font-black text-slate-900 pt-1">
                <span>TOTAL PAGO:</span>
                <span className="text-emerald-700">{receipt.total.toFixed(2)} MT</span>
              </div>

              {receipt.valorRecebido !== undefined && receipt.valorRecebido > 0 && (
                <>
                  <div className="flex justify-between text-[11px] text-slate-600 pt-1">
                    <span>Valor Entregue:</span>
                    <span>{receipt.valorRecebido.toFixed(2)} MT</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-800">
                    <span>Troco:</span>
                    <span className="text-emerald-800 font-black">
                      {(
                        receipt.troco ?? Math.max(0, receipt.valorRecebido - receipt.total)
                      ).toFixed(2)}{' '}
                      MT
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Termo de Garantia & QR Code Verificador */}
            <div className="pt-3 text-center space-y-2 text-[10px] text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-left space-y-1">
                <p className="font-bold text-slate-900 flex items-center gap-1">
                  <ShieldIcon size={12} />
                  <span>TERMO DE GARANTIA TÉCNICA</span>
                </p>
                <p className="text-[9px] leading-relaxed text-slate-600">
                  A garantia cobre defeitos de fabrico mediante apresentação deste talão e selo de garantia intacto. Não cobre quedas, ecrã partido, humidade ou mau uso elétrico.
                </p>
              </div>

              <div className="flex flex-col items-center justify-center pt-1">
                <div className="p-1.5 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <QrCodeSvg value={qrVerifyValue} size={92} />
                </div>
                <span className="mt-1 font-mono text-[9px] font-bold text-slate-500">
                  {qrVerifyValue}
                </span>
                <span className="text-[9px] text-slate-400">
                  Leia este QR Code no balcão para verificar a garantia
                </span>
              </div>

              <p className="font-bold text-slate-700 pt-1">OBRIGADO PELA PREFERÊNCIA!</p>
            </div>
          </div>
        </div>

        {/* Action Buttons (Hidden on Print) */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5 print:hidden">
          <Button
            type="button"
            variant="outline"
            onClick={onNewSale}
            className="flex-1 text-xs font-bold py-2.5"
          >
            Nova Venda (ESC)
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={handlePrint}
            className="flex-1 text-xs font-bold py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-950/20"
            leftIcon={<PrinterIcon size={16} />}
          >
            Imprimir Recibo & Garantia (Ctrl+P)
          </Button>
        </div>
      </div>
    </div>
  );
}
