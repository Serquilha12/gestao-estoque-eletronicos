'use client';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useToast } from '@/src/components/ui/toast';
import { CheckoutModal, type CheckoutPayload } from '@/src/components/sales/checkout-modal';
import { ReceiptModal, type ReceiptData } from '@/src/components/sales/receipt-modal';
import { WarrantyCheckerModal } from '@/src/components/sales/warranty-checker-modal';
import { KitchenWasteModal } from '@/src/components/operations/kitchen-waste-modal';
import { BlindCountModal } from '@/src/components/operations/blind-count-modal';
import { QrBarcodeScannerModal } from '@/src/components/scanner/qr-barcode-scanner-modal';
import { ProductQrLabelModal } from '@/src/components/admin/product-qr-label-modal';
import { formatTimeMaputo, formatDateTimeMaputo, getRelativeTimeMaputo } from '@/src/lib/date';
import type { Comanda } from '@/src/lib/comandas';
import {
  saveOfflineProducts,
  getOfflineProducts,
  saveOfflineCategories,
  getOfflineCategories,
  decrementOfflineProductStock,
  enqueueOfflineMutation,
  getOfflineQueue,
  syncOfflineQueue,
  type OfflineMutationRecord,
} from '@/src/lib/offline-db';
import {
  SearchIcon,
  PlusIcon,
  MinusIcon,
  TrashIcon,
  HistoryIcon,
  CloseIcon,
  ClockIcon,
  AlertTriangleIcon,
  TableIcon,
  RefreshIcon,
  CheckCircleIcon,
  QrCodeIcon,
  BarcodeIcon,
  ShieldIcon,
  CpuIcon,
  WifiIcon,
  WifiOffIcon,
} from '@/src/components/ui/icons';

type Produto = {
  id: number;
  codigo: string;
  nome: string;
  marca?: string | null;
  modelo?: string | null;
  especificacoes?: string | null;
  garantiaMeses?: number;
  exigeSerieImei?: boolean;
  precoVenda: string;
  stockActual: number;
  activo: boolean;
  categoriaId?: number;
  categoriaNome?: string;
};

type Categoria = {
  id: number;
  nome: string;
  descricao?: string | null;
  activo: boolean;
};

type ItemCarrinho = Produto & {
  quantidade: number;
  numeroSerieImei?: string;
  mostrandoImei?: boolean;
  notas?: string;
  mostrandoNotas?: boolean;
};

type OrderType = 'Venda Balcão' | 'Encomenda' | 'Corporativo';

