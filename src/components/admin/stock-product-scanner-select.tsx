'use client';

import React, { useState } from 'react';
import { QrCodeIcon } from '@/src/components/ui/icons';
import { QrBarcodeScannerModal } from '@/src/components/scanner/qr-barcode-scanner-modal';

export interface StockProductOption {
  id: number;
  codigo: string;
  nome: string;
  stockActual: number;
}

export function StockProductScannerSelect({
  produtos,
  defaultValue = '',
  focusColorClass = 'focus:border-emerald-600',
}: {
  produtos: StockProductOption[];
  defaultValue?: string;
  focusColorClass?: string;
}) {
  const [selectedId, setSelectedId] = useState(defaultValue);
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-bold text-slate-700">Equipamento *</label>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <QrCodeIcon size={11} className="text-emerald-400" />
            <span>Bipar QR / EAN</span>
          </button>
        </div>
        <select
          name="produtoId"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          required
          className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none ${focusColorClass}`}
        >
          <option value="">Seleccione o equipamento...</option>
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} - {p.nome} (Stock: {p.stockActual})
            </option>
          ))}
        </select>
      </div>

      <QrBarcodeScannerModal
        isOpen={scannerOpen}
        title="Identificar Equipamento para Movimento de Stock"
        subtitle="Bipe o QR Code da etiqueta ou código de barras EAN da caixa"
        quickOptions={produtos.map((p) => ({
          code: p.codigo,
          label: p.nome,
          sublabel: `Stock: ${p.stockActual}`,
        }))}
        onScan={(code) => {
          const found = produtos.find((p) => p.codigo.toLowerCase() === code.toLowerCase());
          if (found) {
            setSelectedId(String(found.id));
          }
          setScannerOpen(false);
        }}
        onClose={() => setScannerOpen(false)}
      />
    </>
  );
}
