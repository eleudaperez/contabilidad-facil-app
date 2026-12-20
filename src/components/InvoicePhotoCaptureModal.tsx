/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Camera,
  Upload,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  X,
  ArrowRight,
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
import { BcvRateService } from '../services/BcvRateService';
import {
  applyPurchaseToInventoryItem,
  computeWeightedAverageCost,
  resolveItemVatCondition,
} from '../utils/inventoryHelpers';

interface Props {
  isOpen: boolean;
  activeCompany: Company;
  bcvRate: number;
  initialBook?: 'COMPRAS' | 'VENTAS';
  inventoryItems?: InventoryItem[];
  onClose: () => void;
  onSaveInvoiceAndEntry: (invoice: FiscalInvoice, entry?: JournalEntry) => void;
  onSaveInventoryItem?: (item: InventoryItem) => Promise<void> | void;
  onOpenManualBook?: (book: 'COMPRAS' | 'VENTAS') => void;
}

export const InvoicePhotoCaptureModal: React.FC<Props> = ({
  isOpen,
  activeCompany,
  bcvRate,
  initialBook = 'COMPRAS',
  inventoryItems = [],
  onClose,
  onSaveInvoiceAndEntry,
  onSaveInventoryItem,
  onOpenManualBook,
}) => {
  const [targetBook, setTargetBook] = useState<'COMPRAS' | 'VENTAS'>(initialBook);
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [fileMimeType, setFileMimeType] = useState<string>('image/jpeg');
  const [fileName, setFileName] = useState<string>('');
  const [isUsingCamera, setIsUsingCamera] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [staticNoticeMsg, setStaticNoticeMsg] = useState<string | null>(null);
  const [extractedData, setExtractedData] = useState<any | null>(null);

  // Inventory CPP linking state for scanned purchases
  const companyInventory = inventoryItems.filter((i) => i.companyId === activeCompany.id);
  const [syncInventory, setSyncInventory] = useState<boolean>(false);
  const [invTargetMode, setInvTargetMode] = useState<'existing' | 'new'>(
    companyInventory.length > 0 ? 'existing' : 'new'
  );
  const [selectedInvItemId, setSelectedInvItemId] = useState<string>(companyInventory[0]?.id || '');
  const [invQty, setInvQty] = useState<number>(1);
  const [newProdSku, setNewProdSku] = useState<string>('');
  const [newProdName, setNewProdName] = useState<string>('');
  const [newProdUnit, setNewProdUnit] = useState<string>('unidades');
  const [newProdVat, setNewProdVat] = useState<InventoryVatCondition>('general_16');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  if (!isOpen) return null;

  // File upload
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setFileMimeType(file.type || 'image/jpeg');

    const reader = new FileReader();
    reader.onload = (evt) => {
      const b64 = evt.target?.result as string;
      setFileBase64(b64);
      setExtractedData(null);
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Camera capture
  const startCamera = async () => {
    setIsUsingCamera(true);
    setFileBase64(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error('Camera access error:', err);
      setErrorMsg('No se pudo acceder a la cámara. Por favor use la opción de adjuntar archivo.');
      setIsUsingCamera(false);
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setFileBase64(dataUrl);
      setFileMimeType('image/jpeg');
      setFileName(`Foto_Factura_${new Date().toISOString().slice(0, 10)}.jpg`);
      stopCamera();
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsUsingCamera(false);
  };

  const initManualDraft = () => {
    const activeSeries =
      activeCompany.series.find((s) => s.id === activeCompany.activeSeriesId) || activeCompany.series[0];
    const today = new Date().toISOString().split('T')[0];

    setErrorMsg(null);
    setStaticNoticeMsg(null);
    setExtractedData({
      book: targetBook,
      date: today,
      partyRif: '',
      partyName: '',
      invoiceNumber: '',
      controlNumber: '',
      series: activeSeries?.prefix?.replace('-', '') || 'A',
      documentType: 'Factura',
      baseGeneral: 0,
      vatGeneral: 0,
      exemptAmount: 0,
      totalWithVat: 0,
      vatRetained: 0,
      retentionVoucherNumber: '',
      isManualDraft: true,
      explanation:
        'Modo de registro manual: complete los datos fiscales observando su comprobante o imagen adjunta.',
    });

    if (targetBook === 'COMPRAS' && onSaveInventoryItem) {
      setSyncInventory(false);
      setInvQty(1);
      setNewProdSku(`SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`);
      setNewProdName('Mercancía Comprada');
      setNewProdVat('general_16');
      if (companyInventory.length > 0 && !selectedInvItemId) {
        setSelectedInvItemId(companyInventory[0].id);
        setInvTargetMode('existing');
      }
    }
  };

  // Extracción óptica de comprobantes fiscales
  const handleAnalyzeDocument = async () => {
    if (!fileBase64) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setStaticNoticeMsg(null);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const res = await fetch('/api/accounting/extract-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          fileBase64,
          mimeType: fileMimeType,
          bcvRate,
          targetBook,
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
      if (!res.ok || !contentType.includes('application/json')) {
        setStaticNoticeMsg(
          'El reconocimiento automático de comprobantes requiere servidor activo. Puedes ingresar los datos manualmente aquí usando el comprobante como referencia o ir al Libro de Compras/Ventas.'
        );
        return;
      }

      const json = await res.json();
      if (json?.success && json.data) {
        setExtractedData(json.data);
        const bookDetected = json.data.book || targetBook;
        if (bookDetected === 'COMPRAS' && onSaveInventoryItem) {
          setSyncInventory(false);
          setInvQty(1);
          setNewProdSku(`SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`);
          setNewProdName(json.data.partyName ? `Mercancía ${json.data.partyName}` : 'Mercancía Comprada');
          setNewProdVat((Number(json.data.exemptAmount) || 0) > 0 && (Number(json.data.baseGeneral) || 0) === 0 ? 'exento' : 'general_16');
          if (companyInventory.length > 0 && !selectedInvItemId) {
            setSelectedInvItemId(companyInventory[0].id);
            setInvTargetMode('existing');
          }
        }
      } else {
        setStaticNoticeMsg(
          'El reconocimiento automático avanzado requiere servidor activo o no pudo leer la imagen. Puedes registrar el comprobante manualmente.'
        );
      }
    } catch {
      setStaticNoticeMsg(
        'El reconocimiento automático de comprobantes requiere servidor activo. Puedes ingresar los datos manualmente aquí usando el comprobante como referencia o ir al Libro de Compras/Ventas.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Confirm and save invoice & journal entry
  const handleConfirmAndSave = () => {
    if (!extractedData) return;

    if (!String(extractedData.partyName || '').trim()) {
      setErrorMsg('Por favor ingrese la Razón Social o nombre del cliente/proveedor antes de guardar.');
      return;
    }

    if (!String(extractedData.partyRif || '').trim()) {
      setErrorMsg('Por favor ingrese el RIF de la contraparte antes de guardar.');
      return;
    }

    const totalAmount = Number(extractedData.totalWithVat) || 0;
    if (totalAmount <= 0) {
      setErrorMsg('Por favor ingrese un monto total mayor a cero antes de guardar.');
      return;
    }

    setErrorMsg(null);
    const invoiceId = 'inv-ocr-' + Date.now();
    const entryId = 'je-ocr-' + Date.now();
    const today = extractedData.date || new Date().toISOString().split('T')[0];
    const rateLookup = BcvRateService.getRateForDate(today);
    const invoiceRate = rateLookup.rate > 0 ? rateLookup.rate : bcvRate;

    const baseGen = Number(extractedData.baseGeneral) || 0;
    const vatGen = Number(extractedData.vatGeneral) || 0;
    const exemptAmt = Number(extractedData.exemptAmount) || 0;
    const effectiveBook = extractedData.book || targetBook;

    const inv: FiscalInvoice = {
      id: invoiceId,
      companyId: activeCompany.id,
      book: effectiveBook,
      operationNumber: Math.floor(Math.random() * 500) + 1,
      operationDate: today,
      invoiceNumber: String(extractedData.invoiceNumber || '0001').trim(),
      controlNumber: String(extractedData.controlNumber || '00-000001').trim(),
      series: String(extractedData.series || 'A').toUpperCase(),
      documentType: extractedData.documentType || 'Factura',
      partyRif: String(extractedData.partyRif || '').trim().toUpperCase(),
      partyName: String(extractedData.partyName || '').trim(),
      partyType: 'Contribuyente',
      invoicingMethodUsed: activeCompany.defaultInvoicingMethod,
      totalWithVat: totalAmount,
      exemptAmount: exemptAmt,
      baseGeneral: baseGen,
      vatGeneral: vatGen,
      baseReduced: Number(extractedData.baseReduced) || 0,
      vatReduced: Number(extractedData.vatReduced) || 0,
      baseAdditional: Number(extractedData.baseAdditional) || 0,
      vatAdditional: Number(extractedData.vatAdditional) || 0,
      igtfAmount: 0,
      vatRetained: Number(extractedData.vatRetained) || 0,
      retentionVoucherNumber: extractedData.retentionVoucherNumber || '',
      usdReferenceAmount: extractedData.usdAmount || (invoiceRate > 0 ? +(totalAmount / invoiceRate).toFixed(2) : 0),
      bcvRate: invoiceRate,
      notes: `${extractedData.isManualDraft ? 'Registro manual desde visor' : 'Capturada por OCR/Foto'}: ${fileName || 'Comprobante'} (Tasa BCV ${today}: Bs. ${invoiceRate.toFixed(2)})`,
    };

    // Build companion journal entry
    let companionEntry: JournalEntry | undefined;
    if (extractedData.suggestedEntries && extractedData.suggestedEntries.length > 0) {
      companionEntry = {
        id: entryId,
        companyId: activeCompany.id,
        entryNumber: Math.floor(Math.random() * 900) + 20,
        date: today,
        description: `Registro por foto/PDF Factura ${inv.invoiceNumber} - ${inv.partyName}`,
        referenceDoc: `Factura ${inv.invoiceNumber}`,
        currencyOrigin: 'VES',
        amountVES: inv.totalWithVat,
        amountUSD: inv.usdReferenceAmount,
        bcvRate: invoiceRate,
        linkedInvoiceId: invoiceId,
        createdAt: new Date().toISOString(),
        lines: extractedData.suggestedEntries.map((l: any, idx: number) => ({
          id: `jl-ocr-${entryId}-${idx}`,
          accountCode: l.accountCode || '0.0',
          accountName: l.accountName,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          memo: l.concept || `Factura ${inv.invoiceNumber}`,
        })),
      };
    } else if (totalAmount > 0) {
      const netBase = +(totalAmount - vatGen).toFixed(2);
      const manualLines =
        effectiveBook === 'VENTAS'
          ? [
              {
                id: `jl-ocr-${entryId}-0`,
                accountCode: '1.1.01.01',
                accountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
                debit: totalAmount,
                credit: 0,
                memo: `Factura ${inv.invoiceNumber} - ${inv.partyName}`,
              },
              {
                id: `jl-ocr-${entryId}-1`,
                accountCode: '4.1.01.01',
                accountName: '4.1.01.01 - Ventas Netas de Mercancías',
                debit: 0,
                credit: netBase,
                memo: `Base imponible / exenta Factura ${inv.invoiceNumber}`,
              },
              ...(vatGen > 0
                ? [
                    {
                      id: `jl-ocr-${entryId}-2`,
                      accountCode: '2.1.02.01',
                      accountName: '2.1.02.01 - Débito Fiscal IVA por Pagar',
                      debit: 0,
                      credit: vatGen,
                      memo: `IVA 16% Factura ${inv.invoiceNumber}`,
                    },
                  ]
                : []),
            ]
          : [
              {
                id: `jl-ocr-${entryId}-0`,
                accountCode: '1.1.03.01',
                accountName: '1.1.03.01 - Inventario de Mercancía / Compras',
                debit: netBase,
                credit: 0,
                memo: `Compra Factura ${inv.invoiceNumber} - ${inv.partyName}`,
              },
              ...(vatGen > 0
                ? [
                    {
                      id: `jl-ocr-${entryId}-1`,
                      accountCode: '1.1.04.01',
                      accountName: '1.1.04.01 - Crédito Fiscal IVA por Compensar',
                      debit: vatGen,
                      credit: 0,
                      memo: `IVA 16% Factura ${inv.invoiceNumber}`,
                    },
                  ]
                : []),
              {
                id: `jl-ocr-${entryId}-2`,
                accountCode: '1.1.01.01',
                accountName: '1.1.01.01 - Caja / Bancos',
                debit: 0,
                credit: totalAmount,
                memo: `Pago Factura ${inv.invoiceNumber}`,
              },
            ];

      companionEntry = {
        id: entryId,
        companyId: activeCompany.id,
        entryNumber: Math.floor(Math.random() * 900) + 20,
        date: today,
        description: `Registro manual de comprobante Factura ${inv.invoiceNumber} - ${inv.partyName}`,
        referenceDoc: `Factura ${inv.invoiceNumber}`,
        currencyOrigin: 'VES',
        amountVES: inv.totalWithVat,
        amountUSD: inv.usdReferenceAmount,
        bcvRate: invoiceRate,
        linkedInvoiceId: invoiceId,
        createdAt: new Date().toISOString(),
        lines: manualLines,
      };
    }

    // Update Inventory (CPP) if purchase linking is enabled
    if (effectiveBook === 'COMPRAS' && syncInventory && onSaveInventoryItem && invQty > 0) {
      const baseCostTotal =
        (Number(extractedData.baseGeneral) || 0) +
        (Number(extractedData.baseReduced) || 0) +
        (Number(extractedData.baseAdditional) || 0) +
        (Number(extractedData.exemptAmount) || 0);
      const unitCostVES = baseCostTotal > 0 ? +(baseCostTotal / invQty).toFixed(2) : 0;

      if (invTargetMode === 'existing') {
        const existing = companyInventory.find((i) => i.id === selectedInvItemId);
        if (existing) {
          const updatedItem = applyPurchaseToInventoryItem({
            existingItem: existing,
            companyId: activeCompany.id,
            quantity: invQty,
            unitCostVES,
            bcvRate: invoiceRate,
            vatCondition: resolveItemVatCondition(existing),
          });
          onSaveInventoryItem(updatedItem);
        }
      } else if (newProdName.trim()) {
        const createdItem = applyPurchaseToInventoryItem({
          companyId: activeCompany.id,
          sku: newProdSku || `SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`,
          name: newProdName.trim(),
          unit: newProdUnit || 'unidades',
          quantity: invQty,
          unitCostVES,
          bcvRate: invoiceRate,
          vatCondition: newProdVat,
        });
        onSaveInventoryItem(createdItem);
      }
      inv.inventoryAdjusted = true;
    }

    onSaveInvoiceAndEntry(inv, companionEntry);
    stopCamera();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-4xl p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252538] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                Captura de Facturas con Foto o PDF (Lectura Óptica)
              </h3>
              <p className="text-xs text-gray-400">
                Tome una foto o adjunte el comprobante; el sistema extraerá automáticamente RIF, número de control, alícuotas y montos.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-gray-400 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Book Toggle */}
        <div className="flex items-center justify-between bg-[#181824] p-3 rounded-xl border border-[#2b2a3d] text-xs">
          <span className="text-gray-300 font-semibold">¿Qué tipo de factura está registrando?</span>
          <div className="flex bg-[#101016] p-1 rounded-lg border border-[#3b3855]">
            <button
              onClick={() => setTargetBook('COMPRAS')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                targetBook === 'COMPRAS'
                  ? 'bg-[#d4af37] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Libro de Compras (Factura Proveedor)
            </button>
            <button
              onClick={() => setTargetBook('VENTAS')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                targetBook === 'VENTAS'
                  ? 'bg-[#d4af37] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Libro de Ventas (Factura Cliente)
            </button>
          </div>
        </div>

        {/* Upload / Camera Area */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left: Input Selection */}
          <div className="space-y-3">
            {!isUsingCamera && !fileBase64 && (
              <div className="space-y-3">
                <label className="border-2 border-dashed border-[#3d3a55] hover:border-[#d4af37] rounded-xl p-8 flex flex-col items-center justify-center gap-2 cursor-pointer bg-[#171626]/60 hover:bg-[#1a192a] transition-all text-center">
                  <div className="p-3 rounded-full bg-[#252338] text-[#d4af37]">
                    <Upload className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-semibold text-white">
                    Adjuntar Foto o Documento PDF
                  </span>
                  <span className="text-[11px] text-gray-400">
                    Formatos JPG, PNG, WEBP o PDF
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>

                <div className="text-center text-xs text-gray-500 font-semibold">O BIEN</div>

                <button
                  type="button"
                  onClick={startCamera}
                  className="w-full py-3 rounded-xl bg-[#201d14] hover:bg-[#322a18] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md"
                >
                  <Camera className="w-4 h-4 text-[#d4af37]" />
                  <span>Tomar Foto con la Cámara</span>
                </button>
              </div>
            )}

            {/* Live Camera View */}
            {isUsingCamera && (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border border-[#d4af37]/50 bg-black aspect-[4/3] flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
                <canvas ref={canvasRef} className="hidden" />

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="flex-1 py-2 rounded-xl bg-[#252438] text-gray-300 text-xs font-medium"
                  >
                    Cancelar Cámara
                  </button>
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="flex-1 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold shadow-lg shadow-[#d4af37]/30 flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capturar Documento</span>
                  </button>
                </div>
              </div>
            )}

            {/* Preview of Selected File / Image */}
            {fileBase64 && (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border border-[#3b3855] bg-black max-h-64 flex items-center justify-center p-2">
                  {fileMimeType.includes('pdf') ? (
                    <div className="py-12 flex flex-col items-center gap-2 text-amber-300">
                      <FileText className="w-12 h-12 text-[#d4af37]" />
                      <span className="text-xs font-semibold text-white">{fileName}</span>
                      <span className="text-[11px] text-gray-400">Documento PDF cargado</span>
                    </div>
                  ) : (
                    <img
                      src={fileBase64}
                      alt="Factura"
                      className="max-h-60 w-auto object-contain rounded"
                    />
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFileBase64(null);
                      setExtractedData(null);
                    }}
                    className="py-2 px-3 rounded-xl bg-[#252438] hover:bg-[#32314a] text-gray-300 text-xs font-medium flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Cambiar imagen</span>
                  </button>

                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={handleAnalyzeDocument}
                    className="flex-1 py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black text-xs font-bold shadow-lg shadow-[#d4af37]/20 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isAnalyzing ? 'Analizando documento...' : 'Extraer Datos de la Factura'}</span>
                  </button>
                </div>
              </div>
            )}

            {staticNoticeMsg && (
              <div className="p-3.5 bg-amber-950/35 border border-[#d4af37]/50 rounded-xl text-xs text-amber-100 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#d4af37] shrink-0 mt-0.5" />
                  <span>{staticNoticeMsg}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={initManualDraft}
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:brightness-110 text-black font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Ingresar datos manualmente aquí</span>
                  </button>
                  {onOpenManualBook && (
                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        onClose();
                        onOpenManualBook(targetBook);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#252438] hover:bg-[#32314a] border border-[#3b3855] text-amber-200 font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>Ir al Libro de {targetBook === 'COMPRAS' ? 'Compras' : 'Ventas'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 bg-red-950/40 border border-red-700/50 rounded-xl text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Right: Extracted Data Review */}
          <div className="bg-[#181726] border border-[#2e2d42] rounded-xl p-4 space-y-4">
            <div className="border-b border-[#2d2c40] pb-2 flex justify-between items-center text-xs">
              <span className="font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#d4af37]" />
                Datos Fiscales del Comprobante
              </span>
              {extractedData && (
                <span className="bg-emerald-950 text-emerald-300 border border-emerald-600/50 text-[10px] px-1.5 py-0.5 rounded font-bold">
                  {extractedData.isManualDraft ? '✓ Registro Manual Activo' : '✓ Lectura Óptica Completada'}
                </span>
              )}
            </div>

            {!extractedData ? (
              <div className="py-12 text-center text-gray-500 text-xs space-y-3">
                <Sparkles className="w-8 h-8 text-[#d4af37]/40 mx-auto" />
                <p>Adjunte o capture la factura y presione "Extraer Datos".</p>
                <p className="text-[11px] text-gray-600">
                  También puede ingresar los datos fiscales manualmente en cualquier momento.
                </p>
                <div className="pt-1 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={initManualDraft}
                    className="px-3.5 py-2 rounded-lg bg-[#222134] hover:bg-[#2c2a42] border border-[#d4af37]/40 text-amber-200 text-[11px] font-semibold cursor-pointer"
                  >
                    Ingresar Comprobante Manualmente
                  </button>
                  {onOpenManualBook && (
                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        onClose();
                        onOpenManualBook(targetBook);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#161522] hover:bg-[#212034] border border-[#3b3855] text-gray-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Ir a Libros IVA
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs animate-fade-in">
                {extractedData.explanation && (
                  <div className="p-2.5 bg-[#12121c] rounded-lg border border-[#2b2a3d] text-[11px] text-gray-300 italic">
                    "{extractedData.explanation}"
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-gray-400 block mb-0.5">RIF de la Contraparte:</label>
                    <input
                      type="text"
                      value={extractedData.partyRif || ''}
                      onChange={(e) =>
                        setExtractedData({ ...extractedData, partyRif: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-amber-200 font-mono-numbers uppercase font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">Fecha Emisión:</label>
                    <input
                      type="date"
                      value={extractedData.date || ''}
                      onChange={(e) => setExtractedData({ ...extractedData, date: e.target.value })}
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white font-mono-numbers"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-gray-400 block mb-0.5">Razón Social / Nombre:</label>
                  <input
                    type="text"
                    value={extractedData.partyName || ''}
                    onChange={(e) =>
                      setExtractedData({ ...extractedData, partyName: e.target.value })
                    }
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-gray-400 block mb-0.5">N° Factura:</label>
                    <input
                      type="text"
                      value={extractedData.invoiceNumber || ''}
                      onChange={(e) =>
                        setExtractedData({ ...extractedData, invoiceNumber: e.target.value })
                      }
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white font-mono-numbers"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">N° Control:</label>
                    <input
                      type="text"
                      value={extractedData.controlNumber || ''}
                      onChange={(e) =>
                        setExtractedData({ ...extractedData, controlNumber: e.target.value })
                      }
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white font-mono-numbers"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">Serie:</label>
                    <input
                      type="text"
                      value={extractedData.series || 'A'}
                      onChange={(e) =>
                        setExtractedData({ ...extractedData, series: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-amber-300 font-mono-numbers uppercase text-center font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-[#12121c] p-2.5 rounded-lg border border-[#29283c]">
                  <div>
                    <label className="text-gray-400 block mb-0.5">Base 16% (Bs.):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={extractedData.baseGeneral || 0}
                      onChange={(e) =>
                        setExtractedData({
                          ...extractedData,
                          baseGeneral: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full bg-[#08080c] border border-[#37354f] rounded px-2 py-1 text-emerald-300 font-mono-numbers font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">IVA 16% (Bs.):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={extractedData.vatGeneral || 0}
                      onChange={(e) =>
                        setExtractedData({
                          ...extractedData,
                          vatGeneral: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full bg-[#08080c] border border-[#37354f] rounded px-2 py-1 text-amber-300 font-mono-numbers font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">Total con IVA (Bs.):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={extractedData.totalWithVat || 0}
                      onChange={(e) =>
                        setExtractedData({
                          ...extractedData,
                          totalWithVat: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full bg-[#08080c] border border-[#d4af37] rounded px-2 py-1 text-[#f5de8f] font-mono-numbers font-bold"
                    />
                  </div>
                </div>

                {/* Retención */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-gray-400 block mb-0.5">Retención IVA (Bs.):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={extractedData.vatRetained || 0}
                      onChange={(e) =>
                        setExtractedData({
                          ...extractedData,
                          vatRetained: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-emerald-400 font-mono-numbers"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">N° Comprobante:</label>
                    <input
                      type="text"
                      value={extractedData.retentionVoucherNumber || ''}
                      onChange={(e) =>
                        setExtractedData({
                          ...extractedData,
                          retentionVoucherNumber: e.target.value,
                        })
                      }
                      placeholder="20261000000045"
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white font-mono-numbers"
                    />
                  </div>
                </div>

                {/* Inventory CPP Sync Panel for Purchases */}
                {(extractedData.book || targetBook) === 'COMPRAS' && onSaveInventoryItem && (
                  <div className="bg-[#111722] border border-emerald-600/40 rounded-xl p-3 space-y-2.5 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncInventory}
                        onChange={(e) => setSyncInventory(e.target.checked)}
                        className="rounded border-[#3b3855] text-emerald-500"
                      />
                      <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="font-bold text-emerald-300">
                        Actualizar Inventario y Costo Promedio (CPP) con esta compra
                      </span>
                    </label>

                    {syncInventory && (() => {
                      const baseCost =
                        (Number(extractedData.baseGeneral) || 0) +
                        (Number(extractedData.baseReduced) || 0) +
                        (Number(extractedData.baseAdditional) || 0) +
                        (Number(extractedData.exemptAmount) || 0);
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
                              className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1.5 text-white text-xs"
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
                              <label className="text-[10px] text-gray-400 block">
                                Cantidad Comprada:
                              </label>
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
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!extractedData}
            onClick={handleConfirmAndSave}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black text-xs font-bold shadow-lg shadow-[#d4af37]/30 flex items-center gap-2 cursor-pointer transition-all"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirmar y Registrar Factura en {targetBook}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
