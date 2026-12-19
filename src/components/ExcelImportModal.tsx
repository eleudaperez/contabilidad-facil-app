/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Layers,
  HelpCircle,
  Eye,
  RefreshCw,
  X,
  Download,
  AlertCircle,
  FileText,
  RotateCcw,
  Check,
  Building,
  DollarSign,
  ShieldAlert,
  Info,
} from 'lucide-react';
import {
  Company,
  FiscalInvoice,
  InventoryItem,
  JournalEntry,
  InvoiceImportBatch,
} from '../types/accounting';
import {
  InvoiceImportService,
  RawParsedInvoiceRow,
  ImportValidationSummary,
  DIGITAL_INVOICING_ENFORCEMENT_DATE,
} from '../services/InvoiceImportService';
import { StorageService } from '../services/storageService';

interface Props {
  isOpen: boolean;
  activeCompany: Company;
  bcvRate: number;
  initialTarget?: 'VENTAS' | 'COMPRAS' | 'INVENTARIO' | 'DIARIO';
  existingInvoices?: FiscalInvoice[];
  onClose: () => void;
  onImportInvoices: (invoices: FiscalInvoice[], batch?: InvoiceImportBatch) => void;
  onImportInventory?: (items: InventoryItem[]) => void;
  onImportJournalEntries?: (entries: JournalEntry[]) => void;
  onUndoBatch?: (batchId: string) => void;
}

type ImportTarget = 'VENTAS' | 'COMPRAS' | 'INVENTARIO' | 'DIARIO';

interface FieldDefinition {
  key: string;
  label: string;
  required: boolean;
  synonyms: string[];
  isIdentifier?: boolean;
}

const TARGET_FIELDS: Record<ImportTarget, FieldDefinition[]> = {
  VENTAS: [
    { key: 'fecha', label: 'Fecha de Operación', required: true, synonyms: ['fecha', 'f_emision', 'date', 'emision', 'dia'] },
    { key: 'tipo', label: 'Tipo (Venta/Compra)', required: false, synonyms: ['tipo', 'operacion', 'tipo_doc', 'libro'] },
    { key: 'serie', label: 'Serie de Facturación', required: false, synonyms: ['serie', 'pto_emision', 'sucursal'] },
    { key: 'factura', label: 'N° de Factura', required: true, synonyms: ['factura', 'numero_factura', 'nro_factura', 'num_factura', 'numero', 'n_factura', 'documento'], isIdentifier: true },
    { key: 'control', label: 'N° de Control', required: false, synonyms: ['control', 'numero_control', 'nro_control', 'num_control', 'n_control'], isIdentifier: true },
    { key: 'rif', label: 'RIF del Cliente', required: true, synonyms: ['rif', 'rif_tercero', 'r.i.f', 'rif_cliente', 'cedula_rif', 'identificacion'], isIdentifier: true },
    { key: 'nombre', label: 'Nombre o Razón Social', required: true, synonyms: ['nombre', 'nombre_tercero', 'razon_social', 'cliente', 'comprador'] },
    { key: 'base', label: 'Base Imponible 16%', required: false, synonyms: ['base', 'base_imponible', 'base_16', 'subtotal', 'monto_gravado'] },
    { key: 'alicuota', label: 'Alícuota IVA (%)', required: false, synonyms: ['alicuota', 'tasa_iva', 'porcentaje_iva', 'porcentaje'] },
    { key: 'exento', label: 'Monto Exento / Exonerado', required: false, synonyms: ['exento', 'monto_exento', 'exenta', 'no_sujeto', 'exonerado'] },
    { key: 'iva', label: 'Impuesto IVA 16%', required: false, synonyms: ['iva', 'impuesto', 'iva_16', 'debito_fiscal', 'iva_general'] },
    { key: 'retencion', label: 'IVA Retenido (Soportado)', required: false, synonyms: ['retencion', 'retencion_iva', 'ret_iva', 'iva_retenido'] },
    { key: 'total', label: 'Total Factura con IVA', required: false, synonyms: ['total', 'monto_total', 'total_con_iva', 'total_factura', 'monto', 'importe'] },
    { key: 'moneda', label: 'Moneda (VES / USD)', required: false, synonyms: ['moneda', 'currency', 'divisa'] },
    { key: 'tasa_cambio', label: 'Tasa de Cambio (Opcional)', required: false, synonyms: ['tasa_cambio', 'tasa', 'tasa_bcv', 'tipo_cambio', 'cambio'] },
    { key: 'medio', label: 'Medio de Emisión', required: false, synonyms: ['medio_emision', 'medio', 'sistema', 'dispositivo', 'origen'] },
  ],
  COMPRAS: [
    { key: 'fecha', label: 'Fecha de Operación', required: true, synonyms: ['fecha', 'f_emision', 'date', 'emision', 'dia'] },
    { key: 'tipo', label: 'Tipo (Venta/Compra)', required: false, synonyms: ['tipo', 'operacion', 'tipo_doc', 'libro'] },
    { key: 'serie', label: 'Serie de Facturación', required: false, synonyms: ['serie', 'pto_emision'] },
    { key: 'factura', label: 'N° Factura Proveedor', required: true, synonyms: ['factura', 'numero_factura', 'nro_factura', 'num_factura', 'numero'], isIdentifier: true },
    { key: 'control', label: 'N° de Control', required: false, synonyms: ['control', 'numero_control', 'nro_control', 'num_control'], isIdentifier: true },
    { key: 'rif', label: 'RIF del Proveedor', required: true, synonyms: ['rif', 'rif_tercero', 'r.i.f', 'rif_proveedor', 'cedula_rif'], isIdentifier: true },
    { key: 'nombre', label: 'Nombre o Razón Social Proveedor', required: true, synonyms: ['nombre', 'nombre_tercero', 'razon_social', 'proveedor', 'vendedor'] },
    { key: 'base', label: 'Base Imponible 16%', required: false, synonyms: ['base', 'base_imponible', 'base_16', 'subtotal', 'monto_gravado'] },
    { key: 'alicuota', label: 'Alícuota IVA (%)', required: false, synonyms: ['alicuota', 'tasa_iva', 'porcentaje_iva'] },
    { key: 'exento', label: 'Monto Exento / Exonerado', required: false, synonyms: ['exento', 'monto_exento', 'exenta', 'no_sujeto'] },
    { key: 'iva', label: 'Crédito Fiscal IVA 16%', required: false, synonyms: ['iva', 'impuesto', 'iva_16', 'credito_fiscal'] },
    { key: 'retencion', label: 'IVA Retenido (Enterado)', required: false, synonyms: ['retencion', 'retencion_iva', 'ret_iva', 'iva_retenido'] },
    { key: 'total', label: 'Total Factura con IVA', required: false, synonyms: ['total', 'monto_total', 'total_con_iva', 'total_factura', 'monto'] },
    { key: 'moneda', label: 'Moneda (VES / USD)', required: false, synonyms: ['moneda', 'currency', 'divisa'] },
    { key: 'tasa_cambio', label: 'Tasa de Cambio (Opcional)', required: false, synonyms: ['tasa_cambio', 'tasa', 'tasa_bcv', 'tipo_cambio'] },
    { key: 'medio', label: 'Medio de Emisión', required: false, synonyms: ['medio_emision', 'medio', 'sistema', 'dispositivo'] },
  ],
  INVENTARIO: [
    { key: 'sku', label: 'Código SKU / Referencia', required: true, synonyms: ['sku', 'codigo', 'cod', 'item', 'referencia'] },
    { key: 'nombre', label: 'Descripción / Nombre Producto', required: true, synonyms: ['nombre', 'descripcion', 'producto', 'articulo', 'detalle'] },
    { key: 'categoria', label: 'Categoría / Rubro', required: false, synonyms: ['categoria', 'grupo', 'rubro', 'tipo', 'linea'] },
    { key: 'unidad', label: 'Unidad de Medida', required: false, synonyms: ['unidad', 'medida', 'presentacion', 'u'] },
    { key: 'stock', label: 'Stock Actual / Cantidad', required: true, synonyms: ['stock', 'cantidad', 'existencia', 'cant', 'unidades'] },
    { key: 'costo', label: 'Costo Unitario (CPP Bs.)', required: true, synonyms: ['costo', 'costo_unitario', 'cpp', 'costo_promedio', 'precio_costo'] },
    { key: 'precio', label: 'Precio de Venta (Bs.)', required: false, synonyms: ['precio', 'precio_venta', 'pvp', 'venta'] },
    { key: 'exento', label: '¿Es Exento de IVA?', required: false, synonyms: ['exento', 'iva_exento', 'tasa_cero', 'alimento'] },
  ],
  DIARIO: [
    { key: 'asiento', label: 'N° Asiento', required: false, synonyms: ['asiento', 'num_asiento', 'nro_asiento', 'id_asiento'] },
    { key: 'fecha', label: 'Fecha', required: true, synonyms: ['fecha', 'date', 'dia'] },
    { key: 'descripcion', label: 'Descripción / Concepto', required: true, synonyms: ['descripcion', 'concepto', 'detalle', 'glosa'] },
    { key: 'cuenta_codigo', label: 'Código de Cuenta', required: false, synonyms: ['cuenta_codigo', 'codigo', 'cod_cuenta', 'cuenta'] },
    { key: 'cuenta_nombre', label: 'Nombre de Cuenta Contable', required: true, synonyms: ['cuenta_nombre', 'nombre_cuenta', 'cuenta', 'titulo'] },
    { key: 'debe', label: 'Debe (Bs.)', required: true, synonyms: ['debe', 'debito', 'cargos'] },
    { key: 'haber', label: 'Haber (Bs.)', required: true, synonyms: ['haber', 'credito', 'abonos'] },
    { key: 'ref', label: 'Documento Ref.', required: false, synonyms: ['ref', 'documento', 'comprobante'] },
  ],
};