export default function VendasPage() {
  const toast = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Tab view: 'catalogo' vs 'comandas' (Orçamentos & Reservas)
  const [abaAtiva, setAbaAtiva] = useState<'catalogo' | 'comandas'>('catalogo');

  // State
  const [pesquisa, setPesquisa] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState<number | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [todosProdutos, setTodosProdutos] = useState<Produto[]>([]);

  // Instant in-memory filter including Brand, Model, SKU/EAN and Product Name
  const produtos = useMemo(() => {
    let lista = todosProdutos;
    if (categoriaAtiva !== null) {
      lista = lista.filter((p) => p.categoriaId === categoriaAtiva);
    }
    if (pesquisa.trim()) {
      const q = pesquisa.trim().toLowerCase();
      lista = lista.filter(
        (p) =>
          p.nome.toLowerCase().includes(q) ||
          p.codigo.toLowerCase().includes(q) ||
          (p.marca && p.marca.toLowerCase().includes(q)) ||
          (p.modelo && p.modelo.toLowerCase().includes(q)) ||
          (p.especificacoes && p.especificacoes.toLowerCase().includes(q))
      );
    }
    return lista;
  }, [todosProdutos, categoriaAtiva, pesquisa]);

  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [tipoPedido, setTipoPedido] = useState<OrderType>('Venda Balcão');
  const [mensagemErro, setMensagemErro] = useState('');
  const [aCarregarProdutos, setACarregarProdutos] = useState(true);
  const [aCarregarCategorias, setACarregarCategorias] = useState(true);
  const [aProcessar, setAProcessar] = useState(false);

  // Orçamentos & Reservas em Aberto State
  const [comandasAbertas, setComandasAbertas] = useState<Comanda[]>([]);
  const [aCarregarComandas, setACarregarComandas] = useState(false);
  const [abrirComandaModalAberto, setAbrirComandaModalAberto] = useState(false);
  const [mesaInput, setMesaInput] = useState(''); // Contacto / Referência da Reserva
  const [clienteInput, setClienteInput] = useState('');
  const [observacoesComandaInput, setObservacoesComandaInput] = useState('');
  const [comandaParaLiquidar, setComandaParaLiquidar] = useState<Comanda | null>(null);
  const [comandaParaAdicionarItens, setComandaParaAdicionarItens] = useState<Comanda | null>(null);

  // Offline-First & Sync Queue State
  const [isOnline, setIsOnline] = useState(true);
  const [filaOffline, setFilaOffline] = useState<OfflineMutationRecord[]>([]);
  const [aSincronizar, setASincronizar] = useState(false);
  const [filaModalAberto, setFilaModalAberto] = useState(false);

  // Scanner & Electronics Modals
  const [scannerCatalogoAberto, setScannerCatalogoAberto] = useState(false);
  const [produtoIdParaScanImei, setProdutoIdParaScanImei] = useState<number | null>(null);
  const [garantiaModalAberto, setGarantiaModalAberto] = useState(false);
  const [garantiaQueryInicial, setGarantiaQueryInicial] = useState('');
  const [produtoParaEtiquetaQr, setProdutoParaEtiquetaQr] = useState<Produto | null>(null);

  // Operational Modals
  const [checkoutModalAberto, setCheckoutModalAberto] = useState(false);
  const [reciboModalAberto, setReciboModalAberto] = useState(false);
  const [reciboData, setReciboData] = useState<ReceiptData | null>(null);
  const [quebraModalAberto, setQuebraModalAberto] = useState(false);
  const [contagemModalAberto, setContagemModalAberto] = useState(false);
  const [carrinhoDrawerAberto, setCarrinhoDrawerAberto] = useState(false);

  // Realtime clock (Mozambique Africa/Maputo UTC+2)
  const [horaAtual, setHoraAtual] = useState('');

  useEffect(() => {
    const updateTime = () => {
      setHoraAtual(formatTimeMaputo(new Date(), true));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const atualizarEstadoFilaOffline = useCallback(async () => {
    const q = await getOfflineQueue();
    setFilaOffline(q);
  }, []);

  // Carregamento inicial do catálogo com cache IndexedDB Offline-First
  const carregarCatalogo = useCallback(async () => {
    setACarregarProdutos(true);
    setACarregarCategorias(true);

    try {
      const [catRes, prodRes] = await Promise.all([
        fetch('/api/admin/categorias?estado=activo'),
        fetch('/api/admin/produtos?estado=activo'),
      ]);

      if (!catRes.ok || !prodRes.ok) {
        throw new Error('offline_fallback');
      }

      const [catData, prodData] = await Promise.all([
        catRes.json().catch(() => ({})),
        prodRes.json().catch(() => ({})),
      ]);

      const cats: Categoria[] = catData.categorias ?? [];
      const prods: Produto[] = prodData.produtos ?? [];

      setCategorias(cats);
      setTodosProdutos(prods);

      // Persistir no IndexedDB para funcionamento 100% offline
      await Promise.all([saveOfflineCategories(cats), saveOfflineProducts(prods)]);
    } catch {
      // Carregar do IndexedDB local quando sem internet
      const [cachedCats, cachedProds] = await Promise.all([
        getOfflineCategories<Categoria>(),
        getOfflineProducts<Produto>(),
      ]);
      setCategorias(cachedCats);
      setTodosProdutos(cachedProds);
    } finally {
      setACarregarCategorias(false);
      setACarregarProdutos(false);
      atualizarEstadoFilaOffline();
    }
  }, [atualizarEstadoFilaOffline]);

  const executarSincronizacaoOffline = useCallback(
    async (silencioso = false) => {
      if (typeof window === 'undefined' || !navigator.onLine) return;
      const filaAtual = await getOfflineQueue();
      if (filaAtual.length === 0) return;

      setASincronizar(true);
      if (!silencioso) {
        toast.info(
          `A sincronizar ${filaAtual.length} operação(ões) gravada(s) offline...`,
          'Sincronização Automática'
        );
      }

      const resultado = await syncOfflineQueue();
      setASincronizar(false);
      await atualizarEstadoFilaOffline();

      if (resultado.syncedCount > 0) {
        toast.success(
          `${resultado.syncedCount} operação(ões) offline sincronizada(s) com o servidor!`,
          'Sincronização Concluída'
        );
        carregarCatalogo();
      }
    },
    [atualizarEstadoFilaOffline, carregarCatalogo, toast]
  );

  // Monitor Online/Offline Status and Automatic Background Sync
  useEffect(() => {
    setIsOnline(navigator.onLine);
    atualizarEstadoFilaOffline();

    const handleOnline = () => {
      setIsOnline(true);
      toast.success(
        'Ligação restabelecida! A iniciar sincronização automática da fila offline...',
        'Online'
      );
      executarSincronizacaoOffline(false);
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast.warning(
        'Modo Offline-First ativado (IndexedDB). Vendas, reservas, avarias e contagens serão sincronizadas automaticamente quando a rede voltar.',
        'Modo Offline'
      );
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const syncInterval = setInterval(() => {
      if (navigator.onLine) {
        executarSincronizacaoOffline(true);
      }
    }, 25000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(syncInterval);
    };
  }, [atualizarEstadoFilaOffline, executarSincronizacaoOffline, toast]);

  useEffect(() => {
    carregarCatalogo();
  }, [carregarCatalogo]);

  // Fetch open reservations (Orçamentos & Reservas)
  const carregarComandas = useCallback(() => {
    if (typeof window !== 'undefined' && !navigator.onLine) return;
    setACarregarComandas(true);
    fetch('/api/comandas?status=ABERTA')
      .then((res) => res.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.comandas)) {
          setComandasAbertas(data.comandas);
        }
        setACarregarComandas(false);
      })
      .catch(() => {
        setACarregarComandas(false);
      });
  }, []);

  useEffect(() => {
    carregarComandas();
    const interval = setInterval(carregarComandas, 30000);
    return () => clearInterval(interval);
  }, [carregarComandas]);

  // Cart operations
  const adicionarAoCarrinho = useCallback((produto: Produto) => {
    if (produto.stockActual <= 0) return;

    setCarrinho((prev) => {
      const index = prev.findIndex((item) => item.id === produto.id);
      if (index >= 0) {
        if (prev[index]!.quantidade >= produto.stockActual) return prev;
        const novo = [...prev];
        novo[index] = {
          ...novo[index]!,
          quantidade: novo[index]!.quantidade + 1,
        };
        return novo;
      }
      return [
        ...prev,
        {
          ...produto,
          quantidade: 1,
          mostrandoImei: Boolean(produto.exigeSerieImei),
        },
      ];
    });
  }, []);

  // Handler when QR Code or Barcode is scanned from the POS camera modal
  const handlePosCameraScan = useCallback(
    (scannedCode: string) => {
      const clean = scannedCode.trim();
      // 1. Se for um QR Code de verificação de garantia impresso num recibo
      if (/^TECHSTORE:GARANTIA:/i.test(clean) || /^#\d+$/.test(clean)) {
        setScannerCatalogoAberto(false);
        setGarantiaQueryInicial(clean);
        setGarantiaModalAberto(true);
        return;
      }

      // 2. Procurar produto pelo código exato (SKU / EAN / QR)
      const exactMatch = todosProdutos.find(
        (p) => p.codigo.toLowerCase() === clean.toLowerCase()
      );

      if (exactMatch) {
        if (exactMatch.stockActual <= 0) {
          toast.error(`O equipamento "${exactMatch.nome}" está esgotado no stock!`);
          return;
        }
        adicionarAoCarrinho(exactMatch);
        toast.success(
          `[${exactMatch.codigo}] ${exactMatch.nome} adicionado ao carrinho!`,
          'Leitura QR / Código de Barras'
        );
        return;
      }

      // 3. Caso contrário, aplicar na pesquisa e avisar
      setPesquisa(clean);
      toast.warning(
        `Código "${clean}" filtrado no catálogo. Verifique se corresponde a um modelo ou IMEI.`
      );
    },
    [adicionarAoCarrinho, todosProdutos, toast]
  );

  function alterarQuantidade(produtoId: number, novaQuantidade: number) {
    if (novaQuantidade <= 0) {
      removerDoCarrinho(produtoId);
      return;
    }

    setCarrinho((prev) =>
      prev.map((item) => {
        if (item.id === produtoId) {
          const quantidadeFinal = Math.min(novaQuantidade, item.stockActual);
          return { ...item, quantidade: quantidadeFinal };
        }
        return item;
      })
    );
  }

  function removerDoCarrinho(produtoId: number) {
    setCarrinho((prev) => prev.filter((item) => item.id !== produtoId));
  }

  function limparCarrinho() {
    setCarrinho([]);
    setComandaParaAdicionarItens(null);
  }

  function atualizarImei(produtoId: number, imei: string) {
    setCarrinho((prev) =>
      prev.map((item) => (item.id === produtoId ? { ...item, numeroSerieImei: imei } : item))
    );
  }

  function toggleImei(produtoId: number) {
    setCarrinho((prev) =>
      prev.map((item) =>
        item.id === produtoId ? { ...item, mostrandoImei: !item.mostrandoImei } : item
      )
    );
  }

  function atualizarNota(produtoId: number, nota: string) {
    setCarrinho((prev) =>
      prev.map((item) => (item.id === produtoId ? { ...item, notas: nota } : item))
    );
  }

  function toggleNotas(produtoId: number) {
    setCarrinho((prev) =>
      prev.map((item) =>
        item.id === produtoId ? { ...item, mostrandoNotas: !item.mostrandoNotas } : item
      )
    );
  }

  const totalValor = carrinho.reduce(
    (acc, item) => acc + Number(item.precoVenda) * item.quantidade,
    0
  );

  const totalArtigos = carrinho.reduce((acc, item) => acc + item.quantidade, 0);

  // Keyboard Shortcuts: F2 (Reservar/Orçamento), F4 (Finalizar Venda), F8 (Abrir Scanner QR), ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F4') {
        e.preventDefault();
        if (carrinho.length > 0 && !checkoutModalAberto && !reciboModalAberto) {
          abrirCheckout();
        }
      } else if (e.key === 'F2') {
        e.preventDefault();
        if (carrinho.length > 0 && !abrirComandaModalAberto) {
          setAbrirComandaModalAberto(true);
        }
      } else if (e.key === 'F8') {
        e.preventDefault();
        setScannerCatalogoAberto((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (reciboModalAberto) {
          resetarParaNovaVenda();
        } else if (checkoutModalAberto) {
          setCheckoutModalAberto(false);
        } else if (abrirComandaModalAberto) {
          setAbrirComandaModalAberto(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [carrinho.length, checkoutModalAberto, reciboModalAberto, abrirComandaModalAberto]);

  function abrirCheckout() {
    if (carrinho.length === 0) return;

    // Verificar se algum produto que exige IMEI está sem IMEI preenchido
    const faltaImei = carrinho.find(
      (item) => item.exigeSerieImei && (!item.numeroSerieImei || !item.numeroSerieImei.trim())
    );
    if (faltaImei) {
      toast.warning(
        `O equipamento "${faltaImei.nome}" exige registo do IMEI / Nº de Série para emissão da garantia.`,
        'IMEI / Nº de Série Obrigatório'
      );
      setCarrinho((prev) =>
        prev.map((it) => (it.id === faltaImei.id ? { ...it, mostrandoImei: true } : it))
      );
      return;
    }

    setMensagemErro('');
    setCheckoutModalAberto(true);
  }

  // Finalizar Venda Direta ou Liquidar Reserva/Orçamento
  const handleConfirmarVenda = useCallback(
    async (checkoutData: CheckoutPayload) => {
      setAProcessar(true);
      setMensagemErro('');

      // CASO A: Liquidando uma Reserva / Orçamento existente
      if (comandaParaLiquidar) {
        try {
          const res = await fetch(`/api/comandas/${comandaParaLiquidar.id}/liquidar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              metodoPagamento: checkoutData.metodoPagamento,
              valorRecebido: checkoutData.valorRecebido,
              troco: checkoutData.troco,
              referenciaPagamento: checkoutData.referenciaPagamento,
              clienteNome: checkoutData.clienteNome || comandaParaLiquidar.nomeCliente,
              clienteContacto: checkoutData.clienteContacto || comandaParaLiquidar.numeroMesa,
              clienteNuit: checkoutData.clienteNuit,
            }),
          });

          const data = await res.json();
          setAProcessar(false);

          if (!res.ok || !data.ok) {
            const err = data.error || 'Erro ao liquidar reserva.';
            setMensagemErro(err);
            toast.error(err, 'Erro na Liquidação');
            return;
          }

          const receipt: ReceiptData = {
            id: data.vendaId,
            dataHora: formatDateTimeMaputo(new Date()),
            numeroMesa: comandaParaLiquidar.numeroMesa ?? undefined,
            clienteNome:
              checkoutData.clienteNome || comandaParaLiquidar.nomeCliente || undefined,
            clienteContacto:
              checkoutData.clienteContacto || comandaParaLiquidar.numeroMesa || undefined,
            clienteNuit: checkoutData.clienteNuit,
            metodoPagamento: checkoutData.metodoPagamento,
            valorRecebido: checkoutData.valorRecebido,
            troco: checkoutData.troco,
            referenciaPagamento: checkoutData.referenciaPagamento,
            total: comandaParaLiquidar.total,
            itens: comandaParaLiquidar.itens.map((item) => ({
              id: item.produtoId,
              nome: item.nome,
              quantidade: item.quantidade,
              precoVenda: item.precoUnitario,
              numeroSerieImei: item.numeroSerieImei ?? undefined,
              garantiaMeses: item.garantiaMeses ?? 12,
              notas: item.notas ?? undefined,
            })),
          };

          setCheckoutModalAberto(false);
          setComandaParaLiquidar(null);
          setReciboData(receipt);
          setReciboModalAberto(true);
          toast.success(
            `Reserva #${comandaParaLiquidar.numero} liquidada! Recibo & Garantia #${data.vendaId} gerados.`,
            'Venda Concluída'
          );
          carregarComandas();
          return;
        } catch {
          setAProcessar(false);
          const err = 'Erro de comunicação ao liquidar a reserva.';
          setMensagemErro(err);
          toast.error(err);
          return;
        }
      }

      // CASO B: Venda Direta no Balcão
      const payload = {
        itens: carrinho.map((item) => ({
          produtoId: item.id,
          quantidade: item.quantidade,
          numeroSerieImei: item.numeroSerieImei?.trim() || null,
          garantiaMeses: item.garantiaMeses ?? 12,
          notas: item.notas,
        })),
        metodoPagamento: checkoutData.metodoPagamento,
        valorRecebido: checkoutData.valorRecebido,
        troco: checkoutData.troco,
        referenciaPagamento: checkoutData.referenciaPagamento,
        clienteNome: checkoutData.clienteNome,
        clienteContacto: checkoutData.clienteContacto,
        clienteNuit: checkoutData.clienteNuit,
        observacoes: checkoutData.observacoes
          ? `${tipoPedido} | ${checkoutData.observacoes}`
          : `Modalidade: ${tipoPedido}`,
      };

      const gravarVendaOffline = async () => {
        const offlineId = Number(String(Date.now()).slice(-6));
        await enqueueOfflineMutation(
          'CREATE_SALE',
          payload,
          `Venda #${offlineId} (${totalValor.toFixed(2)} MT - ${checkoutData.metodoPagamento})`
        );
        await decrementOfflineProductStock(
          carrinho.map((c) => ({ produtoId: c.id, quantidade: c.quantidade }))
        );
        await atualizarEstadoFilaOffline();

        const receipt: ReceiptData = {
          id: offlineId,
          dataHora: `${formatDateTimeMaputo(new Date())} (Offline)`,
          clienteNome: checkoutData.clienteNome,
          clienteContacto: checkoutData.clienteContacto,
          clienteNuit: checkoutData.clienteNuit,
          metodoPagamento: checkoutData.metodoPagamento,
          valorRecebido: checkoutData.valorRecebido,
          troco: checkoutData.troco,
          referenciaPagamento: checkoutData.referenciaPagamento,
          total: totalValor,
          itens: carrinho.map((item) => ({
            id: item.id,
            nome: item.nome,
            marca: item.marca,
            modelo: item.modelo,
            quantidade: item.quantidade,
            precoVenda: item.precoVenda,
            numeroSerieImei: item.numeroSerieImei,
            garantiaMeses: item.garantiaMeses ?? 12,
            notas: item.notas,
          })),
        };

        setAProcessar(false);
        setCheckoutModalAberto(false);
        setReciboData(receipt);
        setReciboModalAberto(true);
        toast.warning(
          'Venda e Certificado de Garantia gravados em IndexedDB (Modo Offline). Serão sincronizados automaticamente quando a internet voltar!',
          'Gravado Offline'
        );

        setTodosProdutos((prev) =>
          prev.map((prod) => {
            const noCarrinho = carrinho.find((c) => c.id === prod.id);
            if (noCarrinho) {
              return {
                ...prod,
                stockActual: Math.max(0, prod.stockActual - noCarrinho.quantidade),
              };
            }
            return prod;
          })
        );
      };

      if (!navigator.onLine) {
        await gravarVendaOffline();
        return;
      }

      try {
        const response = await fetch('/api/vendas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await response.json();
        setAProcessar(false);

        if (!response.ok || !data.ok) {
          const err = data.error || 'Erro ao processar venda no servidor.';
          setMensagemErro(err);
          toast.error(err, 'Erro ao Finalizar Venda');
          return;
        }

        const receipt: ReceiptData = {
          id: data.venda.id,
          dataHora: formatDateTimeMaputo(new Date()),
          clienteNome: checkoutData.clienteNome,
          clienteContacto: checkoutData.clienteContacto,
          clienteNuit: checkoutData.clienteNuit,
          metodoPagamento: checkoutData.metodoPagamento,
          valorRecebido: checkoutData.valorRecebido,
          troco: checkoutData.troco,
          referenciaPagamento: checkoutData.referenciaPagamento,
          total: totalValor,
          itens: carrinho.map((item) => ({
            id: item.id,
            nome: item.nome,
            marca: item.marca,
            modelo: item.modelo,
            quantidade: item.quantidade,
            precoVenda: item.precoVenda,
            numeroSerieImei: item.numeroSerieImei,
            garantiaMeses: item.garantiaMeses ?? 12,
            notas: item.notas,
          })),
        };

        setCheckoutModalAberto(false);
        setReciboData(receipt);
        setReciboModalAberto(true);
        toast.success(
          `Venda #${data.venda.id} e Certificado de Garantia registados com sucesso!`,
          'Venda Concluída'
        );

        // Atualizar stock local e cache IndexedDB
        setTodosProdutos((prev) => {
          const updated = prev.map((prod) => {
            const noCarrinho = carrinho.find((c) => c.id === prod.id);
            if (noCarrinho) {
              return {
                ...prod,
                stockActual: Math.max(0, prod.stockActual - noCarrinho.quantidade),
              };
            }
            return prod;
          });
          saveOfflineProducts(updated);
          return updated;
        });
      } catch {
        // Fallback offline automático se a rede cair no meio do request
        await gravarVendaOffline();
      }
    },
    [
      carrinho,
      totalValor,
      tipoPedido,
      comandaParaLiquidar,
      toast,
      carregarComandas,
      atualizarEstadoFilaOffline,
    ]
  );

  // Abertura ou Adição de Itens a um Orçamento / Reserva de Equipamento
  async function handleConfirmarAberturaComanda() {
    if (carrinho.length === 0) return;
    setAProcessar(true);

    if (comandaParaAdicionarItens) {
      try {
        const res = await fetch(`/api/comandas/${comandaParaAdicionarItens.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'adicionar_itens',
            itens: carrinho.map((i) => ({
              produtoId: i.id,
              quantidade: i.quantidade,
              numeroSerieImei: i.numeroSerieImei,
              notas: i.notas,
            })),
          }),
        });

        const data = await res.json();
        setAProcessar(false);

        if (!res.ok || !data.ok) {
          toast.error(data.error || 'Erro ao adicionar artigos à reserva.');
          return;
        }

        setTodosProdutos((prev) =>
          prev.map((prod) => {
            const noCarrinho = carrinho.find((c) => c.id === prod.id);
            if (noCarrinho) {
              return {
                ...prod,
                stockActual: Math.max(0, prod.stockActual - noCarrinho.quantidade),
              };
            }
            return prod;
          })
        );

        toast.success(
          `Equipamentos adicionados à Reserva #${comandaParaAdicionarItens.numero}!`,
          'Reserva Actualizada'
        );
        limparCarrinho();
        setAbrirComandaModalAberto(false);
        setAbaAtiva('comandas');
        carregarComandas();
        return;
      } catch {
        setAProcessar(false);
        toast.error('Erro de rede ao adicionar artigos à reserva.');
        return;
      }
    }

    const reservaPayload = {
      numeroMesa: mesaInput.trim() || null,
      nomeCliente: clienteInput.trim() || null,
      observacoes: observacoesComandaInput.trim() || null,
      itens: carrinho.map((i) => ({
        produtoId: i.id,
        quantidade: i.quantidade,
        numeroSerieImei: i.numeroSerieImei,
        notas: i.notas,
      })),
    };

    if (!navigator.onLine) {
      await enqueueOfflineMutation(
        'CREATE_RESERVA',
        reservaPayload,
        `Reserva/Orçamento (${clienteInput || mesaInput || 'Cliente Balcão'} - ${totalValor.toFixed(2)} MT)`
      );
      await decrementOfflineProductStock(
        carrinho.map((c) => ({ produtoId: c.id, quantidade: c.quantidade }))
      );
      await atualizarEstadoFilaOffline();
      setAProcessar(false);
      limparCarrinho();
      setMesaInput('');
      setClienteInput('');
      setObservacoesComandaInput('');
      setAbrirComandaModalAberto(false);
      toast.warning(
        'Reserva gravada offline no IndexedDB! Será sincronizada automaticamente quando a rede voltar.',
        'Reserva Offline'
      );
      return;
    }

    try {
      const res = await fetch('/api/comandas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reservaPayload),
      });

      const data = await res.json();
      setAProcessar(false);

      if (!res.ok || !data.ok) {
        toast.error(data.error || 'Erro ao criar reserva/orçamento.');
        return;
      }

      setTodosProdutos((prev) =>
        prev.map((prod) => {
          const noCarrinho = carrinho.find((c) => c.id === prod.id);
          if (noCarrinho) {
            return {
              ...prod,
              stockActual: Math.max(0, prod.stockActual - noCarrinho.quantidade),
            };
          }
          return prod;
        })
      );

      const identificador = clienteInput
        ? `Cliente ${clienteInput}`
        : mesaInput
        ? `Ref ${mesaInput}`
        : `Reserva #${data.comanda.numero}`;

      toast.success(
        `${identificador} registada! Stock bloqueado e reservado com sucesso.`,
        'Reserva / Orçamento Criado'
      );

      limparCarrinho();
      setMesaInput('');
      setClienteInput('');
      setObservacoesComandaInput('');
      setAbrirComandaModalAberto(false);
      setAbaAtiva('comandas');
      carregarComandas();
    } catch {
      setAProcessar(false);
      toast.error('Erro de conexão ao criar reserva.');
    }
  }

  async function handleCancelarComanda(comanda: Comanda) {
    const confirmou = window.confirm(
      `Deseja cancelar a Reserva/Orçamento #${comanda.numero} (${comanda.nomeCliente || comanda.numeroMesa || 'Balcão'})? Os equipamentos serão devolvidos imediatamente ao stock.`
    );
    if (!confirmou) return;

    try {
      const res = await fetch(`/api/comandas/${comanda.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancelar',
          motivo: 'Reserva cancelada pelo operador no PDV',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'Erro ao cancelar reserva.');
        return;
      }

      toast.success(
        `Reserva #${comanda.numero} cancelada! Equipamentos devolvidos ao inventário.`,
        'Reserva Cancelada'
      );
      carregarComandas();
      carregarCatalogo();
    } catch {
      toast.error('Erro ao cancelar reserva.');
    }
  }

  function resetarParaNovaVenda() {
    setCarrinho([]);
    setComandaParaLiquidar(null);
    setComandaParaAdicionarItens(null);
    setMensagemErro('');
    setReciboModalAberto(false);
    setReciboData(null);
    setPesquisa('');
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 100);
  }

  const renderComanda = (isDrawer = false) => (
    <div className={`flex flex-col h-full space-y-4 ${isDrawer ? 'p-5 sm:p-6' : 'p-6'}`}>
      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-black/5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold tracking-tight text-zinc-900">
              Carrinho / Pedido
            </h3>
            {comandaParaAdicionarItens && (
              <span className="rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black px-2 py-0.5">
                +RES #{comandaParaAdicionarItens.numero}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-600">
            {totalArtigos}{' '}
            {totalArtigos === 1 ? 'equipamento selecionado' : 'equipamentos selecionados'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {carrinho.length > 0 && (
            <button
              type="button"
              onClick={limparCarrinho}
              className="text-xs font-semibold text-zinc-400 hover:text-rose-600 transition cursor-pointer"
            >
              Limpar
            </button>
          )}
          {isDrawer && (
            <button
              type="button"
              onClick={() => setCarrinhoDrawerAberto(false)}
              className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 transition cursor-pointer"
            >
              <CloseIcon size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Banner se estiver adicionando itens a uma reserva existente */}
      {comandaParaAdicionarItens && (
        <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex justify-between items-center">
          <div>
            <span className="font-bold">A Adicionar à Reserva:</span> #
            {comandaParaAdicionarItens.numero}
            {comandaParaAdicionarItens.nomeCliente
              ? ` (${comandaParaAdicionarItens.nomeCliente})`
              : ''}
          </div>
          <button
            type="button"
            onClick={() => setComandaParaAdicionarItens(null)}
            className="text-indigo-600 hover:text-indigo-900 font-bold underline text-[11px]"
          >
            Sair
          </button>
        </div>
      )}

      {/* Order Mode Switcher */}
      <div className="p-1 rounded-full bg-[#F4F5F7] border border-black/5 flex gap-1">
        {(['Venda Balcão', 'Encomenda', 'Corporativo'] as OrderType[]).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setTipoPedido(mode)}
            className={`flex-1 py-1.5 px-2 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              tipoPedido === mode
                ? 'bg-black text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* Cart Items List */}
      <div className="flex-1 space-y-3 max-h-[360px] xl:max-h-[400px] overflow-y-auto pr-1 scrollbar-none">
        {carrinho.length === 0 ? (
          <div className="py-10 text-center text-zinc-400">
            <div className="w-12 h-12 rounded-full bg-[#F4F5F7] flex items-center justify-center mx-auto mb-3 text-zinc-400">
              <QrCodeIcon size={22} />
            </div>
            <p className="text-xs font-semibold text-zinc-600">Carrinho vazio</p>
            <p className="text-[11px] text-zinc-400 mt-1 max-w-[220px] mx-auto">
              Bipe o QR Code / Código de Barras pela câmara ou clique num equipamento do catálogo.
            </p>
          </div>
        ) : (
          carrinho.map((item) => {
            const itemSubtotal = Number(item.precoVenda) * item.quantidade;
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-[#F8F9FA] border border-black/5 space-y-2 hover:border-black/10 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold bg-zinc-200/80 text-zinc-800 px-1.5 py-0.5 rounded">
                        {item.codigo}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                        Garantia: {item.garantiaMeses ?? 12}m
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-zinc-900 truncate mt-1">{item.nome}</h4>
                    <p className="text-[11px] text-zinc-500 font-medium">
                      {Number(item.precoVenda).toFixed(2)} MT / un
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removerDoCarrinho(item.id)}
                    className="text-zinc-400 hover:text-rose-600 transition p-1 cursor-pointer"
                    title="Remover"
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  {/* Stepper */}
                  <div className="flex items-center gap-1 bg-white rounded-full p-0.5 border border-black/5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (item.quantidade <= 1) {
                          removerDoCarrinho(item.id);
                        } else {
                          alterarQuantidade(item.id, item.quantidade - 1);
                        }
                      }}
                      className="w-5 h-5 rounded-full text-zinc-700 flex items-center justify-center hover:bg-black hover:text-white transition text-[10px] font-bold cursor-pointer"
                    >
                      <MinusIcon size={10} />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-zinc-900">
                      {item.quantidade}
                    </span>
                    <button
                      type="button"
                      disabled={item.quantidade >= item.stockActual}
                      onClick={() => alterarQuantidade(item.id, item.quantidade + 1)}
                      className="w-5 h-5 rounded-full text-zinc-700 flex items-center justify-center hover:bg-black hover:text-white disabled:opacity-30 transition text-[10px] font-bold cursor-pointer"
                    >
                      <PlusIcon size={10} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleImei(item.id)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition cursor-pointer ${
                        item.numeroSerieImei
                          ? 'bg-indigo-100 text-indigo-900'
                          : item.exigeSerieImei
                          ? 'bg-rose-100 text-rose-800 animate-pulse'
                          : 'bg-zinc-200/70 text-zinc-700 hover:bg-zinc-300'
                      }`}
                    >
                      {item.numeroSerieImei
                        ? 'IMEI/SN ✓'
                        : item.exigeSerieImei
                        ? '* IMEI Obrig.'
                        : '+ IMEI/SN'}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleNotas(item.id)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition cursor-pointer ${
                        item.notas
                          ? 'bg-amber-100 text-amber-900'
                          : 'text-zinc-400 hover:text-zinc-700'
                      }`}
                    >
                      {item.notas ? 'Obs ✓' : '+ Obs'}
                    </button>

                    <span className="text-xs font-black text-zinc-900">
                      {itemSubtotal.toFixed(2)} MT
                    </span>
                  </div>
                </div>

                {/* IMEI / Serial Number Input with Camera Scanner */}
                {(item.mostrandoImei || item.exigeSerieImei) && (
                  <div className="pt-1 flex gap-1.5">
                    <input
                      type="text"
                      value={item.numeroSerieImei ?? ''}
                      onChange={(e) => atualizarImei(item.id, e.target.value)}
                      placeholder="IMEI ou Nº de Série da caixa..."
                      className="flex-1 text-xs font-mono rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-zinc-900 outline-none focus:ring-1 focus:ring-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={() => setProdutoIdParaScanImei(item.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
                      title="Ler código de barras do IMEI/Série com a câmara"
                    >
                      <BarcodeIcon size={13} />
                      <span>Bipar</span>
                    </button>
                  </div>
                )}

                {/* Note Input */}
                {item.mostrandoNotas && (
                  <div className="pt-1">
                    <input
                      type="text"
                      value={item.notas ?? ''}
                      onChange={(e) => atualizarNota(item.id, e.target.value)}
                      placeholder="Ex: Cor preta, testado no balcão..."
                      className="w-full text-xs rounded-xl border border-black/10 bg-white px-3 py-1.5 text-zinc-900 outline-none focus:ring-1 focus:ring-black"
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Financial Summary */}
      <div className="pt-3 border-t border-black/5 space-y-1.5">
        <div className="flex justify-between text-xs text-zinc-600">
          <span>Equipamentos / Artigos</span>
          <span className="font-semibold text-zinc-900">{totalArtigos} unid.</span>
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>Modalidade</span>
          <span className="font-semibold text-zinc-900">{tipoPedido}</span>
        </div>

        <div className="flex justify-between items-baseline pt-2">
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-600">
            Total a Pagar
          </span>
          <span className="text-2xl font-black text-zinc-900 tracking-tight">
            {totalValor.toFixed(2)} <span className="text-xs font-bold">MT</span>
          </span>
        </div>
      </div>

      {/* Dual Action Buttons: Finalizar Venda com Garantia OU Guardar Orçamento/Reserva */}
      <div className="space-y-2 pt-1">
        {comandaParaAdicionarItens ? (
          <button
            type="button"
            disabled={carrinho.length === 0 || aProcessar}
            onClick={() => handleConfirmarAberturaComanda()}
            className="w-full py-3.5 rounded-2xl bg-indigo-600 text-white hover:bg-indigo-700 active:scale-[0.98] font-bold text-sm tracking-wide shadow-md transition disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>Confirmar Novos Artigos</span>
            <span className="text-xs opacity-75 font-normal">
              (Reserva #{comandaParaAdicionarItens.numero})
            </span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={carrinho.length === 0 || aProcessar}
              onClick={() => {
                if (isDrawer) setCarrinhoDrawerAberto(false);
                setComandaParaLiquidar(null);
                abrirCheckout();
              }}
              className="w-full py-3.5 rounded-2xl bg-black text-white hover:opacity-90 active:scale-[0.98] font-bold text-sm tracking-wide shadow-md transition disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Finalizar Venda & Garantia</span>
              <span className="text-xs opacity-60 font-normal">[F4]</span>
            </button>

            <button
              type="button"
              disabled={carrinho.length === 0 || aProcessar}
              onClick={() => {
                if (isDrawer) setCarrinhoDrawerAberto(false);
                setAbrirComandaModalAberto(true);
              }}
              className="w-full py-2.5 rounded-2xl border-2 border-slate-900 bg-white text-slate-900 hover:bg-slate-50 active:scale-[0.98] font-bold text-xs tracking-wide transition disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
            >
              <TableIcon size={15} />
              <span>Reservar Equipamento / Orçamento</span>
              <span className="text-xs opacity-50 font-normal">[F2]</span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative pb-24 xl:pb-0 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* ========================================================================= */}
        {/* COLUNA CENTRAL: ABAS (CATÁLOGO DE ELETRÓNICOS vs ORÇAMENTOS/RESERVAS)     */}
        {/* ========================================================================= */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Top Header / Offline Sync Status & Quick Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold shadow-2xs ${
                  isOnline
                    ? 'bg-white border-black/5 text-zinc-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                {isOnline ? (
                  <WifiIcon size={14} className="text-emerald-600" />
                ) : (
                  <WifiOffIcon size={14} className="text-amber-600" />
                )}
                <span>{isOnline ? 'Terminal Online' : 'Modo Offline-First (IndexedDB)'}</span>
              </span>

              {filaOffline.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilaModalAberto(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 text-white px-3 py-1.5 text-xs font-black shadow-xs hover:bg-amber-600 transition cursor-pointer"
                >
                  <RefreshIcon size={13} className={aSincronizar ? 'animate-spin' : ''} />
                  <span>
                    {filaOffline.length} Pendente{filaOffline.length > 1 ? 's' : ''} (Sincronizar)
                  </span>
                </button>
              )}

              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 bg-white border border-black/5 px-3 py-1.5 rounded-full shadow-2xs">
                <ClockIcon size={13} className="text-zinc-500" />
                <span>{horaAtual || '00:00:00'} (Maputo)</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setGarantiaQueryInicial('');
                  setGarantiaModalAberto(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-3.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition shadow-2xs cursor-pointer"
              >
                <ShieldIcon size={13} className="text-emerald-700" />
                <span>Verificar Garantia / IMEI</span>
              </button>

              <button
                type="button"
                onClick={() => setQuebraModalAberto(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:text-black hover:bg-black/5 transition shadow-2xs cursor-pointer"
              >
                <AlertTriangleIcon size={13} className="text-amber-500" />
                <span>Avaria / RMA</span>
              </button>

              <button
                type="button"
                onClick={() => setContagemModalAberto(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:text-black hover:bg-black/5 transition shadow-2xs cursor-pointer"
              >
                <span>Contagem Cega</span>
              </button>

              <Link
                href="/app/vendas/historico"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:text-black hover:bg-black/5 transition shadow-2xs"
              >
                <HistoryIcon size={13} />
                <span>Histórico</span>
              </Link>
            </div>
          </div>

          {/* MAIN TAB SWITCHER: CATÁLOGO vs ORÇAMENTOS & RESERVAS ABERTAS */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2 bg-slate-200/70 p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => setAbaAtiva('catalogo')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  abaAtiva === 'catalogo'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CpuIcon size={14} />
                <span>Catálogo de Eletrónicos</span>
              </button>

              <button
                type="button"
                onClick={() => setAbaAtiva('comandas')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  abaAtiva === 'comandas'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TableIcon size={14} />
                <span>Orçamentos & Reservas</span>
                {comandasAbertas.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      abaAtiva === 'comandas'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {comandasAbertas.length}
                  </span>
                )}
              </button>
            </div>

            {abaAtiva === 'comandas' && (
              <button
                type="button"
                onClick={carregarComandas}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
              >
                <RefreshIcon size={13} className={aCarregarComandas ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            )}
          </div>

          {/* ===================================================================== */}
          {/* CONTEÚDO DA ABA 1: CATÁLOGO DE ELETRÓNICOS & LEITOR QR                */}
          {/* ===================================================================== */}
          {abaAtiva === 'catalogo' && (
            <div className="space-y-6">
              {/* Search Bar + Prominent Camera QR/Barcode Scanner Button */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <SearchIcon
                    size={16}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={pesquisa}
                    onChange={(e) => setPesquisa(e.target.value)}
                    placeholder="Pesquisar por marca, modelo, nome, SKU ou código de barras EAN..."
                    className="w-full rounded-2xl border border-black/5 bg-white py-3 pl-11 pr-10 text-xs sm:text-sm text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-black focus:ring-1 focus:ring-black"
                  />
                  {pesquisa && (
                    <button
                      type="button"
                      onClick={() => setPesquisa('')}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-1"
                    >
                      <CloseIcon size={14} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setScannerCatalogoAberto(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-slate-800 active:scale-98 transition cursor-pointer shrink-0"
                >
                  <QrCodeIcon size={18} className="text-emerald-400" />
                  <span>Ler QR Code / Código de Barras [F8]</span>
                </button>
              </div>

              {/* Category Pills Bar */}
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setCategoriaAtiva(null)}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-all duration-150 shrink-0 cursor-pointer ${
                    categoriaAtiva === null
                      ? 'bg-black text-white shadow-sm'
                      : 'bg-white text-zinc-600 border border-black/5 hover:text-zinc-900 hover:bg-black/5'
                  }`}
                >
                  Todos os Equipamentos
                </button>

                {aCarregarCategorias ? (
                  <div className="flex gap-2">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-8 w-20 rounded-full bg-zinc-200 animate-pulse shrink-0"
                      />
                    ))}
                  </div>
                ) : (
                  categorias.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoriaAtiva(cat.id)}
                      className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-all duration-150 shrink-0 cursor-pointer ${
                        categoriaAtiva === cat.id
                          ? 'bg-black text-white shadow-sm'
                          : 'bg-white text-zinc-600 border border-black/5 hover:text-zinc-900 hover:bg-black/5'
                      }`}
                    >
                      {cat.nome}
                    </button>
                  ))
                )}
              </div>

              {/* Section Title */}
              <div className="flex items-center justify-between pt-1">
                <h2 className="text-xl font-bold tracking-tight text-zinc-900">
                  Equipamentos & Acessórios Disponíveis
                </h2>
                <span className="text-xs font-semibold text-zinc-600">
                  {produtos.length} {produtos.length === 1 ? 'equipamento' : 'equipamentos'}
                </span>
              </div>

              {/* Error Notification */}
              {mensagemErro && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex justify-between items-center">
                  <span>{mensagemErro}</span>
                  <button type="button" onClick={() => setMensagemErro('')} className="p-1">
                    <CloseIcon size={14} />
                  </button>
                </div>
              )}

              {/* Product Cards Grid */}
              {aCarregarProdutos ? (
                <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="rounded-3xl border border-black/5 bg-white p-5 space-y-4 animate-pulse"
                    >
                      <div className="h-24 rounded-2xl bg-zinc-100" />
                      <div className="h-4 w-3/4 bg-zinc-200 rounded-md" />
                      <div className="h-4 w-1/3 bg-zinc-200 rounded-md" />
                    </div>
                  ))}
                </div>
              ) : produtos.length === 0 ? (
                <div className="rounded-3xl border border-black/5 bg-white p-12 text-center">
                  <div className="w-12 h-12 rounded-full bg-[#F4F5F7] text-zinc-400 flex items-center justify-center mx-auto mb-3">
                    <SearchIcon size={22} />
                  </div>
                  <h3 className="text-base font-bold text-zinc-900">
                    Nenhum equipamento encontrado
                  </h3>
                  <p className="text-xs text-zinc-600 mt-1 max-w-sm mx-auto">
                    {pesquisa
                      ? `Não foram encontrados equipamentos com "${pesquisa}".`
                      : 'Não existem artigos activos registados nesta categoria.'}
                  </p>
                  {(pesquisa || categoriaAtiva !== null) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPesquisa('');
                        setCategoriaAtiva(null);
                      }}
                      className="mt-4 px-4 py-2 rounded-full border border-black/10 text-xs font-semibold hover:bg-black/5 transition"
                    >
                      Limpar Filtros
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                  {produtos.map((produto) => {
                    const noCarrinho = carrinho.find((item) => item.id === produto.id);
                    const qtdNoCarrinho = noCarrinho?.quantidade ?? 0;
                    const esgotado = produto.stockActual <= 0;
                    const limiteAtingido = qtdNoCarrinho >= produto.stockActual;

                    return (
                      <div
                        key={produto.id}
                        className={`group rounded-3xl border p-4 sm:p-5 transition-all duration-200 flex flex-col justify-between select-none ${
                          esgotado
                            ? 'border-black/5 bg-zinc-100/60 opacity-50 cursor-not-allowed'
                            : noCarrinho
                            ? 'border-black/20 bg-white shadow-md ring-1 ring-black/10'
                            : 'border-black/5 bg-white hover:shadow-lg hover:border-black/10'
                        }`}
                      >
                        {/* Top Header: Brand/Category & QR Label Button */}
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="inline-flex items-center rounded-lg bg-[#F4F5F7] px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-700">
                                {produto.codigo}
                              </span>
                              {produto.marca && (
                                <span className="inline-flex items-center rounded-lg bg-slate-900 text-white px-2 py-0.5 text-[10px] font-bold">
                                  {produto.marca}
                                </span>
                              )}
                              {produto.exigeSerieImei && (
                                <span className="inline-flex items-center rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 px-1.5 py-0.5 text-[9px] font-black">
                                  IMEI/SN
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProdutoParaEtiquetaQr(produto);
                              }}
                              className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition cursor-pointer"
                              title="Gerar / Imprimir Etiqueta QR Code"
                            >
                              <QrCodeIcon size={15} />
                            </button>
                          </div>

                          {/* Product Title & Price */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-zinc-900 leading-tight">
                                {produto.nome}
                              </h3>
                              {(produto.modelo || produto.especificacoes) && (
                                <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-1">
                                  {[produto.modelo, produto.especificacoes]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </p>
                              )}
                            </div>
                            <span className="text-xs font-black text-emerald-800 shrink-0">
                              {Number(produto.precoVenda).toFixed(2)} MT
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md">
                              <ShieldIcon size={11} />
                              <span>
                                Garantia: {produto.garantiaMeses ?? 12} meses
                              </span>
                            </span>
                            {esgotado ? (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                                Esgotado
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-zinc-600">
                                Stock: {produto.stockActual} unid.
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Action / Stepper */}
                        <div className="mt-4 pt-3 border-t border-black/5 flex items-center justify-between gap-2">
                          {noCarrinho ? (
                            <div className="flex items-center justify-between w-full">
                              <div className="flex items-center gap-1 bg-[#F4F5F7] rounded-full p-1 border border-black/5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (noCarrinho.quantidade <= 1) {
                                      removerDoCarrinho(produto.id);
                                    } else {
                                      alterarQuantidade(produto.id, noCarrinho.quantidade - 1);
                                    }
                                  }}
                                  className="w-6 h-6 rounded-full bg-white text-zinc-900 flex items-center justify-center hover:bg-black hover:text-white transition text-xs font-bold cursor-pointer"
                                >
                                  <MinusIcon size={12} />
                                </button>
                                <span className="w-6 text-center text-xs font-bold text-zinc-900">
                                  {noCarrinho.quantidade}
                                </span>
                                <button
                                  type="button"
                                  disabled={limiteAtingido}
                                  onClick={() =>
                                    alterarQuantidade(produto.id, noCarrinho.quantidade + 1)
                                  }
                                  className="w-6 h-6 rounded-full bg-white text-zinc-900 flex items-center justify-center hover:bg-black hover:text-white disabled:opacity-30 transition text-xs font-bold cursor-pointer"
                                >
                                  <PlusIcon size={12} />
                                </button>
                              </div>

                              <span className="text-xs font-semibold text-zinc-500">
                                No Carrinho
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={esgotado}
                              onClick={() => adicionarAoCarrinho(produto)}
                              className="w-full py-2 px-3 rounded-full bg-black text-white hover:opacity-90 font-semibold text-xs tracking-wide transition shadow-xs disabled:opacity-40 cursor-pointer"
                            >
                              {esgotado ? 'Indisponível' : 'Adicionar ao Pedido'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================================================================== */}
          {/* CONTEÚDO DA ABA 2: ORÇAMENTOS & RESERVAS DE EQUIPAMENTOS              */}
          {/* ===================================================================== */}
          {abaAtiva === 'comandas' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-3xl bg-white border border-slate-200 shadow-xs">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Orçamentos & Reservas de Equipamentos
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Aparelhos reservados para clientes com stock bloqueado aguardando confirmação de pagamento.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold text-slate-700">
                  <div className="text-left sm:text-right">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                      Total Reservado em Aberto
                    </span>
                    <span className="text-xl font-black text-emerald-800">
                      {comandasAbertas.reduce((acc, c) => acc + c.total, 0).toFixed(2)} MT
                    </span>
                  </div>
                </div>
              </div>

              {aCarregarComandas ? (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3 animate-pulse"
                    >
                      <div className="h-6 w-1/3 bg-slate-200 rounded-md" />
                      <div className="h-16 bg-slate-100 rounded-xl" />
                      <div className="h-8 bg-slate-200 rounded-xl" />
                    </div>
                  ))}
                </div>
              ) : comandasAbertas.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
                  <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <TableIcon size={24} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Nenhuma reserva ou orçamento em aberto
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Adicione equipamentos ao carrinho e clique em &quot;Reservar Equipamento / Orçamento&quot; para bloquear o stock para um cliente.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAbaAtiva('catalogo')}
                    className="mt-4 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
                  >
                    Voltar ao Catálogo
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
                  {comandasAbertas.map((comanda) => (
                    <div
                      key={comanda.id}
                      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-xl bg-slate-900 text-white px-2.5 py-1 text-xs font-black">
                              <TableIcon size={12} />
                              RES #{comanda.numero}
                            </span>
                            {comanda.numeroMesa && (
                              <span className="text-xs font-bold text-slate-600">
                                Contacto/Ref: {comanda.numeroMesa}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-900 font-bold mt-1.5">
                            Cliente: {comanda.nomeCliente || 'Cliente Balcão'}
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="inline-block rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-bold">
                            {getRelativeTimeMaputo(comanda.criadoEm)}
                          </span>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {formatTimeMaputo(comanda.criadoEm)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-xs">
                        {comanda.itens.map((it) => (
                          <div
                            key={it.id}
                            className="flex justify-between items-baseline py-1 border-b border-slate-50 text-slate-700"
                          >
                            <div>
                              <span className="font-medium text-slate-800">
                                <span className="font-bold text-slate-900">{it.quantidade}x</span>{' '}
                                {it.nome}
                              </span>
                              {it.numeroSerieImei && (
                                <span className="block font-mono text-[10px] text-indigo-700">
                                  IMEI/SN: {it.numeroSerieImei}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-slate-900 shrink-0">
                              {it.subtotal.toFixed(2)} MT
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex justify-between items-baseline">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Total da Reserva:
                        </span>
                        <span className="text-2xl font-black text-emerald-800 tracking-tight">
                          {comanda.total.toFixed(2)} MT
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setComandaParaLiquidar(comanda);
                            setCheckoutModalAberto(true);
                          }}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs tracking-wide shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircleIcon size={14} />
                          <span>Confirmar Pagamento & Garantia</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setComandaParaAdicionarItens(comanda);
                            setAbaAtiva('catalogo');
                            toast.info(
                              `Modo de adição ativo para Reserva #${comanda.numero}. Selecione os equipamentos no catálogo.`
                            );
                          }}
                          className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <PlusIcon size={13} />
                          <span>+ Artigos</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCancelarComanda(comanda)}
                          className="py-2.5 px-2.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Cancelar Reserva e Devolver Stock"
                        >
                          <TrashIcon size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* COLUNA LATERAL: CARRINHO DESKTOP (STICKY)                                 */}
        {/* ========================================================================= */}
        <div className="hidden xl:block w-96 shrink-0">
          <div className="sticky top-20 rounded-3xl bg-white border border-black/5 shadow-sm transition-colors duration-200">
            {renderComanda(false)}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BARRA FLUTUANTE INFERIOR (MOBILE / TABLET < 1280px)                       */}
      {/* ========================================================================= */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 border-t border-black/10 p-3 sm:p-4 backdrop-blur-md shadow-2xl xl:hidden flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setCarrinhoDrawerAberto(true)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-black text-white font-bold text-sm shadow-xs">
            {totalArtigos}
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              Carrinho ({tipoPedido})
            </span>
            <span className="block text-base font-black text-zinc-900 truncate">
              {totalValor.toFixed(2)} MT
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setScannerCatalogoAberto(true)}
          className="p-3 rounded-full bg-slate-100 text-slate-900 border border-slate-300 shrink-0 cursor-pointer"
          title="Ler QR Code / Código de Barras"
        >
          <QrCodeIcon size={18} />
        </button>

        <button
          type="button"
          disabled={carrinho.length === 0}
          onClick={abrirCheckout}
          className="px-5 py-3 rounded-full bg-black text-white font-bold text-xs tracking-wide shadow-md disabled:opacity-40 shrink-0 cursor-pointer hover:opacity-90 active:scale-95 transition"
        >
          Finalizar
        </button>
      </div>

      {/* ========================================================================= */}
      {/* DRAWER DO CARRINHO (MOBILE / TABLET)                                      */}
      {/* ========================================================================= */}
      {carrinhoDrawerAberto && (
        <div className="fixed inset-0 z-50 xl:hidden flex animate-in fade-in duration-150">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setCarrinhoDrawerAberto(false)}
          />
          <div className="relative ml-auto flex w-full max-w-md flex-1 flex-col bg-white shadow-2xl animate-in slide-in-from-right duration-200 h-full overflow-hidden">
            {renderComanda(true)}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CRIAR NOVA RESERVA / ORÇAMENTO DE EQUIPAMENTO                      */}
      {/* ========================================================================= */}
      {abrirComandaModalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
                  <TableIcon size={18} />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                    Reservar Equipamento / Orçamento
                  </h3>
                  <p className="text-xs text-slate-500">
                    Bloqueia o stock até ao pagamento pelo cliente
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAbrirComandaModalAberto(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-700 transition"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nome do Cliente / Empresa
                </label>
                <input
                  type="text"
                  value={clienteInput}
                  onChange={(e) => setClienteInput(e.target.value)}
                  placeholder="Ex: Eng. Mateus, Empresa X..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                  autoFocus
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Contacto (Telefone / WhatsApp) ou Referência
                </label>
                <input
                  type="text"
                  value={mesaInput}
                  onChange={(e) => setMesaInput(e.target.value)}
                  placeholder="Ex: +258 84 123 4567 ou Proforma #08..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Condições / Observações da Reserva (Opcional)
                </label>
                <input
                  type="text"
                  value={observacoesComandaInput}
                  onChange={(e) => setObservacoesComandaInput(e.target.value)}
                  placeholder="Ex: Cliente vem levantar às 16h, deixou sinal..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed">
                <span className="font-bold">Bloqueio de Inventário:</span> Ao confirmar, o stock de{' '}
                <span className="font-bold">{totalArtigos} equipamento(s)</span> no valor de{' '}
                <span className="font-bold">{totalValor.toFixed(2)} MT</span> será imediatamente reservado.
              </div>
            </div>

            <div className="pt-2 flex gap-2.5">
              <button
                type="button"
                onClick={() => setAbrirComandaModalAberto(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={aProcessar}
                onClick={handleConfirmarAberturaComanda}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white shadow-md transition disabled:opacity-50"
              >
                Confirmar Reserva
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: FILA DE SINCRONIZAÇÃO OFFLINE (INDEXEDDB)                          */}
      {/* ========================================================================= */}
      {filaModalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Fila de Sincronização Offline (IndexedDB)
                </h3>
                <p className="text-xs text-slate-500">
                  Operações gravadas localmente que serão enviadas automaticamente ao servidor
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilaModalAberto(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2">
              {filaOffline.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Todas as operações já estão sincronizadas!
                </p>
              ) : (
                filaOffline.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono text-[10px] font-bold text-slate-500">
                        {item.id}
                      </span>
                      <p className="font-bold text-slate-900">{item.summary}</p>
                      <p className="text-[10px] text-slate-500">
                        Gravado em {formatDateTimeMaputo(item.criadoEm)}
                      </p>
                      {item.ultimoErro && (
                        <p className="text-[10px] text-rose-600 font-semibold mt-0.5">
                          Último aviso: {item.ultimoErro}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10px] font-bold shrink-0">
                      Aguardando Rede
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFilaModalAberto(false)}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={!isOnline || aSincronizar || filaOffline.length === 0}
                onClick={() => executarSincronizacaoOffline(false)}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-5 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
              >
                <RefreshIcon size={13} className={aSincronizar ? 'animate-spin' : ''} />
                <span>{aSincronizar ? 'A Sincronizar...' : 'Sincronizar Agora'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAIS: SCANNER QR/BARCODE, GARANTIA, ETIQUETAS, CHECKOUT, RECIBO         */}
      {/* ========================================================================= */}
      <QrBarcodeScannerModal
        isOpen={scannerCatalogoAberto}
        continuous={true}
        title="Leitor de QR Code, EAN-13 & Verificador de Garantia"
        subtitle="Bipe etiquetas da loja, códigos de barras de fábrica ou o QR Code de um recibo"
        quickOptions={todosProdutos
          .filter((p) => p.stockActual > 0)
          .map((p) => ({
            code: p.codigo,
            label: p.nome,
            sublabel: `${Number(p.precoVenda).toFixed(0)} MT`,
          }))}
        onScan={handlePosCameraScan}
        onClose={() => setScannerCatalogoAberto(false)}
      />

      <QrBarcodeScannerModal
        isOpen={produtoIdParaScanImei !== null}
        continuous={false}
        title="Ler IMEI / Número de Série da Caixa"
        subtitle="Aponte a câmara para o código de barras do IMEI ou Serial Number na embalagem do aparelho"
        onScan={(imeiLido) => {
          if (produtoIdParaScanImei !== null) {
            atualizarImei(produtoIdParaScanImei, imeiLido);
            toast.success(`IMEI / Nº de Série registado: ${imeiLido}`);
          }
          setProdutoIdParaScanImei(null);
        }}
        onClose={() => setProdutoIdParaScanImei(null)}
      />

      <WarrantyCheckerModal
        isOpen={garantiaModalAberto}
        initialQuery={garantiaQueryInicial}
        onClose={() => setGarantiaModalAberto(false)}
      />

      <ProductQrLabelModal
        product={produtoParaEtiquetaQr}
        isOpen={produtoParaEtiquetaQr !== null}
        onClose={() => setProdutoParaEtiquetaQr(null)}
      />

      <CheckoutModal
        isOpen={checkoutModalAberto}
        total={comandaParaLiquidar ? comandaParaLiquidar.total : totalValor}
        quantidadeItens={
          comandaParaLiquidar
            ? comandaParaLiquidar.itens.reduce((acc, i) => acc + i.quantidade, 0)
            : totalArtigos
        }
        defaultClienteNome={comandaParaLiquidar?.nomeCliente ?? ''}
        defaultClienteContacto={comandaParaLiquidar?.numeroMesa ?? ''}
        isProcessing={aProcessar}
        onClose={() => {
          setCheckoutModalAberto(false);
          setComandaParaLiquidar(null);
        }}
        onConfirm={handleConfirmarVenda}
      />

      {reciboData && (
        <ReceiptModal
          receipt={reciboData}
          isOpen={reciboModalAberto}
          onClose={() => setReciboModalAberto(false)}
          onNewSale={resetarParaNovaVenda}
        />
      )}

      <KitchenWasteModal
        isOpen={quebraModalAberto}
        onClose={() => setQuebraModalAberto(false)}
        onSuccess={carregarCatalogo}
      />

      <BlindCountModal
        isOpen={contagemModalAberto}
        onClose={() => setContagemModalAberto(false)}
      />
    </div>
  );
}
