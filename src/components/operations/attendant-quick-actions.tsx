'use client';

import React, { useState } from 'react';
import { Button } from '@/src/components/ui/button';
import { AlertTriangleIcon, CheckCircleIcon, ShieldIcon } from '@/src/components/ui/icons';
import { KitchenWasteModal } from './kitchen-waste-modal';
import { BlindCountModal } from './blind-count-modal';
import { WarrantyCheckerModal } from '@/src/components/sales/warranty-checker-modal';

export function AttendantQuickActions() {
  const [quebraModalAberto, setQuebraModalAberto] = useState(false);
  const [contagemModalAberto, setContagemModalAberto] = useState(false);
  const [garantiaModalAberto, setGarantiaModalAberto] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setGarantiaModalAberto(true)}
          leftIcon={<ShieldIcon size={14} className="text-emerald-600" />}
        >
          Verificar Garantia / QR
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setQuebraModalAberto(true)}
          leftIcon={<AlertTriangleIcon size={14} className="text-amber-500" />}
        >
          Avaria / RMA
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setContagemModalAberto(true)}
          leftIcon={<CheckCircleIcon size={14} className="text-zinc-500" />}
        >
          Contagem Cega
        </Button>
      </div>

      <WarrantyCheckerModal
        isOpen={garantiaModalAberto}
        onClose={() => setGarantiaModalAberto(false)}
      />

      <KitchenWasteModal
        isOpen={quebraModalAberto}
        onClose={() => setQuebraModalAberto(false)}
      />

      <BlindCountModal
        isOpen={contagemModalAberto}
        onClose={() => setContagemModalAberto(false)}
      />
    </>
  );
}