export const ExcelImportModal: React.FC<Props> = ({
  isOpen,
  activeCompany,
  bcvRate,
  initialTarget = 'VENTAS',
  existingInvoices = [],
  onClose,
  onImportInvoices,
  onImportInventory,
  onImportJournalEntries,
  onUndoBatch,
}) => {
  const [target, setTarget] = useState<ImportTarget>(initialTarget);
  const [step, setStep] = useState<'upload' | 'mapping' | 'preview' | 'summary'>('upload');
  const [fileName, setFileName] = useState('');
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({}); // fieldKey -> excelHeader

  // Parsed invoice rows with validation
  const [parsedInvoiceRows, setParsedInvoiceRows] = useState<RawParsedInvoiceRow[]>([]);
  const [duplicateHandling, setDuplicateHandling] = useState<'skip' | 'replace'>('skip');
  const [generateJournalEntries, setGenerateJournalEntries] = useState<boolean>(true);
  const [onlyValidRows, setOnlyValidRows] = useState<boolean>(true);

  // Summary result state
  const [lastBatch, setLastBatch] = useState<InvoiceImportBatch | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [showUndoConfirm, setShowUndoConfirm] = useState(false);

  useEffect(() => {
    setTarget(initialTarget);
    setStep('upload');
    setModalError(null);
    setShowUndoConfirm(false);
  }, [initialTarget, isOpen]);

  if (!isOpen) return null;

  // File Upload handler (supports .xlsx and .csv)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setModalError(null);
    setFileName(file.name);
    const reader = new FileReader();

    reader.onerror = () => {
      setModalError('No se pudo leer el archivo seleccionado desde el dispositivo.');
    };

    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        setWorkbook(wb);
        setSheetNames(wb.SheetNames);
        const firstSheet = wb.SheetNames[0];
        setSelectedSheet(firstSheet);
        parseSheet(wb, firstSheet);
      } catch (err) {
        console.error('Error reading file:', err);
        setModalError('No se pudo procesar el archivo. Verifique que sea un archivo válido .xlsx o .csv.');
      }
    };

    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const parseSheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;

    const jsonData = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
    if (jsonData.length === 0) {
      setModalError('La hoja seleccionada está vacía.');
      return;
    }

    // Find header row
    let headerRowIdx = 0;
    for (let i = 0; i < Math.min(jsonData.length, 10); i++) {
      const row = jsonData[i];
      if (row && row.filter((c) => typeof c === 'string' && c.trim().length > 0).length >= 2) {
        headerRowIdx = i;
        break;
      }
    }

    const headers = (jsonData[headerRowIdx] || []).map((h, i) =>
      h ? String(h).trim() : `Columna_${i + 1}`
    );
    const rows = jsonData
      .slice(headerRowIdx + 1)
      .filter((r) => r.length > 0 && r.some((c) => c !== undefined && c !== ''));

    setRawHeaders(headers);
    setRawRows(rows);

    // Auto-map headers taking into account saved memory (REGLA 1.c)
    autoMapHeadersWithMemory(headers, target);
    setStep('mapping');
  };

  const autoMapHeadersWithMemory = (headers: string[], currentTarget: ImportTarget) => {
    const fields = TARGET_FIELDS[currentTarget];
    const initialMap: Record<string, string> = {};

    // First check user's saved mapping from previous import
    const saved = InvoiceImportService.getSavedMapping(currentTarget);

    fields.forEach((f) => {
      // 1. If user previously mapped this field and header exists in current file, use it
      if (saved && saved[f.key] && headers.includes(saved[f.key])) {
        initialMap[f.key] = saved[f.key];
        return;
      }

      // 2. Otherwise auto-match with synonyms
      const match = headers.find((h) => {
        const lowerH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        return f.synonyms.some((syn) => {
          const lowerSyn = syn.toLowerCase().replace(/[^a-z0-9]/g, '');
          return lowerH === lowerSyn || lowerH.includes(lowerSyn) || lowerSyn.includes(lowerH);
        });
      });

      initialMap[f.key] = match || '';
    });

    setColumnMap(initialMap);
  };

  // Change mapping and remember for next time (REGLA 1.c)
  const handleColumnMapChange = (fieldKey: string, excelCol: string) => {
    const newMap = { ...columnMap, [fieldKey]: excelCol };
    setColumnMap(newMap);
    InvoiceImportService.saveSavedMapping(target, newMap);
  };

  // Process rows into target records for preview & validation (REGLAS 1.d, 1.e, 2, 3)
  const handleGeneratePreview = () => {
    setModalError(null);
    const fields = TARGET_FIELDS[target];

    // Check required fields
    const missing = fields.filter((f) => f.required && !columnMap[f.key]);
    if (missing.length > 0) {
      setModalError(`Por favor asigne las columnas requeridas: ${missing.map((m) => m.label).join(', ')}`);
      return;
    }

    // Save remembered mapping
    InvoiceImportService.saveSavedMapping(target, columnMap);

    const headerIndexMap: Record<string, number> = {};
    rawHeaders.forEach((h, idx) => {
      headerIndexMap[h] = idx;
    });

    if (target === 'VENTAS' || target === 'COMPRAS') {
      const parsed: RawParsedInvoiceRow[] = [];

      rawRows.forEach((row, rowIdx) => {
        const getVal = (key: string) => {
          const hName = columnMap[key];
          if (!hName) return '';
          const colIdx = headerIndexMap[hName];
          return colIdx !== undefined ? row[colIdx] : '';
        };

        const rawData = {
          rowIndex: rowIdx + 1,
          fecha: getVal('fecha'),
          tipo: getVal('tipo') || target,
          serie: getVal('serie'),
          factura: getVal('factura'),
          control: getVal('control'),
          rif: getVal('rif'),
          nombre: getVal('nombre'),
          base: getVal('base'),
          alicuota: getVal('alicuota'),
          exento: getVal('exento'),
          iva: getVal('iva'),
          retencion: getVal('retencion'),
          moneda: getVal('moneda'),
          tasa_cambio: getVal('tasa_cambio'),
          medio: getVal('medio'),
          total: getVal('total'),
        };

        const enriched = InvoiceImportService.validateAndEnrichRow(
          rawData,
          target,
          existingInvoices,
          activeCompany.defaultInvoicingMethod
        );

        parsed.push(enriched);
      });

      if (parsed.length === 0) {
        setModalError('No se encontraron filas con datos para procesar.');
        return;
      }

      setParsedInvoiceRows(parsed);
      setStep('preview');
    }
  };

  // Validation metrics summary
  const summary: ImportValidationSummary = React.useMemo(() => {
    const totalRows = parsedInvoiceRows.length;
    const errorRows = parsedInvoiceRows.filter((r) => r.hasErrors).length;
    const warningRows = parsedInvoiceRows.filter((r) => r.hasWarnings && !r.hasErrors).length;
    const duplicateRows = parsedInvoiceRows.filter((r) => r.isDuplicate).length;
    const validRows = parsedInvoiceRows.filter((r) => !r.hasErrors).length;

    const applicableRows = parsedInvoiceRows.filter((r) => (onlyValidRows ? !r.hasErrors : true));
    const totalBaseVES = applicableRows.reduce(
      (sum, r) => sum + (r.currency === 'USD' && r.rateUsed > 0 ? r.baseGeneral * r.rateUsed : r.baseGeneral),
      0
    );
    const totalVatVES = applicableRows.reduce(
      (sum, r) => sum + (r.currency === 'USD' && r.rateUsed > 0 ? r.vatGeneral * r.rateUsed : r.vatGeneral),
      0
    );
    const totalWithVatVES = applicableRows.reduce((sum, r) => sum + (r.convertedTotalVES ?? r.totalWithVat), 0);

    return {
      totalRows,
      validRows,
      errorRows,
      warningRows,
      duplicateRows,
      totalBaseVES,
      totalVatVES,
      totalWithVatVES,
    };
  }, [parsedInvoiceRows, onlyValidRows]);

  // Execute import & generate entries + batch record (REGLAS 1.e, 4.a, 4.b)
  const handleExecuteImport = () => {
    const batchId = `batch-${Date.now()}`;
    const invoiceRecords: FiscalInvoice[] = [];
    const generatedJournalEntryIds: string[] = [];

    let skippedCount = 0;
    let replacedCount = 0;

    parsedInvoiceRows.forEach((row, idx) => {
      // 1. Skip rows with errors if onlyValidRows is true
      if (row.hasErrors && onlyValidRows) {
        skippedCount++;
        return;
      }

      // 2. Handle duplicates
      if (row.isDuplicate) {
        if (duplicateHandling === 'skip') {
          skippedCount++;
          return;
        } else {
          row.duplicateAction = 'replace';
          replacedCount++;
        }
      }

      // 3. Convert to FiscalInvoice
      const inv = InvoiceImportService.convertRowToFiscalInvoice(
        row,
        activeCompany.id,
        batchId,
        existingInvoices.length + invoiceRecords.length + 1
      );

      // 4. Generate journal entry if requested (REGLA 4.a)
      if (generateJournalEntries) {
        // Save invoice first so generator finds it
        StorageService.saveInvoice(inv);
        const je = StorageService.generateJournalEntryForInvoice(inv.id);
        if (je) {
          inv.journalEntryId = je.id;
          generatedJournalEntryIds.push(je.id);
        }
      }

      invoiceRecords.push(inv);
    });

    if (invoiceRecords.length === 0) {
      setModalError('No se importó ninguna factura (todas fueron omitidas por errores o por ser duplicadas).');
      return;
    }

    const batchTotalBase = invoiceRecords.reduce((sum, i) => sum + i.baseGeneral, 0);
    const batchTotalVat = invoiceRecords.reduce((sum, i) => sum + i.vatGeneral, 0);
    const batchTotalWithVat = invoiceRecords.reduce((sum, i) => sum + i.totalWithVat, 0);

    const batchRecord: InvoiceImportBatch = {
      id: batchId,
      companyId: activeCompany.id,
      importedAt: new Date().toISOString(),
      fileName: fileName || 'Importación Excel',
      book: target === 'COMPRAS' ? 'COMPRAS' : 'VENTAS',
      invoicesCount: invoiceRecords.length,
      skippedCount,
      replacedCount,
      totalBaseVES: batchTotalBase,
      totalVatVES: batchTotalVat,
      totalWithVatVES: batchTotalWithVat,
      invoiceIds: invoiceRecords.map((i) => i.id),
      journalEntryIds: generatedJournalEntryIds,
    };

    // Save batch in storage
    StorageService.saveImportBatch(batchRecord);
    setLastBatch(batchRecord);

    // Notify parent
    onImportInvoices(invoiceRecords, batchRecord);

    // Switch to summary view
    setModalError(null);
    setShowUndoConfirm(false);
    setStep('summary');
  };

  // Undo current batch action (REGLA 4.b)
  const handleUndoCurrentBatch = () => {
    if (!lastBatch) return;
    StorageService.undoImportBatch(lastBatch.id);
    if (onUndoBatch) onUndoBatch(lastBatch.id);
    setShowUndoConfirm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#12121a] border border-[#d4af37]/60 rounded-2xl w-full max-w-4xl p-5 sm:p-6 shadow-2xl text-white space-y-5 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#242436] pb-3.5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#8a6e1a] text-black shadow-md">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif-cpa text-lg font-bold text-white tracking-wide">
                Importador Inteligente de Facturas (Excel & CSV)
              </h3>
              <p className="text-xs text-gray-400">
                Empresa destino: <strong className="text-amber-300">{activeCompany.name}</strong> • RIF:{' '}
                <strong className="text-white font-mono-numbers">{activeCompany.rif}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#1a1a26] text-gray-400 hover:text-white hover:bg-[#252538] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {modalError && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{modalError}</span>
            </div>
            <button
              type="button"
              onClick={() => setModalError(null)}
              className="text-rose-300 hover:text-white text-[11px] font-semibold"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Stepper bar */}
        <div className="bg-[#171724] p-3 rounded-xl border border-[#2b2b3e] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-gray-400 font-medium">Libro fiscal destino:</span>
            <select
              value={target}
              disabled={step !== 'upload'}
              onChange={(e) => {
                const newT = e.target.value as ImportTarget;
                setTarget(newT);
                if (rawHeaders.length > 0) autoMapHeadersWithMemory(rawHeaders, newT);
              }}
              className="bg-[#101016] border border-[#3b3855] text-amber-300 font-bold rounded-lg px-2.5 py-1 focus:outline-none"
            >
              <option value="VENTAS">Libro de Ventas (Facturas emitidas)</option>
              <option value="COMPRAS">Libro de Compras (Facturas recibidas)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-mono-numbers">
            <span
              className={`px-2 py-0.5 rounded ${
                step === 'upload' ? 'bg-[#d4af37] text-black font-bold' : 'text-gray-400'
              }`}
            >
              1. Archivo & Plantilla
            </span>
            <span className="text-gray-600">→</span>
            <span
              className={`px-2 py-0.5 rounded ${
                step === 'mapping' ? 'bg-[#d4af37] text-black font-bold' : 'text-gray-400'
              }`}
            >
              2. Mapeo Columnas
            </span>
            <span className="text-gray-600">→</span>
            <span
              className={`px-2 py-0.5 rounded ${
                step === 'preview' ? 'bg-[#d4af37] text-black font-bold' : 'text-gray-400'
              }`}
            >
              3. Validación & Asientos
            </span>
          </div>
        </div>

        {/* STEP 1: UPLOAD & DOWNLOAD TEMPLATES (REGLAS 1.a & 1.b) */}
        {step === 'upload' && (
          <div className="space-y-4">
            {/* Download Template Banner (REGLA 1.b) */}
            <div className="bg-[#1b1912] border border-amber-600/40 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="font-bold text-amber-300 text-xs flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-amber-400" />
                  Plantilla Oficial de Facturación para Importar
                </span>
                <p className="text-[11px] text-gray-300 leading-relaxed">
                  Descargue la plantilla estandarizada con las 15 columnas requeridas: fecha, tipo, serie, factura,
                  control, RIF, nombre, base imponible, alícuota, exento, IVA, retención, moneda, tasa y medio de emisión.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => InvoiceImportService.downloadTemplate('xlsx')}
                  className="px-3 py-1.5 rounded-lg bg-[#2b2413] hover:bg-[#3d3318] border border-amber-500/50 text-amber-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
                  <span>Plantilla .xlsx</span>
                </button>
                <button
                  type="button"
                  onClick={() => InvoiceImportService.downloadTemplate('csv')}
                  className="px-3 py-1.5 rounded-lg bg-[#1f222e] hover:bg-[#2b2f40] border border-blue-500/40 text-blue-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                  <span>Plantilla .csv</span>
                </button>
              </div>
            </div>

            {/* Drag & Drop File Input */}
            <label className="border-2 border-dashed border-[#3a3952] hover:border-[#d4af37] rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-[#151421]/60 hover:bg-[#181726] transition-all group">
              <div className="p-4 rounded-full bg-[#242236] group-hover:bg-[#d4af37]/20 text-[#d4af37] transition-colors">
                <Upload className="w-8 h-8" />
              </div>
              <div className="text-center space-y-1">
                <span className="text-sm font-semibold text-white block">
                  Haga clic para seleccionar o arrastre su archivo Excel o CSV
                </span>
                <span className="text-xs text-gray-400 block">
                  Soporta facturas exportadas desde SENIAT, Saint, Profit Plus, Valery, Gala o Excel propio
                </span>
              </div>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {/* Venezuelan Format Guarantees (REGLAS 2.a & 2.b) */}
            <div className="p-3.5 bg-[#171624] border border-[#2d2c42] rounded-xl text-xs text-gray-300 space-y-1.5">
              <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>Normas de lectura de datos venezolanos incorporadas:</span>
              </div>
              <ul className="text-[11px] text-gray-400 space-y-1 list-disc pl-4 leading-relaxed">
                <li>
                  <strong className="text-white">Punto para miles y coma para decimales:</strong> Se interpretan montos
                  como <span className="font-mono text-amber-200">Bs. 1.500,75</span> y se avisa si una celda es ambigua.
                </li>
                <li>
                  <strong className="text-white">Aislamiento de identificadores:</strong> RIFs, cédulas, números de factura
                  y números de control nunca son tratados como montos numéricos.
                </li>
                <li>
                  <strong className="text-white">Tasa oficial BCV automática:</strong> Las operaciones en moneda extranjera
                  se convierten a la tasa de la fecha de cada factura histórica registrada en el sistema.
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* STEP 2: COLUMN MAPPING SCREEN & MEMORY (REGLA 1.c) */}
        {step === 'mapping' && (
          <div className="space-y-4 text-xs animate-fade-in">
            {sheetNames.length > 1 && (
              <div className="flex items-center gap-2 bg-[#181824] p-2.5 rounded-xl border border-[#2e2d42]">
                <span className="text-gray-400">Hoja a procesar:</span>
                <select
                  value={selectedSheet}
                  onChange={(e) => {
                    setSelectedSheet(e.target.value);
                    if (workbook) parseSheet(workbook, e.target.value);
                  }}
                  className="bg-[#0e0e14] border border-[#3b3855] text-amber-200 rounded px-2 py-1 font-semibold"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-gray-500">({rawRows.length} filas detectadas)</span>
              </div>
            )}

            <div className="p-3 bg-[#1e1a12] border border-[#d4af37]/40 rounded-xl text-amber-200 flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <span>
                  Indique a qué campo corresponde cada columna de su archivo. El sistema recordará su configuración para
                  próximas importaciones. Las columnas que no apliquen pueden dejarse vacías.
                </span>
              </div>
            </div>

            {/* Mapping Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto p-1">
              {TARGET_FIELDS[target].map((field) => (
                <div
                  key={field.key}
                  className={`p-3 bg-[#161624] border rounded-xl space-y-1.5 ${
                    field.required && !columnMap[field.key]
                      ? 'border-red-600/50'
                      : 'border-[#2d2c42]'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <label className="font-semibold text-white flex items-center gap-1.5">
                      <span>{field.label}</span>
                      {field.required && <span className="text-red-400 text-[10px] font-bold">*Requerido</span>}
                    </label>
                  </div>

                  <select
                    value={columnMap[field.key] || ''}
                    onChange={(e) => handleColumnMapChange(field.key, e.target.value)}
                    className="w-full bg-[#0c0c12] border border-[#37354f] focus:border-[#d4af37] rounded-lg px-2.5 py-1.5 text-amber-200 text-xs font-medium"
                  >
                    <option value="">-- No asignar / Dejar vacío --</option>
                    {rawHeaders.map((header) => (
                      <option key={header} value={header}>
                        Columna: "{header}"
                      </option>
                    ))}
                  </select>

                  {/* Sample value preview from row 1 */}
                  {columnMap[field.key] && (
                    <div className="text-[10px] text-gray-400 font-mono-numbers truncate">
                      Muestra fila 1: "{rawRows[0]?.[rawHeaders.indexOf(columnMap[field.key])] ?? '-'}"
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 text-xs font-medium transition-colors"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={handleGeneratePreview}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold shadow-lg shadow-[#d4af37]/20 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <span>Validar y Previsualizar Facturas</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: PREVIEW, RED PROBLEMS, DUPLICATE HANDLING & AUTOMATIC ENTRIES (REGLAS 1.d, 1.e, 3, 4.a) */}
        {step === 'preview' && (
          <div className="space-y-4 text-xs animate-fade-in">
            {/* KPI Metrics of Preview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#171724] border border-[#2b2b3e] rounded-xl p-2.5">
                <span className="text-[10px] text-gray-400">Total Filas Leídas</span>
                <div className="text-base font-bold text-white font-mono-numbers">{summary.totalRows}</div>
              </div>

              <div
                className={`border rounded-xl p-2.5 ${
                  summary.errorRows > 0 ? 'bg-red-950/40 border-red-700/60' : 'bg-[#171724] border-[#2b2b3e]'
                }`}
              >
                <span className={`text-[10px] ${summary.errorRows > 0 ? 'text-red-300 font-bold' : 'text-gray-400'}`}>
                  Filas con Problemas (Rojo)
                </span>
                <div
                  className={`text-base font-bold font-mono-numbers ${
                    summary.errorRows > 0 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {summary.errorRows}
                </div>
              </div>

              <div
                className={`border rounded-xl p-2.5 ${
                  summary.duplicateRows > 0 ? 'bg-amber-950/40 border-amber-700/60' : 'bg-[#171724] border-[#2b2b3e]'
                }`}
              >
                <span className="text-[10px] text-amber-300 font-medium">Facturas Duplicadas</span>
                <div className="text-base font-bold text-amber-300 font-mono-numbers">{summary.duplicateRows}</div>
              </div>

              <div className="bg-[#171724] border border-[#2b2b3e] rounded-xl p-2.5">
                <span className="text-[10px] text-emerald-300 font-medium">Total Facturación (Bs.)</span>
                <div className="text-sm font-bold text-emerald-400 font-mono-numbers truncate">
                  Bs. {summary.totalWithVatVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* DUPLICATE HANDLING SELECTOR (REGLA 1.e) */}
            {summary.duplicateRows > 0 && (
              <div className="p-3 bg-[#241a0d] border border-amber-600/60 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  <div>
                    <span className="font-bold text-xs">
                      Se detectaron {summary.duplicateRows} factura(s) que ya existen en el sistema (misma serie, número y RIF):
                    </span>
                    <p className="text-[11px] text-amber-300/80">Seleccione qué acción desea realizar con las duplicadas:</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="dupAction"
                      checked={duplicateHandling === 'skip'}
                      onChange={() => setDuplicateHandling('skip')}
                      className="accent-[#d4af37]"
                    />
                    <span>Omitir duplicadas</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="dupAction"
                      checked={duplicateHandling === 'replace'}
                      onChange={() => setDuplicateHandling('replace')}
                      className="accent-[#d4af37]"
                    />
                    <span className="font-semibold text-white">Reemplazar existentes</span>
                  </label>
                </div>
              </div>
            )}

            {/* AUTOMATIC JOURNAL ENTRIES TOGGLE (REGLA 4.a) */}
            <div className="bg-[#141b24] border border-blue-500/40 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-blue-200">
              <div className="space-y-0.5">
                <label className="flex items-center gap-2 font-bold text-xs text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateJournalEntries}
                    onChange={(e) => setGenerateJournalEntries(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#d4af37]"
                  />
                  <span>Generar automáticamente los asientos contables en el Libro Diario</span>
                </label>
                <p className="text-[11px] text-blue-300/80 pl-6">
                  Crea asientos equilibrados (Cuentas por Cobrar/Pagar, Ventas/Compras y Débito/Crédito Fiscal IVA 16%)
                  para que los libros, el diario y la declaración queden 100% cuadrados.
                </p>
              </div>

              <div className="pl-6 sm:pl-0">
                <label className="flex items-center gap-1.5 text-[11px] text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyValidRows}
                    onChange={(e) => setOnlyValidRows(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Ignorar filas rojas con errores</span>
                </label>
              </div>
            </div>

            {/* MOBILE CARD VIEW (for screens < 640px) */}
            <div className="sm:hidden space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {parsedInvoiceRows.map((row) => (
                <div
                  key={row.rowIndex}
                  className={`p-3 rounded-xl border transition-colors space-y-2 ${
                    row.hasErrors
                      ? 'bg-red-950/40 border-red-600/70'
                      : row.isDuplicate
                      ? 'bg-amber-950/30 border-amber-600/60'
                      : row.hasWarnings
                      ? 'bg-[#1b1a16] border-yellow-600/50'
                      : 'bg-[#12121c] border-[#2d2c42]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono-numbers">
                      <span className="font-bold text-[#d4af37]">#{row.rowIndex}</span>
                      <span className="text-gray-400">•</span>
                      <span className="text-gray-300">{row.operationDate}</span>
                    </div>

                    <div className="flex items-center gap-1">
                      {row.hasErrors ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-900/80 text-red-200 border border-red-500/50">
                          <AlertCircle className="w-3 h-3 text-red-300" />
                          <span>Error</span>
                        </span>
                      ) : row.isDuplicate ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-900/80 text-amber-200 border border-amber-500/50">
                          <AlertTriangle className="w-3 h-3 text-amber-400" />
                          <span>Duplicada ({duplicateHandling === 'skip' ? 'Omitir' : 'Reemplazar'})</span>
                        </span>
                      ) : row.hasWarnings ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-yellow-900/60 text-yellow-200 border border-yellow-600/50">
                          <Info className="w-3 h-3 text-yellow-400" />
                          <span>Observada</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40">
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Válida</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white truncate">{row.partyName}</p>
                      <p className="text-[11px] font-mono-numbers text-amber-300">RIF: {row.partyRif}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono-numbers text-gray-200">
                        {row.series}-{row.invoiceNumber}
                      </span>
                      {row.controlNumber && (
                        <p className="text-[10px] text-gray-400 font-mono-numbers">Ctrl: {row.controlNumber}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-[#0c0c14] p-2 rounded-lg text-[11px] font-mono-numbers">
                    <div>
                      <span className="text-[10px] text-gray-400 block font-sans">Base 16%</span>
                      <span className="text-emerald-300 font-medium">
                        Bs. {(row.currency === 'USD' && row.rateUsed > 0 ? row.baseGeneral * row.rateUsed : row.baseGeneral).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block font-sans">IVA 16%</span>
                      <span className="text-amber-300 font-medium">
                        Bs. {(row.currency === 'USD' && row.rateUsed > 0 ? row.vatGeneral * row.rateUsed : row.vatGeneral).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-gray-400 block font-sans">Total Bs.</span>
                      <span className="text-white font-bold">
                        Bs. {row.convertedTotalVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/5">
                    <span
                      className={`px-1.5 py-0.5 rounded border ${
                        row.invoicingMethodUsed === 'portal_app_seniat'
                          ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                          : row.invoicingMethodUsed === 'proveedor_tecnologico'
                          ? 'bg-blue-950/60 border-blue-500/40 text-blue-300'
                          : row.invoicingMethodUsed === 'maquina_fiscal'
                          ? 'bg-purple-950/60 border-purple-500/40 text-purple-300'
                          : 'bg-gray-800 border-gray-600 text-gray-300'
                      }`}
                    >
                      {row.invoicingMethodUsed === 'portal_app_seniat'
                        ? 'App SENIAT'
                        : row.invoicingMethodUsed === 'proveedor_tecnologico'
                        ? 'Prov. Tecnológico'
                        : row.invoicingMethodUsed === 'maquina_fiscal'
                        ? 'Máq. Fiscal'
                        : 'Forma Libre'}
                    </span>

                    {row.currency === 'USD' && (
                      <span className="text-blue-300">
                        ${(row.originalAmountUSD ?? row.totalWithVat).toFixed(2)} USD • Tasa: Bs. {row.rateUsed.toFixed(2)} ({row.isCustomRateFromFile ? 'Manual' : 'BCV'})
                      </span>
                    )}
                  </div>

                  {row.hasErrors && (
                    <div className="p-2 rounded bg-red-950/80 border border-red-600 text-red-200 text-[10px] space-y-0.5">
                      <div className="font-bold flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>Problemas detectados en esta fila:</span>
                      </div>
                      <p>{row.errorMessages.join(' • ')}</p>
                    </div>
                  )}
                  {row.hasWarnings && !row.hasErrors && (
                    <div className="p-1.5 rounded bg-yellow-950/60 border border-yellow-600/50 text-yellow-200 text-[10px]">
                      {row.warningMessages.join(' • ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* PREVIEW TABLE WITH RED HIGHLIGHT ON PROBLEM ROWS (for screens >= 640px) */}
            <div className="hidden sm:block border border-[#2d2c42] rounded-xl overflow-x-auto max-h-64 bg-[#0c0c12]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#181726] text-gray-400 border-b border-[#2d2c42] sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2.5">#</th>
                    <th className="py-2 px-2.5">Estado</th>
                    <th className="py-2 px-2.5">Fecha</th>
                    <th className="py-2 px-2.5">RIF</th>
                    <th className="py-2 px-2.5">Nombre / Razón Social</th>
                    <th className="py-2 px-2.5">Serie/Factura</th>
                    <th className="py-2 px-2.5 text-right">Base 16%</th>
                    <th className="py-2 px-2.5 text-right">IVA 16%</th>
                    <th className="py-2 px-2.5 text-right">Total (Bs.)</th>
                    <th className="py-2 px-2.5">Medio Emisión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1d2e]">
                  {parsedInvoiceRows.map((row) => (
                    <tr
                      key={row.rowIndex}
                      className={`transition-colors ${
                        row.hasErrors
                          ? 'bg-red-950/40 hover:bg-red-950/60 border-l-4 border-l-red-500'
                          : row.isDuplicate
                          ? 'bg-amber-950/30 hover:bg-amber-950/50 border-l-4 border-l-amber-500'
                          : row.hasWarnings
                          ? 'bg-[#1b1a16] hover:bg-[#24231f] border-l-4 border-l-yellow-600'
                          : 'hover:bg-[#14141e]'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-mono-numbers text-gray-400">{row.rowIndex}</td>

                      {/* Status / Issue Badges */}
                      <td className="py-2 px-2.5">
                        {row.hasErrors ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-900/80 text-red-200 border border-red-500/50">
                              <AlertCircle className="w-3 h-3 text-red-300" />
                              <span>Error</span>
                            </span>
                            <div className="text-[10px] text-red-300 font-sans max-w-[200px]">
                              {row.errorMessages.join(' • ')}
                            </div>
                          </div>
                        ) : row.isDuplicate ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-900/80 text-amber-200 border border-amber-500/50">
                            <AlertTriangle className="w-3 h-3 text-amber-400" />
                            <span>Duplicada ({duplicateHandling === 'skip' ? 'Omitir' : 'Reemplazar'})</span>
                          </span>
                        ) : row.hasWarnings ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-yellow-900/60 text-yellow-200 border border-yellow-600/50">
                              <Info className="w-3 h-3 text-yellow-400" />
                              <span>Observada</span>
                            </span>
                            <div className="text-[9px] text-yellow-300 font-sans max-w-[180px]">
                              {row.warningMessages[0]}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40">
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Válida</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2 px-2.5 font-mono-numbers text-gray-300 whitespace-nowrap">
                        {row.operationDate}
                      </td>

                      <td className="py-2 px-2.5 font-mono-numbers font-semibold text-amber-300 whitespace-nowrap">
                        {row.partyRif}
                      </td>

                      <td className="py-2 px-2.5 text-white truncate max-w-[150px]" title={row.partyName}>
                        {row.partyName}
                      </td>

                      <td className="py-2 px-2.5 font-mono-numbers text-gray-200 whitespace-nowrap">
                        <span className="text-amber-400 font-bold">{row.series}-</span>
                        <span>{row.invoiceNumber}</span>
                      </td>

                      <td className="py-2 px-2.5 text-right font-mono-numbers text-emerald-300">
                        Bs. {(row.currency === 'USD' && row.rateUsed > 0 ? row.baseGeneral * row.rateUsed : row.baseGeneral).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        {row.currency === 'USD' && (
                          <div className="text-[9px] text-gray-400 font-normal">
                            (${(row.baseGeneral).toFixed(2)} USD)
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2.5 text-right font-mono-numbers text-amber-300 font-semibold">
                        Bs. {(row.currency === 'USD' && row.rateUsed > 0 ? row.vatGeneral * row.rateUsed : row.vatGeneral).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        {row.currency === 'USD' && (
                          <div className="text-[9px] text-gray-400 font-normal">
                            (${(row.vatGeneral).toFixed(2)} USD)
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2.5 text-right font-mono-numbers font-bold text-white whitespace-nowrap">
                        Bs. {row.convertedTotalVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        {row.currency === 'USD' && (
                          <div className="text-[9px] text-blue-300 font-normal flex flex-col items-end">
                            <span>(orig. ${(row.originalAmountUSD ?? row.totalWithVat).toFixed(2)} USD)</span>
                            <span className="text-[8px] text-amber-300">
                              Tasa: Bs. {row.rateUsed.toFixed(2)} ({row.isCustomRateFromFile ? 'Manual archivo' : `BCV Oficial ${row.rateDateUsed}`})
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2.5 text-[10px] whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            row.invoicingMethodUsed === 'portal_app_seniat'
                              ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                              : row.invoicingMethodUsed === 'proveedor_tecnologico'
                              ? 'bg-blue-950/60 border-blue-500/40 text-blue-300'
                              : row.invoicingMethodUsed === 'maquina_fiscal'
                              ? 'bg-purple-950/60 border-purple-500/40 text-purple-300'
                              : 'bg-gray-800 border-gray-600 text-gray-300'
                          }`}
                        >
                          {row.invoicingMethodUsed === 'portal_app_seniat'
                            ? 'App SENIAT'
                            : row.invoicingMethodUsed === 'proveedor_tecnologico'
                            ? 'Prov. Tecnológico'
                            : row.invoicingMethodUsed === 'maquina_fiscal'
                            ? 'Máq. Fiscal'
                            : 'Forma Libre'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setStep('mapping')}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 text-xs font-medium transition-colors"
              >
                Volver a Mapeo
              </button>

              <button
                type="button"
                onClick={handleExecuteImport}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:brightness-110 text-white text-xs font-bold shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Confirmar e Importar (
                  {onlyValidRows ? summary.validRows : summary.totalRows} facturas)
                </span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: FINAL SUMMARY & AUDIT BATCH LOG (REGLA 4.b) */}
        {step === 'summary' && lastBatch && (
          <div className="space-y-4 text-xs animate-fade-in">
            <div className="p-4 bg-emerald-950/40 border border-emerald-500/60 rounded-2xl flex items-start gap-3.5 text-emerald-200">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-white font-serif-cpa">
                  ¡Importación Completada Exitosamente!
                </h4>
                <p className="text-xs text-gray-200">
                  Las facturas fueron registradas en el {lastBatch.book === 'VENTAS' ? 'Libro de Ventas' : 'Libro de Compras'} y los
                  asientos contables correspondientes quedaron vinculados en el Libro Diario.
                </p>
              </div>
            </div>

            {/* Summary statistics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#161622] border border-[#2b2a3d] rounded-xl p-3">
                <span className="text-[10px] text-gray-400">Facturas Importadas</span>
                <div className="text-lg font-bold text-emerald-400 font-mono-numbers mt-1">
                  {lastBatch.invoicesCount}
                </div>
              </div>

              <div className="bg-[#161622] border border-[#2b2a3d] rounded-xl p-3">
                <span className="text-[10px] text-gray-400">Facturas Omitidas</span>
                <div className="text-lg font-bold text-amber-300 font-mono-numbers mt-1">
                  {lastBatch.skippedCount}
                </div>
              </div>

              <div className="bg-[#161622] border border-[#2b2a3d] rounded-xl p-3">
                <span className="text-[10px] text-gray-400">Total Bases Imponibles</span>
                <div className="text-sm font-bold text-white font-mono-numbers mt-1 truncate">
                  Bs. {lastBatch.totalBaseVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </div>
              </div>

              <div className="bg-[#161622] border border-[#2b2a3d] rounded-xl p-3">
                <span className="text-[10px] text-gray-400">Total IVA Causado</span>
                <div className="text-sm font-bold text-[#d4af37] font-mono-numbers mt-1 truncate">
                  Bs. {lastBatch.totalVatVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* Batch undo information (REGLA 4.b) */}
            <div className="p-3.5 bg-[#19151c] border border-purple-500/40 rounded-xl space-y-3 text-purple-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-bold text-xs text-purple-300 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-purple-400" />
                    <span>Registro de auditoría del lote: {lastBatch.id}</span>
                  </div>
                  <p className="text-[11px] text-gray-300">
                    Si detecta algún error con el archivo subido, puede deshacer esta importación completa en cualquier momento.
                  </p>
                </div>

                {!showUndoConfirm && (
                  <button
                    type="button"
                    onClick={() => setShowUndoConfirm(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-600/60 text-red-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-red-400" />
                    <span>Deshacer esta importación</span>
                  </button>
                )}
              </div>

              {showUndoConfirm && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-rose-100">
                    ¿Confirmar? Se eliminarán las <strong>{lastBatch.invoicesCount}</strong> facturas y sus asientos asociados.
                  </span>
                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowUndoConfirm(false)}
                      className="px-2.5 py-1 rounded bg-[#242235] text-gray-300 font-medium"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleUndoCurrentBatch}
                      className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold"
                    >
                      Sí, Deshacer Lote
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] text-black text-xs font-bold shadow-md cursor-pointer"
              >
                Finalizar y Ver Libro
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
