'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  CameraIcon,
  CloseIcon,
  QrCodeIcon,
  BarcodeIcon,
  CheckCircleIcon,
  RefreshIcon,
} from '@/src/components/ui/icons';

export interface QuickScanOption {
  code: string;
  label: string;
  sublabel?: string;
}

export interface QrBarcodeScannerModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  continuous?: boolean;
  quickOptions?: QuickScanOption[];
  onScan: (code: string) => void;
  onClose: () => void;
}

function playScannerBeep() {
  if (typeof window === 'undefined') return;
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(70);
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1350, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // ignore audio restrictions
  }
}

export function QrBarcodeScannerModal({
  isOpen,
  title = 'Leitor de QR Code & Código de Barras',
  subtitle = 'Aponte a câmara do celular para o QR Code da etiqueta, código EAN ou IMEI da caixa',
  continuous = false,
  quickOptions = [],
  onScan,
  onClose,
}: QrBarcodeScannerModalProps) {
  if (!isOpen) return null;
  return (
    <ScannerDialog
      title={title}
      subtitle={subtitle}
      continuous={continuous}
      quickOptions={quickOptions}
      onScan={onScan}
      onClose={onClose}
    />
  );
}

function ScannerDialog({
  title,
  subtitle,
  continuous = false,
  quickOptions = [],
  onScan,
  onClose,
}: Omit<QrBarcodeScannerModalProps, 'isOpen'>) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [modoContinuo, setModoContinuo] = useState<boolean>(continuous);
  const [cameraAtiva, setCameraAtiva] = useState<boolean>(false);
  const [cameraErro, setCameraErro] = useState<string>('');
  const [codigoManual, setCodigoManual] = useState<string>('');
  const [ultimoLido, setUltimoLido] = useState<string>('');
  const [contadorLeituras, setContadorLeituras] = useState<number>(0);
  const [suportaDetectorNativo, setSuportaDetectorNativo] = useState<boolean>(true);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraAtiva(false);
  }, []);

  const handleDecodedCode = useCallback(
    (rawCode: string) => {
      const cleaned = rawCode.trim().replace(/^TECHSTORE:SKU:/i, '');
      if (!cleaned) return;

      const now = Date.now();
      if (
        lastScannedRef.current.code === cleaned &&
        now - lastScannedRef.current.time < 1600
      ) {
        return;
      }

      lastScannedRef.current = { code: cleaned, time: now };
      playScannerBeep();
      setUltimoLido(cleaned);
      setContadorLeituras((c) => c + 1);
      onScan(cleaned);

      if (!modoContinuo) {
        stopCamera();
        onClose();
      }
    },
    [modoContinuo, onClose, onScan, stopCamera]
  );

  // Start camera & BarcodeDetector loop
  useEffect(() => {
    let cancelled = false;
    let animationFrameId: number | null = null;

    async function initCamera() {
      setCameraErro('');
      if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraErro(
          'Acesso à câmara não disponível neste navegador ou conexão não-HTTPS. Pode introduzir ou simular o código abaixo.'
        );
        return;
      }

      try {
        stopCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraAtiva(true);
        }

        const BarcodeDetectorClass = (window as unknown as { BarcodeDetector?: any })
          .BarcodeDetector;
        if (!BarcodeDetectorClass) {
          setSuportaDetectorNativo(false);
          return;
        }

        setSuportaDetectorNativo(true);
        const detector = new BarcodeDetectorClass({
          formats: [
            'qr_code',
            'ean_13',
            'ean_8',
            'code_128',
            'code_39',
            'upc_a',
            'upc_e',
            'itf',
          ],
        });

        const detectLoop = async () => {
          if (cancelled || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const results = await detector.detect(videoRef.current);
              if (Array.isArray(results) && results.length > 0 && results[0]?.rawValue) {
                handleDecodedCode(String(results[0].rawValue));
              }
            } catch {
              // ignore frame decode error
            }
          }
          if (!cancelled) {
            animationFrameId = window.requestAnimationFrame(detectLoop);
          }
        };

        animationFrameId = window.requestAnimationFrame(detectLoop);
      } catch {
        if (!cancelled) {
          setCameraErro(
            'Não foi possível abrir a câmara (permissão negada ou dispositivo sem câmara). Utilize a leitura manual ou leitor USB abaixo.'
          );
        }
      }
    }

    initCamera();

    return () => {
      cancelled = true;
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
      stopCamera();
    };
  }, [facingMode, handleDecodedCode, stopCamera]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoManual.trim()) return;
    const code = codigoManual.trim();
    setCodigoManual('');
    handleDecodedCode(code);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg rounded-3xl border border-black/10 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <QrCodeIcon size={20} />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold leading-tight">{title}</h2>
              <p className="text-[11px] text-slate-300">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Camera Viewport */}
          <div className="relative aspect-video w-full rounded-2xl bg-slate-950 overflow-hidden border border-slate-800 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraAtiva ? 'opacity-100' : 'opacity-20'}`}
            />

            {/* Laser Aim Overlay */}
            {cameraAtiva && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <div className="relative h-40 w-56 sm:h-44 sm:w-64 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
                  <div className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 bg-rose-500 shadow-[0_0_8px_#f43f5e] animate-pulse" />
                </div>
                <span className="mt-2 rounded-full bg-black/70 px-3 py-1 text-[10px] font-bold text-emerald-300">
                  A procurar QR Code / EAN-13 / Code-128 / IMEI...
                </span>
              </div>
            )}

            {!cameraAtiva && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-slate-300">
                <CameraIcon size={28} className="mb-2 text-slate-400" />
                <p className="text-xs font-semibold">
                  {cameraErro || 'A inicializar câmara do dispositivo...'}
                </p>
              </div>
            )}

            {/* Camera Controls Overlay */}
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-black transition cursor-pointer"
                title="Alternar Câmara Traseira/Frontal"
              >
                <RefreshIcon size={12} />
                <span>Inverter Câmara</span>
              </button>
            </div>
          </div>

          {!suportaDetectorNativo && cameraAtiva && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-800">
              Nota: Este navegador não possui decodificador de vídeo nativo ativo. Utilize o campo abaixo (compatível com leitor de código de barras ou teclado) ou clique num artigo rápido.
            </div>
          )}

          {/* Mode Toggle & Last Scanned Feedback */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={modoContinuo}
                onChange={(e) => setModoContinuo(e.target.checked)}
                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>Modo Bipagem Contínua (Vários itens)</span>
            </label>

            {ultimoLido && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                <CheckCircleIcon size={12} />
                <span>
                  Lido: {ultimoLido} ({contadorLeituras}x)
                </span>
              </span>
            )}
          </div>

          {/* Manual / USB Scanner Input */}
          <form onSubmit={handleManualSubmit} className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Entrada Rápida / Leitor USB ou Digitação de Código / IMEI
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <BarcodeIcon
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={codigoManual}
                  onChange={(e) => setCodigoManual(e.target.value)}
                  placeholder="Digite ou bipe o SKU, EAN-13, QR ou IMEI..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 py-2.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-slate-900"
                  autoFocus
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                Confirmar Código
              </button>
            </div>
          </form>

          {/* Quick Simulation / Catalog Codes for Instant Testing */}
          {quickOptions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Leitura Rápida de Catálogo (Simular Bipagem QR/EAN)
              </p>
              <div className="max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                {quickOptions.slice(0, 12).map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleDecodedCode(opt.code)}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 px-3 py-1.5 text-left transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="block font-mono text-[11px] font-black text-slate-900 truncate">
                        {opt.code}
                      </span>
                      <span className="block text-[10px] text-slate-600 truncate">
                        {opt.label}
                      </span>
                    </div>
                    {opt.sublabel && (
                      <span className="text-[10px] font-bold text-emerald-700 shrink-0 ml-2">
                        {opt.sublabel}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Formatos: QR Code, EAN-13, Code-128, IMEI
          </span>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Fechar Leitor
          </button>
        </div>
      </div>
    </div>
  );
}
