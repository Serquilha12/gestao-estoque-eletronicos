'use client';

import React, { useState } from 'react';
import { Input } from '@/src/components/ui/input';
import { QrCodeIcon } from '@/src/components/ui/icons';
import { QrBarcodeScannerModal } from '@/src/components/scanner/qr-barcode-scanner-modal';

export interface CodeScannerInputProps {
  id: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
}

export function CodeScannerInput({
  id,
  name,
  defaultValue = '',
  placeholder = 'Ex: 6941059684521 ouIPH15-128',
  required = true,
}: CodeScannerInputProps) {
  const [val, setVal] = useState(defaultValue);
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <>
      <div className="flex gap-2">
        <div className="flex-1">
          <Input
            id={id}
            name={name}
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder={placeholder}
            required={required}
            className="font-mono font-bold"
          />
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
          title="Ler código de barras EAN ou QR Code da embalagem com a câmara"
        >
          <QrCodeIcon size={15} className="text-emerald-400" />
          <span>Ler Câmara</span>
        </button>
      </div>

      <QrBarcodeScannerModal
        isOpen={scannerOpen}
        title="Ler Código de Barras (EAN) ou QR da Embalagem"
        subtitle="Aponte a câmara para o código impresso na caixa do produto para preencher automaticamente"
        onScan={(code) => {
          setVal(code);
          setScannerOpen(false);
        }}
        onClose={() => setScannerOpen(false)}
      />
    </>
  );
}
