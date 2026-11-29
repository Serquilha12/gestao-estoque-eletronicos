'use client';

import React, { useState } from 'react';
import { QrCodeIcon } from '@/src/components/ui/icons';
import {
  ProductQrLabelModal,
  type ProductLabelInfo,
} from '@/src/components/admin/product-qr-label-modal';

export function ProductQrLabelTrigger({ product }: { product: ProductLabelInfo }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
        title="Gerar e imprimir etiquetas QR Code deste equipamento"
      >
        <QrCodeIcon size={12} />
        <span>Etiqueta QR</span>
      </button>

      <ProductQrLabelModal product={product} isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}
