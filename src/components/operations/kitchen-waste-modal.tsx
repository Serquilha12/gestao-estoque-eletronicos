'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/src/components/ui/button';
import { Input, FormField } from '@/src/components/ui/input';
import { CloseIcon, AlertTriangleIcon, QrCodeIcon } from '@/src/components/ui/icons';
import { useToast } from '@/src/components/ui/toast';
import { QrBarcodeScannerModal } from '@/src/components/scanner/qr-barcode-scanner-modal';
import {
  getOfflineProducts,
  enqueueOfflineMutation,
  decrementOfflineProductStock,
} from '@/src/lib/offline-db';

interface ProdutoItem {
  id: number;
  codigo: string;
  nome: string;
}

interface KitchenWasteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

function ElectronicsDamageDialog({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const toast = useToast();
  const [produtos, setProdutos] = useState<ProdutoItem[]>([]);
  const [produtoId, setProdutoId] = useState<string>('');
  const [quantidade, setQuantidade] = useState<string>('1');
  const [motivoTipo, setMotivoTipo] = useState<string>('Defeito de Fábrica (DOA)');
  const [numeroSerieImei, setNumeroSerieImei] = useState<string>('');
  const [motivoDetalhe, setMotivoDetalhe] = useState<string>('');
  const [isCarregandoProdutos, setIsCarregandoProdutos] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'PRODUTO' | 'IMEI' | null>(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch('/api/operacoes/contagem-cega');
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        if (ignore) return;
        const list: ProdutoItem[] = data.produtos ?? [];
        setProdutos(list);
        if (list.length > 0) setProdutoId(String(list[0]!.id));
      } catch {
        const cached = await getOfflineProducts<ProdutoItem>();
        if (!ignore && cached.length > 0) {
          setProdutos(cached);
          setProdutoId(String(cached[0]!.id));
        }
      } finally {
        if (!ignore) setIsCarregandoProdutos(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  const handleScanCode = (code: string) => {
    if (scannerTarget === 'IMEI') {
      setNumeroSerieImei(code);
      toast.success(`IMEI / Nº de Série capturado: ${code}`);
      setScannerTarget(null);
      return;
    }

    const found = produtos.find(
      (p) => p.codigo.toLowerCase() === code.toLowerCase() || p.nome.toLowerCase().includes(code.toLowerCase())
    );
    if (found) {
      setProdutoId(String(found.id));
      toast.success(`Equipamento selecionado: [${found.codigo}] ${found.nome}`);
    } else {
      toast.warning(`Nenhum equipamento encontrado com o código "${code}".`);
    }
    setScannerTarget(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pId = Number(produtoId);
    const qtd = Number(quantidade);

    if (!pId || qtd <= 0) {
      toast.warning('Selecione um equipamento e quantidade válida.');
      return;
    }

    const partes = [motivoTipo];
    if (numeroSerieImei.trim()) partes.push(`IMEI/SN: ${numeroSerieImei.trim()}`);
    if (motivoDetalhe.trim()) partes.push(motivoDetalhe.trim());
    const motivoFinal = partes.join(' | ');

    setIsSubmitting(true);

    if (!navigator.onLine) {
      await enqueueOfflineMutation(
        'RECORD_AVARIA',
        {
          produtoId: pId,
          quantidade: qtd,
          motivo: motivoFinal,
        },
        `Avaria/RMA (${qtd}x Prod #${pId}) - ${motivoTipo}`
      );
      await decrementOfflineProductStock([{ produtoId: pId, quantidade: qtd }]);
      setIsSubmitting(false);
      toast.warning(
        'Avaria/RMA gravada offline no IndexedDB! Será sincronizada automaticamente assim que a internet voltar.',
        'Gravado Offline'
      );
      onSuccess?.();
      onClose();
      return;
    }

    try {
      const res = await fetch('/api/operacoes/quebra', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          produtoId: pId,
          quantidade: qtd,
          motivo: motivoFinal,
        }),
      });

      const data = await res.json();
      setIsSubmitting(false);

      if (!res.ok) {
        toast.error(data.error ?? 'Erro ao registar avaria/RMA.');
        return;
      }

      toast.success('Avaria técnica / RMA documentada com sucesso!', 'Registo de Avaria / RMA');
      onSuccess?.();
      onClose();
    } catch {
      await enqueueOfflineMutation(
        'RECORD_AVARIA',
        {
          produtoId: pId,
          quantidade: qtd,
          motivo: motivoFinal,
        },
        `Avaria/RMA (${qtd}x Prod #${pId}) - ${motivoTipo}`
      );
      await decrementOfflineProductStock([{ produtoId: pId, quantidade: qtd }]);
      setIsSubmitting(false);
      toast.warning(
        'Sem ligação ao servidor. Avaria guardada na fila offline para sincronização automática.',
        'Modo Offline'
      );
      onSuccess?.();
      onClose();
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangleIcon size={18} />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Registar Avaria / Troca RMA
                </h2>
                <p className="text-xs text-slate-500">
                  Baixa técnica por defeito de fábrica ou substituição em garantia
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="produtoId" className="text-xs font-bold text-slate-700">
                  Equipamento / Artigo com Avaria *
                </label>
                <button
                  type="button"
                  onClick={() => setScannerTarget('PRODUTO')}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <QrCodeIcon size={12} />
                  <span>Bipar Código</span>
                </button>
              </div>
              {isCarregandoProdutos ? (
                <p className="text-xs text-slate-400 py-2">A carregar catálogo...</p>
              ) : (
                <select
                  id="produtoId"
                  value={produtoId}
                  onChange={(e) => setProdutoId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 focus:bg-white"
                  required
                >
                  {produtos.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.codigo}] {p.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Qtd. Avariada" id="quantidade" required>
                <Input
                  id="quantidade"
                  type="number"
                  min="1"
                  step="1"
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  className="text-xs font-bold"
                  required
                />
              </FormField>

              <FormField label="Tipo de Ocorrência" id="motivoTipo" required>
                <select
                  id="motivoTipo"
                  value={motivoTipo}
                  onChange={(e) => setMotivoTipo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 focus:bg-white"
                >
                  <option value="Defeito de Fábrica (DOA)">Defeito de Fábrica (DOA)</option>
                  <option value="Troca em Garantia (RMA)">Troca em Garantia (RMA)</option>
                  <option value="Dano em Vitrine / Manuseio">Dano em Vitrine / Loja</option>
                  <option value="Bateria / Componente com Falha">Falha de Bateria / Ecrã</option>
                  <option value="Avaria no Transporte">Avaria no Transporte</option>
                </select>
              </FormField>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="imeiAvaria" className="text-xs font-bold text-slate-700">
                  IMEI / Nº de Série do Aparelho (Opcional)
                </label>
                <button
                  type="button"
                  onClick={() => setScannerTarget('IMEI')}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                >
                  <QrCodeIcon size={12} />
                  <span>Ler IMEI com Câmara</span>
                </button>
              </div>
              <Input
                id="imeiAvaria"
                type="text"
                value={numeroSerieImei}
                onChange={(e) => setNumeroSerieImei(e.target.value)}
                placeholder="Ex: 358901234567890 ou SN..."
                className="text-xs font-mono"
              />
            </div>

            <FormField label="Laudo Técnico / Nº do Recibo RMA (Opcional)" id="motivoDetalhe">
              <Input
                id="motivoDetalhe"
                type="text"
                value={motivoDetalhe}
                onChange={(e) => setMotivoDetalhe(e.target.value)}
                placeholder="Ex: Recibo #14 - aparelho não carrega..."
                className="text-xs"
              />
            </FormField>

            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={onClose}
                className="text-xs font-bold"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={isSubmitting}
                isLoading={isSubmitting}
                className="text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white"
              >
                Confirmar Baixa de Avaria
              </Button>
            </div>
          </form>
        </div>
      </div>

      <QrBarcodeScannerModal
        isOpen={scannerTarget !== null}
        title={
          scannerTarget === 'IMEI'
            ? 'Ler IMEI / Número de Série'
            : 'Identificar Equipamento por QR / Código de Barras'
        }
        quickOptions={
          scannerTarget === 'PRODUTO'
            ? produtos.map((p) => ({ code: p.codigo, label: p.nome }))
            : []
        }
        onScan={handleScanCode}
        onClose={() => setScannerTarget(null)}
      />
    </>
  );
}

export function KitchenWasteModal({ isOpen, onClose, onSuccess }: KitchenWasteModalProps) {
  if (!isOpen) return null;
  return <ElectronicsDamageDialog onClose={onClose} onSuccess={onSuccess} />;
}
