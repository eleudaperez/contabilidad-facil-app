/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Mic,
  Square,
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  X,
  Volume2,
  BookOpen,
  Package,
} from 'lucide-react';
import {
  Company,
  FiscalInvoice,
  InventoryItem,
  InventoryVatCondition,
  JournalEntry,
} from '../types/accounting';
import {
  applyPurchaseToInventoryItem,
  computeWeightedAverageCost,
  resolveItemVatCondition,
} from '../utils/inventoryHelpers';
import { parseTransactionsLocally } from '../utils/localAccountingFallback';
import { StorageService } from '../services/storageService';

interface Props {
  isOpen: boolean;
  activeCompany: Company;
  bcvRate: number;
  inventoryItems?: InventoryItem[];
  onClose: () => void;
  onSaveEntry: (entry: JournalEntry, invoice?: FiscalInvoice) => void;
  onSaveInventoryItem?: (item: InventoryItem) => Promise<void> | void;
  onOpenManualEntry?: () => void;
}

export const VoiceAudioModal: React.FC<Props> = ({
  isOpen,
  activeCompany,
  bcvRate,
  inventoryItems = [],
  onClose,
  onSaveEntry,
  onSaveInventoryItem,
  onOpenManualEntry,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [staticNoticeMsg, setStaticNoticeMsg] = useState<string | null>(null);
  const [manualTranscript, setManualTranscript] = useState('');
  const [isDictatingText, setIsDictatingText] = useState(false);
  const [proposal, setProposal] = useState<any | null>(null);

  const companyInventory = inventoryItems.filter((i) => i.companyId === activeCompany.id);
  const [syncInventory, setSyncInventory] = useState(false);
  const [invTargetMode, setInvTargetMode] = useState<'existing' | 'new'>(
    companyInventory.length > 0 ? 'existing' : 'new'
  );
  const [selectedInvItemId, setSelectedInvItemId] = useState(companyInventory[0]?.id || '');
  const [invQty, setInvQty] = useState<number>(1);
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdName, setNewProdName] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<any>(null);
  const liveTranscriptRef = useRef<string>('');

  if (!isOpen) return null;

  const hasBrowserSpeechSupport =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const processTranscriptLocally = (transcriptText: string) => {
    const cleanText = transcriptText.trim();
    if (!cleanText) return false;

    const companyAccounts = StorageService.getChartOfAccounts(
      activeCompany.id,
      activeCompany.businessType
    );
    const ops = parseTransactionsLocally(
      cleanText,
      bcvRate,
      activeCompany.isSpecialTaxpayer,
      50000,
      companyAccounts
    );
    if (!ops || ops.length === 0) return false;

    const firstOp = {
      ...ops[0],
      transcription: cleanText,
    };
    setProposal(firstOp);
    setSyncInventory(false);
    setInvQty(1);
    setNewProdSku(`SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`);
    setNewProdName(
      firstOp.summary ? String(firstOp.summary).slice(0, 40) : 'Mercancía Comprada'
    );
    if (companyInventory.length > 0 && !selectedInvItemId) {
      setSelectedInvItemId(companyInventory[0].id);
      setInvTargetMode('existing');
    }
    return true;
  };

  const startBrowserSpeechDictation = () => {
    if (!hasBrowserSpeechSupport) {
      setStaticNoticeMsg(
        'Su navegador no soporta dictado por voz directo. Puede escribir la operación abajo o pasar al registro manual.'
      );
      return;
    }

    if (isDictatingText && speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      setIsDictatingText(false);
      return;
    }

    try {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'es-VE';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsDictatingText(true);
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setManualTranscript((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setIsDictatingText(false);
      };
      recognition.onerror = () => setIsDictatingText(false);
      recognition.onend = () => setIsDictatingText(false);

      speechRecRef.current = recognition;
      recognition.start();
    } catch {
      setIsDictatingText(false);
    }
  };

  // Start recording audio
  const startRecording = async () => {
    setErrorMsg(null);
    setStaticNoticeMsg(null);
    setProposal(null);
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingSeconds(0);
    audioChunksRef.current = [];
    liveTranscriptRef.current = '';

    if (!navigator.mediaDevices?.getUserMedia) {
      setStaticNoticeMsg(
        'La grabación directa requiere un entorno seguro con micrófono habilitado. Puede dictar o escribir la operación manualmente aquí abajo.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);

        if (speechRecRef.current) {
          try {
            speechRecRef.current.stop();
          } catch {
            // ignore
          }
        }

        // Stop all audio tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(200);
      setIsRecording(true);

      // Opportunistically capture live Web Speech transcript as local fallback when supported
      if (hasBrowserSpeechSupport) {
        try {
          const SpeechRecognition =
            (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
          const recognition = new SpeechRecognition();
          recognition.lang = 'es-VE';
          recognition.continuous = true;
          recognition.interimResults = false;
          recognition.onresult = (event: any) => {
            let acc = '';
            for (let i = 0; i < event.results.length; i++) {
              acc += `${event.results[i]?.[0]?.transcript || ''} `;
            }
            liveTranscriptRef.current = acc.trim();
            if (liveTranscriptRef.current) {
              setManualTranscript(liveTranscriptRef.current);
            }
          };
          recognition.onerror = () => {
            // Ignorar si el navegador bloquea captura simultánea con MediaRecorder
          };
          speechRecRef.current = recognition;
          recognition.start();
        } catch {
          // Fallback silencioso
        }
      }

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Audio capture error:', err);
      setErrorMsg('No se pudo acceder al micrófono. Verifique los permisos del navegador.');
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  // Enviar nota de voz para transcripción y propuesta de asiento contable
  const handleProcessVoice = async () => {
    if (!audioBlob) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setStaticNoticeMsg(null);

    try {
      const base64Data = await blobToBase64(audioBlob);
      const mimeType = audioBlob.type || 'audio/webm';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const res = await fetch('/api/accounting/transcribe-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64: base64Data,
          mimeType,
          bcvRate,
          companyContext: {
            name: activeCompany.name,
            rif: activeCompany.rif,
            businessType: activeCompany.businessType,
            isSpecialTaxpayer: activeCompany.isSpecialTaxpayer,
          },
        }),
      });
      clearTimeout(timeoutId);

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        if (json?.success && json.data) {
          setProposal(json.data);
          setSyncInventory(false);
          setInvQty(1);
          setNewProdSku(`SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`);
          setNewProdName(json.data.summary ? String(json.data.summary).slice(0, 40) : 'Mercancía Comprada');
          if (companyInventory.length > 0 && !selectedInvItemId) {
            setSelectedInvItemId(companyInventory[0].id);
            setInvTargetMode('existing');
          }
          return;
        }
      }

      // Fallback when server endpoint is unavailable (Netlify static SPA)
      const capturedText = (liveTranscriptRef.current || manualTranscript).trim();
      if (capturedText.length >= 5 && processTranscriptLocally(capturedText)) {
        setStaticNoticeMsg(
          'Nota procesada con el motor contable local del navegador (sin servidor activo).'
        );
      } else {
        setStaticNoticeMsg(
          'La transcripción automática avanzada de audio no está disponible sin servidor activo. Puedes dictar usando el navegador, escribir la operación aquí o ir al registro manual.'
        );
      }
    } catch {
      const capturedText = (liveTranscriptRef.current || manualTranscript).trim();
      if (capturedText.length >= 5 && processTranscriptLocally(capturedText)) {
        setStaticNoticeMsg(
          'Nota procesada con el motor contable local del navegador (sin servidor activo).'
        );
      } else {
        setStaticNoticeMsg(
          'La transcripción automática avanzada de audio no está disponible sin servidor activo. Puedes dictar usando el navegador, escribir la operación aquí o ir al registro manual.'
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmAndSave = () => {
    if (!proposal) return;

    if (!proposal.partyName || !proposal.partyName.trim()) {
      setErrorMsg('Por favor complete el nombre del cliente o proveedor antes de guardar.');
      return;
    }

    if (!proposal.partyRif || !proposal.partyRif.trim()) {
      setErrorMsg('Por favor complete el RIF del tercero antes de guardar.');
      return;
    }

    const entryId = 'je-voice-' + Date.now();
    const entryDate = proposal.date || new Date().toISOString().split('T')[0];

    const newEntry: JournalEntry = {
      id: entryId,
      companyId: activeCompany.id,
      entryNumber: Math.floor(Math.random() * 900) + 10,
      date: entryDate,
      description: proposal.summary || 'Registro por nota de voz',
      referenceDoc: proposal.invoiceNumber ? `Factura ${proposal.invoiceNumber}` : 'Nota de Voz',
      currencyOrigin: proposal.currencyOrigin === 'USD' ? 'USD' : 'VES',
      amountUSD: proposal.amountUSD,
      amountVES: proposal.amountVES,
      bcvRate: proposal.bcvRateUsed || bcvRate,
      createdAt: new Date().toISOString(),
      lines: (proposal.suggestedEntries || []).map((l: any, idx: number) => ({
        id: `jl-voice-${entryId}-${idx}`,
        accountCode: l.accountCode || '0.0',
        accountName: l.accountName,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        memo: l.concept || proposal.summary,
      })),
    };

    let companionInvoice: FiscalInvoice | undefined;
    if (proposal.invoiceData?.isInvoice) {
      const activeSeries = activeCompany.series.find((s) => s.id === activeCompany.activeSeriesId) || activeCompany.series[0];
      companionInvoice = {
        id: 'inv-voice-' + Date.now(),
        companyId: activeCompany.id,
        book: proposal.invoiceData.book === 'VENTAS' ? 'VENTAS' : 'COMPRAS',
        operationNumber: Math.floor(Math.random() * 500) + 1,
        operationDate: entryDate,
        invoiceNumber: proposal.invoiceNumber || `${activeSeries?.prefix || 'A-'}${String(activeSeries?.nextInvoiceNumber || 100).padStart(8, '0')}`,
        controlNumber: proposal.controlNumber || `00-${String(activeSeries?.nextControlNumber || 500).padStart(8, '0')}`,
        series: activeSeries?.prefix?.replace('-', '') || 'A',
        documentType: 'Factura',
        partyRif: proposal.partyRif.trim(),
        partyName: proposal.partyName.trim(),
        partyType: 'Contribuyente',
        invoicingMethodUsed: activeCompany.defaultInvoicingMethod,
        totalWithVat: proposal.amountVES,
        exemptAmount: proposal.exemptAmountVES || 0,
        baseGeneral: proposal.baseAmountVES || +(proposal.amountVES / 1.16).toFixed(2),
        vatGeneral: proposal.vatAmountVES || +(proposal.amountVES - proposal.amountVES / 1.16).toFixed(2),
        baseReduced: 0,
        vatReduced: 0,
        baseAdditional: 0,
        vatAdditional: 0,
        igtfAmount: 0,
        vatRetained: 0,
        usdReferenceAmount: proposal.amountUSD,
        bcvRate: proposal.bcvRateUsed || bcvRate,
        notes: `Generado por nota de voz: "${proposal.transcription}"`,
      };
    }

    const isPurchaseOp =
      proposal.transactionType === 'COMPRA' ||
      proposal.invoiceData?.book === 'COMPRAS' ||
      /compra|mercanc|inventario/i.test(`${proposal.summary || ''} ${proposal.transcription || ''}`);

    if (isPurchaseOp && syncInventory && onSaveInventoryItem && invQty > 0) {
      const rateUsed = proposal.bcvRateUsed || bcvRate || 1;
      const baseCost =
        (Number(proposal.baseAmountVES) || 0) + (Number(proposal.exemptAmountVES) || 0) ||
        +(Number(proposal.amountVES || 0) / 1.16).toFixed(2);
      const unitCostVES = +(baseCost / invQty).toFixed(2);
      const vatCond: InventoryVatCondition =
        Number(proposal.exemptAmountVES) > 0 && !(Number(proposal.baseAmountVES) > 0)
          ? 'exento'
          : 'general_16';

      if (invTargetMode === 'existing') {
        const existing = companyInventory.find((i) => i.id === selectedInvItemId);
        if (existing) {
          onSaveInventoryItem(
            applyPurchaseToInventoryItem({
              existingItem: existing,
              companyId: activeCompany.id,
              quantity: invQty,
              unitCostVES,
              bcvRate: rateUsed,
              vatCondition: resolveItemVatCondition(existing),
            })
          );
        }
      } else if (newProdName.trim()) {
        onSaveInventoryItem(
          applyPurchaseToInventoryItem({
            companyId: activeCompany.id,
            sku: newProdSku || `SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`,
            name: newProdName.trim(),
            quantity: invQty,
            unitCostVES,
            bcvRate: rateUsed,
            vatCondition: vatCond,
          })
        );
      }
      if (companionInvoice) {
        companionInvoice.inventoryAdjusted = true;
      }
    }

    onSaveEntry(newEntry, companionInvoice);
    onClose();
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-2xl p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252538] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black">
              <Mic className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                Registro por Voz Directo (Dictado Contable)
              </h3>
              <p className="text-xs text-gray-400">
                Grabe un audio explicando lo que vendió, compró o pagó; el sistema transcribirá su voz y estructurará el asiento contable.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recording Interface */}
        <div className="p-8 bg-[#181726] border border-[#2d2c42] rounded-2xl flex flex-col items-center justify-center text-center space-y-4">
          {!isRecording && !audioUrl && (
            <button
              type="button"
              onClick={startRecording}
              className="w-20 h-20 rounded-full bg-gradient-to-br from-red-500 to-red-700 hover:brightness-110 text-white flex items-center justify-center shadow-2xl shadow-red-600/40 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
              title="Iniciar grabación de audio"
            >
              <Mic className="w-9 h-9" />
            </button>
          )}

          {isRecording && (
            <div className="space-y-4 flex flex-col items-center">
              <div className="relative">
                <span className="w-24 h-24 rounded-full bg-red-600/30 animate-ping absolute inset-0" />
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-20 h-20 rounded-full bg-red-600 text-white flex items-center justify-center shadow-2xl shadow-red-600/50 relative z-10 transition-transform active:scale-95 cursor-pointer"
                  title="Detener grabación"
                >
                  <Square className="w-8 h-8 fill-white" />
                </button>
              </div>
              <div className="space-y-1">
                <div className="text-2xl font-mono-numbers font-bold text-red-400 animate-pulse">
                  {formatTimer(recordingSeconds)}
                </div>
                <div className="text-xs text-gray-300">
                  Grabando audio... Describa la operación y presione detener.
                </div>
              </div>
            </div>
          )}

          {!isRecording && !audioUrl && (
            <div className="space-y-1">
              <span className="text-sm font-semibold text-white block">
                Presione el micrófono para grabar
              </span>
              <span className="text-xs text-gray-400 block max-w-sm">
                Ejemplo: "Hoy vendí 400 dólares de contado en productos de limpieza al cliente Distribuidora Centro RIF J-31298450-1"
              </span>
            </div>
          )}

          {/* Recorded Audio Review */}
          {audioUrl && !isRecording && (
            <div className="w-full space-y-4 flex flex-col items-center">
              <div className="p-3 bg-[#111118] border border-[#2e2d40] rounded-xl flex items-center gap-3 w-full max-w-md">
                <Volume2 className="w-5 h-5 text-amber-400 shrink-0" />
                <audio src={audioUrl} controls className="w-full h-8" />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={startRecording}
                  className="py-2 px-3.5 rounded-xl bg-[#252438] hover:bg-[#32314a] text-gray-300 text-xs font-medium flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Grabar de nuevo</span>
                </button>

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleProcessVoice}
                  className="py-2 px-5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black text-xs font-bold shadow-lg shadow-[#d4af37]/20 flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isProcessing ? 'Procesando nota de voz...' : 'Procesar Nota de Voz'}</span>
                </button>
              </div>
            </div>
          )}

          {staticNoticeMsg && (
            <div className="w-full p-3.5 bg-amber-950/35 border border-[#d4af37]/50 rounded-xl text-xs text-amber-100 text-left space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#d4af37] shrink-0 mt-0.5" />
                <span>{staticNoticeMsg}</span>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={manualTranscript}
                  onChange={(e) => setManualTranscript(e.target.value)}
                  placeholder='Escriba o dicte aquí (ej. "Vendí 250 dólares en repuestos al cliente Inversiones Norte RIF J-30123456-7 Factura 120")'
                  className="w-full bg-[#101018] border border-[#3b3855] focus:border-[#d4af37] rounded-lg p-2.5 text-xs text-white placeholder-gray-500 focus:outline-none resize-none"
                />
                <div className="flex flex-wrap gap-2">
                  {hasBrowserSpeechSupport && (
                    <button
                      type="button"
                      onClick={startBrowserSpeechDictation}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer ${
                        isDictatingText
                          ? 'bg-red-600/80 border-red-400 text-white'
                          : 'bg-[#222134] hover:bg-[#2c2a42] border-[#3b3855] text-amber-200'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{isDictatingText ? 'Detener dictado...' : 'Dictar con el navegador'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!manualTranscript.trim()}
                    onClick={() => {
                      if (!processTranscriptLocally(manualTranscript)) {
                        setErrorMsg('Indique un monto y tipo de operación (venta, compra, pago o cobro).');
                      } else {
                        setErrorMsg(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:brightness-110 disabled:opacity-40 text-black font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Estructurar Asiento Localmente</span>
                  </button>
                  {onOpenManualEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenManualEntry();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1a1929] hover:bg-[#252438] border border-[#3b3855] text-gray-200 font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Ir al Registro Manual</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-red-950/40 border border-red-700/50 rounded-xl text-xs text-red-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!staticNoticeMsg && !proposal && !isRecording && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
              {hasBrowserSpeechSupport && (
                <button
                  type="button"
                  onClick={() =>
                    setStaticNoticeMsg(
                      'Modo local disponible: puede dictar directamente con el navegador o escribir la operación para estructurar el asiento.'
                    )
                  }
                  className="text-[11px] text-amber-300/90 hover:text-amber-200 underline cursor-pointer"
                >
                  Usar dictado local del navegador o entrada escrita
                </button>
              )}
              {onOpenManualEntry && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManualEntry();
                  }}
                  className="text-[11px] text-gray-400 hover:text-white underline cursor-pointer"
                >
                  Ir al registro manual
                </button>
              )}
            </div>
          )}
        </div>

        {/* Proposal Card */}
        {proposal && (
          <div className="bg-[#181726] border border-[#d4af37]/50 rounded-xl p-4 space-y-4 animate-fade-in text-xs">
            {/* Transcript */}
            <div className="p-3 bg-[#101016] rounded-lg border border-[#2b2a3d] space-y-1">
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider block">
                Transcripción del Audio:
              </span>
              <p className="text-white italic">"{proposal.transcription}"</p>
            </div>

            {/* Outlier Warning */}
            {(proposal.isUnusuallyHigh || proposal.amountVES > 500000 || proposal.amountUSD > 10000) && (
              <div className="p-3 bg-red-950/40 border border-red-500 rounded-lg text-red-200 flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-red-300">⚠️ Advertencia de Monto Desproporcionado:</strong>
                  Este monto (Bs. {proposal.amountVES?.toLocaleString('es-VE')}) es inusualmente alto. Confirme que no se haya confundido un RIF o identificador con un monto.
                </div>
              </div>
            )}

            {/* Editable Party & Invoice fields */}
            <div className="bg-[#101016] p-3 rounded-lg border border-[#2b2a3d] space-y-2">
              <span className="text-[11px] font-bold text-amber-300 block uppercase">
                Verificación de Tercero y Documento Fiscal:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-0.5">Cliente / Proveedor:</label>
                  <input
                    type="text"
                    value={proposal.partyName || ''}
                    onChange={(e) => setProposal({ ...proposal, partyName: e.target.value })}
                    placeholder="Nombre o Razón Social"
                    className="w-full bg-[#171624] border border-[#3b3a50] rounded px-2 py-1 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-0.5">RIF del Tercero:</label>
                  <input
                    type="text"
                    value={proposal.partyRif || ''}
                    onChange={(e) => setProposal({ ...proposal, partyRif: e.target.value.toUpperCase() })}
                    placeholder="Ej. J-31089234-5"
                    className="w-full bg-[#171624] border border-[#3b3a50] rounded px-2 py-1 text-white font-mono-numbers text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-0.5">N° de Factura:</label>
                  <input
                    type="text"
                    value={proposal.invoiceNumber || ''}
                    onChange={(e) => setProposal({ ...proposal, invoiceNumber: e.target.value })}
                    placeholder="Ej. 1024"
                    className="w-full bg-[#171624] border border-[#3b3a50] rounded px-2 py-1 text-white font-mono-numbers text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-[#12111d] p-2 rounded-lg border border-[#2a293e]">
                <div className="text-[10px] text-gray-400">Total VES</div>
                <div className="font-bold text-[#f7e39a] font-mono-numbers">
                  Bs. {proposal.amountVES?.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="bg-[#12111d] p-2 rounded-lg border border-[#2a293e]">
                <div className="text-[10px] text-gray-400">Equiv. USD</div>
                <div className="font-bold text-emerald-400 font-mono-numbers">
                  ${proposal.amountUSD?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="bg-[#12111d] p-2 rounded-lg border border-[#2a293e]">
                <div className="text-[10px] text-gray-400">IVA (16%)</div>
                <div className="font-bold text-amber-300 font-mono-numbers">
                  Bs. {proposal.vatAmountVES?.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* Explanation */}
            <div className="p-2.5 bg-[#101016] rounded-lg border-l-2 border-[#d4af37] text-gray-300 leading-relaxed text-[11px]">
              {proposal.explanation}
            </div>

            {/* Entry preview */}
            <div className="border border-[#2d2c42] rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#13121d] text-gray-400 border-b border-[#252438]">
                    <th className="py-2 px-2.5 text-left">Cuenta</th>
                    <th className="py-2 px-2.5 text-right w-28 text-emerald-300">Debe (Bs.)</th>
                    <th className="py-2 px-2.5 text-right w-28 text-amber-300">Haber (Bs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1d2e]">
                  {proposal.suggestedEntries?.map((l: any, i: number) => (
                    <tr key={i}>
                      <td className="py-1.5 px-2.5 text-white">{l.accountName}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono-numbers text-emerald-300">
                        {l.debit > 0 ? `Bs. ${Number(l.debit).toFixed(2)}` : '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono-numbers text-amber-300">
                        {l.credit > 0 ? `Bs. ${Number(l.credit).toFixed(2)}` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Optional Inventory CPP sync when voice describes a purchase */}
            {onSaveInventoryItem &&
              (proposal.transactionType === 'COMPRA' ||
                proposal.invoiceData?.book === 'COMPRAS' ||
                /compra|mercanc|inventario/i.test(`${proposal.summary || ''} ${proposal.transcription || ''}`)) && (
                <div className="bg-[#111722] border border-emerald-600/40 rounded-xl p-3 space-y-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncInventory}
                      onChange={(e) => setSyncInventory(e.target.checked)}
                      className="rounded border-[#3b3855] text-emerald-500"
                    />
                    <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-bold text-emerald-300">
                      Cargar esta compra al Inventario y recalcular CPP
                    </span>
                  </label>

                  {syncInventory && (() => {
                    const baseCost =
                      (Number(proposal.baseAmountVES) || 0) + (Number(proposal.exemptAmountVES) || 0) ||
                      +(Number(proposal.amountVES || 0) / 1.16).toFixed(2);
                    const unitCost = invQty > 0 ? baseCost / invQty : 0;
                    const existing = companyInventory.find((i) => i.id === selectedInvItemId);
                    const previewCpp =
                      invTargetMode === 'existing' && existing
                        ? computeWeightedAverageCost(
                            existing.currentStock,
                            existing.weightedAverageCostVES,
                            invQty,
                            unitCost
                          )
                        : { newStock: invQty, newCppVES: unitCost };

                    return (
                      <div className="space-y-2 pt-1">
                        <div className="flex gap-2">
                          {companyInventory.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setInvTargetMode('existing')}
                              className={`flex-1 py-1 rounded text-[11px] font-bold ${
                                invTargetMode === 'existing'
                                  ? 'bg-[#d4af37] text-black'
                                  : 'bg-[#1d2030] text-gray-300'
                              }`}
                            >
                              Producto Existente
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInvTargetMode('new')}
                            className={`flex-1 py-1 rounded text-[11px] font-bold ${
                              invTargetMode === 'new'
                                ? 'bg-[#d4af37] text-black'
                                : 'bg-[#1d2030] text-gray-300'
                            }`}
                          >
                            + Producto Nuevo
                          </button>
                        </div>

                        {invTargetMode === 'existing' && companyInventory.length > 0 ? (
                          <select
                            value={selectedInvItemId}
                            onChange={(e) => setSelectedInvItemId(e.target.value)}
                            className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1.5 text-white"
                          >
                            {companyInventory.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.sku} • {it.name} (Stock: {it.currentStock} {it.unit})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={newProdSku}
                              onChange={(e) => setNewProdSku(e.target.value.toUpperCase())}
                              placeholder="SKU"
                              className="bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-amber-200 font-mono-numbers"
                            />
                            <input
                              type="text"
                              value={newProdName}
                              onChange={(e) => setNewProdName(e.target.value)}
                              placeholder="Nombre del producto"
                              className="col-span-2 bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 items-center">
                          <div>
                            <label className="text-[10px] text-gray-400 block">Cantidad:</label>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={invQty}
                              onChange={(e) => setInvQty(parseFloat(e.target.value) || 0)}
                              className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white font-mono-numbers"
                            />
                          </div>
                          <div className="bg-[#0c1118] p-2 rounded border border-emerald-800/40 text-[10px]">
                            <span className="text-gray-400 block">Nuevo CPP / Stock:</span>
                            <strong className="text-emerald-300 font-mono-numbers">
                              {previewCpp.newStock} u @ Bs.{' '}
                              {previewCpp.newCppVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!proposal}
            onClick={handleConfirmAndSave}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black text-xs font-bold shadow-lg shadow-[#d4af37]/30 flex items-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirmar y Registrar Asiento</span>
          </button>
        </div>
      </div>
    </div>
  );
};
