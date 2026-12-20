/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Split,
  Plus,
  Trash2,
  Download,
  FileSpreadsheet,
  Printer,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Scale,
  RotateCcw,
  X,
  ArrowRight,
  Info,
  Factory,
} from 'lucide-react';
import { AccountCatalogItem, Company, JournalEntry, JournalLine } from '../types/accounting';
import { StorageService } from '../services/storageService';
import { BrandLogo } from './BrandLogo';

export type ProrationMethod = 'porcentaje' | 'fijo' | 'ponderado';

export interface ProrationItemRow {
  id: string;
  label: string;
  accountCode: string;
  percentage: number;
  fixedAmount: number;
  weight: number;
}

interface ComputedRow extends ProrationItemRow {
  computedPercent: number;
  computedAmountOrigin: number;
  computedAmountVES: number;
  computedAmountUSD: number;
}

interface Props {
  activeCompany: Company;
  bcvRate: number;
  canAccessGeneralLedger?: boolean;
  onSaveEntry: (entry: JournalEntry) => void;
  onNavigateToDiario?: () => void;
  onNavigateToProduction?: () => void;
  onNavigateToGuide?: () => void;
  onToast?: (msg: string) => void;
}

const round2 = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

const formatVES = (n: number): string =>
  `Bs. ${round2(n).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatUSD = (n: number): string =>
  `$ ${round2(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const buildDefaultRows = (): ProrationItemRow[] => [
  {
    id: 'pr-1',
    label: 'Tienda Principal / Ventas',
    accountCode: '6.1.01.02',
    percentage: 50,
    fixedAmount: 25000,
    weight: 120,
  },
  {
    id: 'pr-2',
    label: 'Almacén y Despacho',
    accountCode: '5.1.01.02',
    percentage: 30,
    fixedAmount: 15000,
    weight: 180,
  },
  {
    id: 'pr-3',
    label: 'Oficina Administrativa',
    accountCode: '6.1.01.03',
    percentage: 20,
    fixedAmount: 10000,
    weight: 60,
  },
];

export const ProrationModule: React.FC<Props> = ({
  activeCompany,
  bcvRate,
  canAccessGeneralLedger = true,
  onSaveEntry,
  onNavigateToDiario,
  onNavigateToProduction,
  onNavigateToGuide,
  onToast,
}) => {
  const safeRate = bcvRate > 0 && Number.isFinite(bcvRate) ? bcvRate : 896.1225;
  const draftStorageKey = `cf_prorrateo_draft_${activeCompany.id}`;

  const chartAccounts = useMemo<AccountCatalogItem[]>(() => {
    const all = StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType);
    return all.filter((a) => a.isActive && a.level >= 4);
  }, [activeCompany.id, activeCompany.businessType]);

  const expenseAndCostAccounts = useMemo(() => {
    const list = chartAccounts.filter(
      (a) => a.type === 'GASTOS' || a.type === 'COSTOS' || a.type === 'ACTIVO'
    );
    return list.length > 0 ? list : chartAccounts;
  }, [chartAccounts]);

  const paymentAccounts = useMemo(() => {
    const list = chartAccounts.filter(
      (a) =>
        a.code.startsWith('1.1.01') ||
        a.code.startsWith('2.1.01') ||
        a.type === 'ACTIVO' ||
        a.type === 'PASIVO'
    );
    return list.length > 0 ? list : chartAccounts;
  }, [chartAccounts]);

  const [description, setDescription] = useState<string>(
    'Distribución de alquiler mensual y gastos operativos compartidos'
  );
  const [operationDate, setOperationDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [method, setMethod] = useState<ProrationMethod>('porcentaje');
  const [currency, setCurrency] = useState<'VES' | 'USD'>('VES');
  const [totalAmountInput, setTotalAmountInput] = useState<number>(50000);
  const [weightUnit, setWeightUnit] = useState<string>('m²');
  const [creditAccountCode, setCreditAccountCode] = useState<string>('1.1.01.03');
  const [rows, setRows] = useState<ProrationItemRow[]>(() => buildDefaultRows());
  const [showJournalReviewModal, setShowJournalReviewModal] = useState(false);

  // Restore saved draft per active company
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) {
          setDescription(parsed.description || 'Distribución de gastos compartidos');
          setOperationDate(parsed.operationDate || new Date().toISOString().split('T')[0]);
          setMethod(parsed.method || 'porcentaje');
          setCurrency(parsed.currency === 'USD' ? 'USD' : 'VES');
          setTotalAmountInput(Number(parsed.totalAmountInput) || 0);
          setWeightUnit(parsed.weightUnit || 'm²');
          setCreditAccountCode(parsed.creditAccountCode || '1.1.01.03');
          setRows(parsed.rows);
          return;
        }
      }
    } catch {
      // Ignore malformed draft
    }

    setDescription('Distribución de alquiler mensual y gastos operativos compartidos');
    setOperationDate(new Date().toISOString().split('T')[0]);
    setMethod('porcentaje');
    setCurrency('VES');
    setTotalAmountInput(50000);
    setWeightUnit('m²');
    setCreditAccountCode(
      paymentAccounts.find((a) => a.code === '1.1.01.03')?.code ||
        paymentAccounts[0]?.code ||
        '1.1.01.01'
    );
    setRows(buildDefaultRows());
  }, [draftStorageKey]);

  // Persist draft locally (100% client-side)
  useEffect(() => {
    try {
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          description,
          operationDate,
          method,
          currency,
          totalAmountInput,
          weightUnit,
          creditAccountCode,
          rows,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftStorageKey,
    description,
    operationDate,
    method,
    currency,
    totalAmountInput,
    weightUnit,
    creditAccountCode,
    rows,
  ]);

  const targetTotalOrigin = Math.max(0, Number(totalAmountInput) || 0);
  const targetTotalVES =
    currency === 'USD' ? round2(targetTotalOrigin * safeRate) : round2(targetTotalOrigin);
  const targetTotalUSD =
    currency === 'USD'
      ? round2(targetTotalOrigin)
      : safeRate > 0
        ? round2(targetTotalOrigin / safeRate)
        : 0;

  // Real-time proration computation engine
  const calculation = useMemo(() => {
    const totalPctInput = round2(
      rows.reduce((sum, r) => sum + Math.max(0, Number(r.percentage) || 0), 0)
    );
    const totalWeightInput = rows.reduce((sum, r) => sum + Math.max(0, Number(r.weight) || 0), 0);
    const totalFixedInput = round2(
      rows.reduce((sum, r) => sum + Math.max(0, Number(r.fixedAmount) || 0), 0)
    );

    const computedRows: ComputedRow[] = rows.map((row) => {
      let pct = 0;
      let amtOrigin = 0;

      if (method === 'porcentaje') {
        pct = Math.max(0, Number(row.percentage) || 0);
        amtOrigin = round2((targetTotalOrigin * pct) / 100);
      } else if (method === 'fijo') {
        amtOrigin = round2(Math.max(0, Number(row.fixedAmount) || 0));
        pct = targetTotalOrigin > 0 ? round2((amtOrigin / targetTotalOrigin) * 100) : 0;
      } else {
        const w = Math.max(0, Number(row.weight) || 0);
        if (totalWeightInput > 0) {
          pct = round2((w / totalWeightInput) * 100);
          amtOrigin = round2((targetTotalOrigin * w) / totalWeightInput);
        }
      }

      const amtVES = currency === 'USD' ? round2(amtOrigin * safeRate) : amtOrigin;
      const amtUSD =
        currency === 'USD' ? amtOrigin : safeRate > 0 ? round2(amtOrigin / safeRate) : 0;

      return {
        ...row,
        computedPercent: pct,
        computedAmountOrigin: amtOrigin,
        computedAmountVES: amtVES,
        computedAmountUSD: amtUSD,
      };
    });

    // Compensate 1-cent rounding residual in weighted or valid percentage mode so allocations sum exactly to target
    const isPctMatch = method === 'porcentaje' && Math.abs(totalPctInput - 100) <= 0.01;
    if (
      ((method === 'ponderado' && totalWeightInput > 0) || isPctMatch) &&
      targetTotalOrigin > 0
    ) {
      const currentOriginSum = round2(
        computedRows.reduce((s, r) => s + r.computedAmountOrigin, 0)
      );
      const residualOrigin = round2(targetTotalOrigin - currentOriginSum);
      if (Math.abs(residualOrigin) > 0 && Math.abs(residualOrigin) <= 0.1) {
        const lastPositiveIdx = [...computedRows]
          .reverse()
          .findIndex((r) =>
            method === 'porcentaje'
              ? Math.max(0, Number(r.percentage) || 0) > 0
              : Math.max(0, Number(r.weight) || 0) > 0
          );
        if (lastPositiveIdx !== -1) {
          const targetIdx = computedRows.length - 1 - lastPositiveIdx;
          const adjustedOrigin = round2(
            computedRows[targetIdx].computedAmountOrigin + residualOrigin
          );
          if (adjustedOrigin >= 0) {
            computedRows[targetIdx] = {
              ...computedRows[targetIdx],
              computedAmountOrigin: adjustedOrigin,
              computedAmountVES:
                currency === 'USD' ? round2(adjustedOrigin * safeRate) : adjustedOrigin,
              computedAmountUSD:
                currency === 'USD'
                  ? adjustedOrigin
                  : safeRate > 0
                    ? round2(adjustedOrigin / safeRate)
                    : 0,
            };
          }
        }
      }
    }

    // In USD mode, also compensate any 1-cent VES conversion rounding difference so Bs. sum equals targetTotalVES
    if (currency === 'USD' && targetTotalOrigin > 0 && targetTotalVES > 0) {
      const currentOriginSum = round2(
        computedRows.reduce((s, r) => s + r.computedAmountOrigin, 0)
      );
      if (Math.abs(targetTotalOrigin - currentOriginSum) <= 0.05) {
        const currentVesSum = round2(computedRows.reduce((s, r) => s + r.computedAmountVES, 0));
        const vesResidual = round2(targetTotalVES - currentVesSum);
        if (Math.abs(vesResidual) > 0 && Math.abs(vesResidual) <= 0.1) {
          const lastPositiveIdx = [...computedRows]
            .reverse()
            .findIndex((r) => r.computedAmountVES > 0);
          if (lastPositiveIdx !== -1) {
            const targetIdx = computedRows.length - 1 - lastPositiveIdx;
            const adjustedVES = round2(computedRows[targetIdx].computedAmountVES + vesResidual);
            if (adjustedVES >= 0) {
              computedRows[targetIdx] = {
                ...computedRows[targetIdx],
                computedAmountVES: adjustedVES,
              };
            }
          }
        }
      }
    }

    const totalProratedOrigin = round2(
      computedRows.reduce((s, r) => s + r.computedAmountOrigin, 0)
    );
    const totalProratedVES = round2(computedRows.reduce((s, r) => s + r.computedAmountVES, 0));
    const totalProratedUSD = round2(computedRows.reduce((s, r) => s + r.computedAmountUSD, 0));
    const totalComputedPercent = round2(computedRows.reduce((s, r) => s + r.computedPercent, 0));

    const diffOrigin = round2(targetTotalOrigin - totalProratedOrigin);
    const diffVES = round2(targetTotalVES - totalProratedVES);
    const diffPercent =
      method === 'porcentaje' ? round2(100 - totalPctInput) : round2(100 - totalComputedPercent);

    const isPctValid = method !== 'porcentaje' || Math.abs(totalPctInput - 100) <= 0.01;
    const isAmountBalanced = Math.abs(diffOrigin) <= 0.05 && totalProratedOrigin > 0;
    const isReadyAndBalanced =
      targetTotalOrigin > 0 &&
      totalProratedOrigin > 0 &&
      (method === 'porcentaje'
        ? isPctValid && Math.abs(diffOrigin) <= 0.5
        : method === 'fijo'
          ? Math.abs(diffOrigin) <= 0.05
          : totalWeightInput > 0);

    return {
      computedRows,
      totalPctInput,
      totalWeightInput,
      totalFixedInput,
      totalProratedOrigin,
      totalProratedVES,
      totalProratedUSD,
      totalComputedPercent,
      diffOrigin,
      diffVES,
      diffPercent,
      isPctValid,
      isAmountBalanced,
      isReadyAndBalanced,
    };
  }, [rows, method, currency, targetTotalOrigin, targetTotalVES, safeRate]);

  // Row mutations
  const handleAddRow = () => {
    const nextNum = rows.length + 1;
    const fallbackAccount =
      expenseAndCostAccounts[0]?.code || standardFallbackAccount();
    setRows((prev) => [
      ...prev,
      {
        id: `pr-${Date.now()}-${nextNum}`,
        label: `Partida / Área ${nextNum}`,
        accountCode: fallbackAccount,
        percentage: 0,
        fixedAmount: 0,
        weight: 0,
      },
    ]);
  };

  function standardFallbackAccount(): string {
    return '6.1.01.03';
  }

  const handleRemoveRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateRow = (id: string, patch: Partial<ProrationItemRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  // Helper actions for fast balancing
  const handleDistributeEqually = () => {
    if (rows.length === 0) return;
    if (method === 'porcentaje') {
      const basePct = round2(100 / rows.length);
      const lastPct = round2(100 - basePct * (rows.length - 1));
      setRows((prev) =>
        prev.map((r, idx) => ({
          ...r,
          percentage: idx === prev.length - 1 ? lastPct : basePct,
        }))
      );
    } else if (method === 'fijo') {
      const baseAmt = round2(targetTotalOrigin / rows.length);
      const lastAmt = round2(targetTotalOrigin - baseAmt * (rows.length - 1));
      setRows((prev) =>
        prev.map((r, idx) => ({
          ...r,
          fixedAmount: idx === prev.length - 1 ? lastAmt : baseAmt,
        }))
      );
    } else {
      setRows((prev) => prev.map((r) => ({ ...r, weight: 1 })));
      setWeightUnit('partes iguales');
    }
  };

  const handleAdjustDiffOnLastRow = () => {
    if (rows.length === 0) return;
    const lastIdx = rows.length - 1;
    if (method === 'porcentaje') {
      const sumOthers = rows
        .slice(0, lastIdx)
        .reduce((s, r) => s + Math.max(0, Number(r.percentage) || 0), 0);
      const targetLast = Math.max(0, round2(100 - sumOthers));
      handleUpdateRow(rows[lastIdx].id, { percentage: targetLast });
    } else if (method === 'fijo') {
      const sumOthers = rows
        .slice(0, lastIdx)
        .reduce((s, r) => s + Math.max(0, Number(r.fixedAmount) || 0), 0);
      const targetLast = Math.max(0, round2(targetTotalOrigin - sumOthers));
      handleUpdateRow(rows[lastIdx].id, { fixedAmount: targetLast });
    }
  };

  const handleMatchTotalToFixedSum = () => {
    setTotalAmountInput(calculation.totalFixedInput);
  };

  // Preset templates tailored to Demo Mode & Venezuelan SMEs
  const applyPreset = (preset: 'alquiler' | 'flete' | 'servicios') => {
    if (preset === 'alquiler') {
      setDescription('Prorrateo de canon de arrendamiento comercial por área (m²)');
      setMethod('ponderado');
      setCurrency('USD');
      setTotalAmountInput(1200);
      setWeightUnit('m²');
      setCreditAccountCode('1.1.01.06');
      setRows([
        {
          id: `pr-${Date.now()}-1`,
          label: 'Piso de Venta y Exhibición',
          accountCode: '6.1.01.02',
          percentage: 50,
          fixedAmount: 600,
          weight: 150,
        },
        {
          id: `pr-${Date.now()}-2`,
          label: 'Depósito y Recepción de Mercancía',
          accountCode: '6.1.01.02',
          percentage: 33.33,
          fixedAmount: 400,
          weight: 100,
        },
        {
          id: `pr-${Date.now()}-3`,
          label: 'Administración y Caja',
          accountCode: '6.1.01.02',
          percentage: 16.67,
          fixedAmount: 200,
          weight: 50,
        },
      ]);
      onToast?.('Plantilla aplicada: Alquiler compartido por metros cuadrados (m²).');
    } else if (preset === 'flete') {
      setDescription('Prorrateo de flete y acarreo de mercancía según unidades recibidas');
      setMethod('ponderado');
      setCurrency('VES');
      setTotalAmountInput(round2(380 * safeRate));
      setWeightUnit('Unidades');
      setCreditAccountCode('1.1.01.03');
      setRows([
        {
          id: `pr-${Date.now()}-1`,
          label: 'Línea de Alimentos Secos',
          accountCode: '5.1.01.02',
          percentage: 50,
          fixedAmount: 0,
          weight: 300,
        },
        {
          id: `pr-${Date.now()}-2`,
          label: 'Línea de Bebidas y Conservas',
          accountCode: '5.1.01.02',
          percentage: 30,
          fixedAmount: 0,
          weight: 180,
        },
        {
          id: `pr-${Date.now()}-3`,
          label: 'Insumos de Empaque y Tienda',
          accountCode: '6.1.01.05',
          percentage: 20,
          fixedAmount: 0,
          weight: 120,
        },
      ]);
      onToast?.('Plantilla aplicada: Flete distribuido proporcionalmente por unidades.');
    } else {
      setDescription('Prorrateo mensual de electricidad, internet y condominio');
      setMethod('porcentaje');
      setCurrency('VES');
      setTotalAmountInput(round2(240 * safeRate));
      setCreditAccountCode('1.1.01.03');
      setRows([
        {
          id: `pr-${Date.now()}-1`,
          label: 'Sucursal Principal (Local A)',
          accountCode: '6.1.01.03',
          percentage: 55,
          fixedAmount: 0,
          weight: 55,
        },
        {
          id: `pr-${Date.now()}-2`,
          label: 'Cava / Área de Almacenamiento',
          accountCode: '6.1.01.03',
          percentage: 30,
          fixedAmount: 0,
          weight: 30,
        },
        {
          id: `pr-${Date.now()}-3`,
          label: 'Oficina Administrativa',
          accountCode: '6.1.01.03',
          percentage: 15,
          fixedAmount: 0,
          weight: 15,
        },
      ]);
      onToast?.('Plantilla aplicada: Servicios públicos por porcentaje departamental.');
    }
  };

  // Exports (Excel .xlsx & CSV)
  const handleExportExcel = () => {
    const methodLabel =
      method === 'porcentaje'
        ? 'Porcentaje Personalizado (%)'
        : method === 'fijo'
          ? 'Monto Fijo por Partida'
          : `Proporcional / Ponderado (${weightUnit || 'Base'})`;

    const aoa: any[][] = [
      [activeCompany.name.toUpperCase()],
      [`RIF: ${activeCompany.rif}  |  PRORRATEO DE GASTOS Y COSTOS`],
      [`Operación: ${description}`],
      [
        `Fecha: ${operationDate}  |  Método: ${methodLabel}  |  Tasa BCV: Bs. ${safeRate.toFixed(4)}`,
      ],
      [],
      [
        '#',
        'Partida / Área / Sucursal / Concepto',
        'Cuenta Contable',
        method === 'ponderado'
          ? `Base (${weightUnit || 'Peso'})`
          : method === 'fijo'
            ? `Monto Fijo (${currency})`
            : '% Ingresado',
        '% Participación',
        'Monto Asignado (Bs.)',
        'Equivalente (USD)',
      ],
      ...calculation.computedRows.map((row, idx) => {
        const acc = chartAccounts.find((a) => a.code === row.accountCode);
        return [
          idx + 1,
          row.label,
          acc ? `${acc.code} - ${acc.name}` : row.accountCode,
          method === 'ponderado'
            ? row.weight
            : method === 'fijo'
              ? row.fixedAmount
              : row.percentage,
          Number(row.computedPercent.toFixed(2)),
          Number(row.computedAmountVES.toFixed(2)),
          Number(row.computedAmountUSD.toFixed(2)),
        ];
      }),
      [],
      [
        '',
        'TOTAL PRORRATEADO',
        '',
        method === 'ponderado' ? calculation.totalWeightInput : '',
        Number(calculation.totalComputedPercent.toFixed(2)),
        Number(calculation.totalProratedVES.toFixed(2)),
        Number(calculation.totalProratedUSD.toFixed(2)),
      ],
      [
        '',
        'MONTO OBJETIVO TOTAL',
        '',
        '',
        100,
        Number(targetTotalVES.toFixed(2)),
        Number(targetTotalUSD.toFixed(2)),
      ],
      [
        '',
        'DIFERENCIA (OBJETIVO - PRORRATEADO)',
        '',
        '',
        Number(calculation.diffPercent.toFixed(2)),
        Number(calculation.diffVES.toFixed(2)),
        Number((targetTotalUSD - calculation.totalProratedUSD).toFixed(2)),
      ],
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 36 },
      { wch: 34 },
      { wch: 18 },
      { wch: 16 },
      { wch: 22 },
      { wch: 18 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Prorrateo');
    XLSX.writeFile(wb, `Prorrateo_${activeCompany.rif}_${operationDate}.xlsx`);
    onToast?.('Cuadro de prorrateo exportado a Excel (.xlsx).');
  };

  const handleExportCSV = () => {
    const headers = [
      'Nro',
      'Partida_Area_Concepto',
      'Cuenta_Contable',
      'Porcentaje_Participacion',
      'Monto_Bs',
      'Equivalente_USD',
    ];
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines = [
      headers.join(','),
      ...calculation.computedRows.map((row, idx) => {
        const acc = chartAccounts.find((a) => a.code === row.accountCode);
        return [
          idx + 1,
          escapeCsv(row.label),
          escapeCsv(acc ? `${acc.code} - ${acc.name}` : row.accountCode),
          row.computedPercent.toFixed(2),
          row.computedAmountVES.toFixed(2),
          row.computedAmountUSD.toFixed(2),
        ].join(',');
      }),
      [
        '',
        escapeCsv('TOTAL PRORRATEADO'),
        '',
        calculation.totalComputedPercent.toFixed(2),
        calculation.totalProratedVES.toFixed(2),
        calculation.totalProratedUSD.toFixed(2),
      ].join(','),
      [
        '',
        escapeCsv('DIFERENCIA'),
        '',
        calculation.diffPercent.toFixed(2),
        calculation.diffVES.toFixed(2),
        (targetTotalUSD - calculation.totalProratedUSD).toFixed(2),
      ].join(','),
    ];

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Prorrateo_${activeCompany.rif}_${operationDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast?.('Cuadro de prorrateo descargado en CSV.');
  };

  // Build balanced double-entry journal preview lines
  const buildProrationJournalEntry = (): JournalEntry => {
    const entryId = `je-prorrateo-${Date.now()}`;
    const validRows = calculation.computedRows.filter((r) => r.computedAmountVES > 0);

    const debitLines: JournalLine[] = validRows.map((row, idx) => {
      const acc = chartAccounts.find((a) => a.code === row.accountCode);
      const accName = acc ? `${acc.code} - ${acc.name}` : `${row.accountCode} - Gasto Prorrateado`;
      return {
        id: `jl-pr-d-${entryId}-${idx}`,
        accountCode: row.accountCode,
        accountName: accName,
        debit: round2(row.computedAmountVES),
        credit: 0,
        memo: `${row.label} (${row.computedPercent.toFixed(2)}%)`,
      };
    });

    const exactCreditTotal = round2(debitLines.reduce((sum, l) => sum + l.debit, 0));
    const creditAcc = chartAccounts.find((a) => a.code === creditAccountCode);
    const creditAccName = creditAcc
      ? `${creditAcc.code} - ${creditAcc.name}`
      : `${creditAccountCode} - Banco / Cuenta por Pagar`;

    const creditLine: JournalLine = {
      id: `jl-pr-c-${entryId}`,
      accountCode: creditAccountCode,
      accountName: creditAccName,
      debit: 0,
      credit: exactCreditTotal,
      memo: `Contrapartida prorrateo: ${description.trim() || 'Gasto distribuido'}`,
    };

    const totalUSD = safeRate > 0 ? round2(exactCreditTotal / safeRate) : 0;

    const existingEntries = StorageService.getJournalEntries(activeCompany.id);
    const nextEntryNumber =
      existingEntries.length > 0
        ? Math.max(...existingEntries.map((e) => Number(e.entryNumber) || 0)) + 1
        : 1;

    return {
      id: entryId,
      companyId: activeCompany.id,
      entryNumber: nextEntryNumber,
      date: operationDate || new Date().toISOString().split('T')[0],
      description: `Prorrateo: ${description.trim() || 'Distribución proporcional de gastos'}`,
      referenceDoc: `PRORRATEO-${operationDate}`,
      currencyOrigin: currency,
      amountUSD: totalUSD,
      amountVES: exactCreditTotal,
      bcvRate: safeRate,
      bcvRateDate: operationDate,
      bcvRateSource: 'AUTO',
      createdAt: new Date().toISOString(),
      lines: [...debitLines, creditLine],
    };
  };

  const previewEntry = useMemo(
    () => (showJournalReviewModal ? buildProrationJournalEntry() : null),
    [
      showJournalReviewModal,
      calculation.computedRows,
      creditAccountCode,
      description,
      operationDate,
      currency,
      safeRate,
    ]
  );

  const handleConfirmSaveEntry = (goToLedger: boolean) => {
    const entry = buildProrationJournalEntry();
    if (entry.lines.length < 2 || entry.amountVES <= 0) {
      onToast?.('Agregue al menos una partida con monto mayor a Bs. 0,00.');
      return;
    }
    onSaveEntry(entry);
    setShowJournalReviewModal(false);
    if (goToLedger && onNavigateToDiario) {
      onNavigateToDiario();
    }
  };

  const handleSendToProductionCif = () => {
    const validRows = calculation.computedRows.filter((r) => r.computedAmountVES > 0);
    if (validRows.length === 0) {
      onToast?.('Agregue al menos una partida prorrateada mayor a Bs. 0,00 para enviar a Producción.');
      return;
    }
    const basisLabel =
      method === 'ponderado'
        ? `Ponderado (${weightUnit || 'Base'})`
        : method === 'fijo'
          ? 'Monto fijo'
          : 'Porcentaje (%)';
    const exportedAt = new Date().toISOString();
    const payload = validRows.map((row, idx) => ({
      id: `cif-pr-${Date.now()}-${idx}`,
      label: row.label.trim() || `Partida ${idx + 1}`,
      percent: round2(row.computedPercent),
      amountVES: round2(row.computedAmountVES),
      amountUSD: round2(row.computedAmountUSD),
      concept: description.trim() || 'Costo indirecto prorrateado',
      allocationBasis: basisLabel,
      exportedAt,
    }));
    try {
      localStorage.setItem(`cf_proration_to_cif_v1_${activeCompany.id}`, JSON.stringify(payload));
      onToast?.(
        `${payload.length} partida(s) enviadas al puente de CIF de Producción. Ábrelo desde "Traer desde Prorrateo".`
      );
      if (onNavigateToProduction) {
        onNavigateToProduction();
      }
    } catch {
      onToast?.('No se pudo guardar temporalmente en el navegador para Producción.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Print-only Corporate Header */}
      <div className="hidden print:flex items-center justify-between border-b border-gray-300 pb-3 mb-4 text-black">
        <div className="flex items-center gap-3">
          <BrandLogo logoUrl={activeCompany.logoUrl} size="md" alt={activeCompany.name} />
          <div>
            <h1 className="text-base font-bold uppercase">{activeCompany.name}</h1>
            <p className="text-xs text-gray-600">
              RIF: {activeCompany.rif} · Reporte de Prorrateo · Fecha: {operationDate}
            </p>
          </div>
        </div>
        <div className="text-right text-xs">
          <div className="font-semibold">Tasa BCV Referencia</div>
          <div>Bs. {safeRate.toFixed(4)} / USD</div>
        </div>
      </div>

      {/* Header & Presets */}
      <div className="bg-[#12121a] border border-[#2a283d] rounded-2xl p-5 sm:p-6 shadow-xl no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#252436]">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#d4af37]">
              Distribución de Costos y Gastos Compartidos
            </div>
            <h2 className="text-xl font-bold text-white font-serif-cpa flex items-center gap-2">
              <Split className="w-5 h-5 text-[#d4af37]" />
              <span>Módulo de Prorrateo Contable</span>
            </h2>
            <p className="text-xs text-gray-300 max-w-2xl">
              Reparte un gasto o costo compartido entre sucursales, áreas o líneas de negocio en tiempo real y genera el asiento contable listo para revisar en el Libro Diario.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToGuide && (
              <button
                type="button"
                onClick={onNavigateToGuide}
                className="px-3.5 py-2 rounded-xl bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Info className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>¿Cuándo usar Prorrateo?</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={calculation.computedRows.length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#17251c] hover:bg-[#203627] border border-emerald-600/50 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={calculation.computedRows.length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#171928] hover:bg-[#22253a] border border-[#343652] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-amber-300" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-[#1c1a24] hover:bg-[#282534] border border-[#3a364d] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Imprimir / PDF</span>
            </button>
          </div>
        </div>

        {/* Quick Templates */}
        <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gray-400 font-medium">Plantillas rápidas:</span>
            <button
              type="button"
              onClick={() => applyPreset('alquiler')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#252236] border border-[#312f48] text-amber-200 font-medium cursor-pointer whitespace-nowrap"
            >
              Alquiler por m²
            </button>
            <button
              type="button"
              onClick={() => applyPreset('flete')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#252236] border border-[#312f48] text-amber-200 font-medium cursor-pointer whitespace-nowrap"
            >
              Flete por Unidades
            </button>
            <button
              type="button"
              onClick={() => applyPreset('servicios')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#252236] border border-[#312f48] text-amber-200 font-medium cursor-pointer whitespace-nowrap"
            >
              Servicios por %
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setDescription('Distribución de gasto compartido');
              setTotalAmountInput(0);
              setRows(buildDefaultRows());
            }}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar plantilla</span>
          </button>
        </div>
      </div>

      {/* Configuration & Method Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
        {/* Left: General Parameters */}
        <div className="lg:col-span-8 bg-[#12121a] border border-[#28273c] rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
            <div className="sm:col-span-8">
              <label className="block text-gray-400 mb-1 font-medium">
                Concepto o Gasto a Prorratear
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Alquiler del local, Flete de mercancía, Electricidad..."
                className="w-full bg-[#0c0c12] border border-[#33314a] focus:border-[#d4af37] rounded-xl px-3 py-2 text-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-gray-400 mb-1 font-medium">Fecha del Asiento</label>
              <input
                type="date"
                value={operationDate}
                onChange={(e) => setOperationDate(e.target.value)}
                className="w-full bg-[#0c0c12] border border-[#33314a] focus:border-[#d4af37] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
            <div className="sm:col-span-3">
              <label className="block text-gray-400 mb-1 font-medium">Moneda Base</label>
              <div className="flex bg-[#0c0c12] p-1 rounded-xl border border-[#33314a]">
                <button
                  type="button"
                  onClick={() => setCurrency('VES')}
                  className={`flex-1 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    currency === 'VES'
                      ? 'bg-[#d4af37] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Bs. (VES)
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`flex-1 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    currency === 'USD'
                      ? 'bg-[#d4af37] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  $ (USD)
                </button>
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-gray-400 mb-1 font-medium">
                Monto Total a Repartir ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={totalAmountInput}
                onChange={(e) => setTotalAmountInput(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-[#0c0c12] border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl px-3 py-2 text-[#f5de8f] font-mono-numbers tabular-nums font-bold focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-gray-400 mb-1 font-medium">
                Cuenta Contable de Pago / Origen (Haber)
              </label>
              <select
                value={creditAccountCode}
                onChange={(e) => setCreditAccountCode(e.target.value)}
                className="w-full bg-[#0c0c12] border border-[#33314a] focus:border-[#d4af37] rounded-xl px-3 py-2 text-white focus:outline-none"
              >
                {paymentAccounts.map((acc) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.code} - {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Calculation Method Selector */}
          <div className="pt-2 border-t border-[#222133] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-300">Método de Cálculo</span>
              {method === 'ponderado' && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-gray-400">Unidad / Base:</span>
                  <input
                    type="text"
                    value={weightUnit}
                    onChange={(e) => setWeightUnit(e.target.value)}
                    placeholder="Ej. m², Unidades, Ventas"
                    className="w-36 bg-[#0c0c12] border border-[#33314a] focus:border-[#d4af37] rounded-lg px-2.5 py-1 text-amber-200 text-xs focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setMethod('porcentaje')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  method === 'porcentaje'
                    ? 'bg-[#221d10] border-[#d4af37] text-white'
                    : 'bg-[#161522] border-[#2c2b40] text-gray-300 hover:border-[#413f5c]'
                }`}
              >
                <div className="text-xs font-bold text-[#f5de8f]">Porcentaje (%)</div>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  Asigna un % directo a cada área con validación al 100%.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMethod('fijo')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  method === 'fijo'
                    ? 'bg-[#221d10] border-[#d4af37] text-white'
                    : 'bg-[#161522] border-[#2c2b40] text-gray-300 hover:border-[#413f5c]'
                }`}
              >
                <div className="text-xs font-bold text-[#f5de8f]">Monto Fijo</div>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  Escribe la cifra exacta de cada fila y valida la diferencia.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMethod('ponderado')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  method === 'ponderado'
                    ? 'bg-[#221d10] border-[#d4af37] text-white'
                    : 'bg-[#161522] border-[#2c2b40] text-gray-300 hover:border-[#413f5c]'
                }`}
              >
                <div className="text-xs font-bold text-[#f5de8f]">Proporcional / Ponderado</div>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  Calcula % y monto según ventas, unidades, m² o peso.
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Real-time Summary & Validation */}
        <div className="lg:col-span-4 bg-[#12121a] border border-[#28273c] rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#252438] pb-2">
              <span className="text-xs font-semibold text-gray-300">Resumen de Distribución</span>
              <span className="text-[11px] text-gray-400 font-mono-numbers tabular-nums">
                BCV Bs. {safeRate.toFixed(2)}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Monto Objetivo:</span>
                <div className="text-right font-mono-numbers tabular-nums">
                  <div className="font-bold text-white">{formatVES(targetTotalVES)}</div>
                  <div className="text-[11px] text-gray-400">{formatUSD(targetTotalUSD)}</div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-400">Total Prorrateado:</span>
                <div className="text-right font-mono-numbers tabular-nums">
                  <div className="font-bold text-[#f5de8f]">
                    {formatVES(calculation.totalProratedVES)}
                  </div>
                  <div className="text-[11px] text-emerald-300">
                    {formatUSD(calculation.totalProratedUSD)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#222133]">
                <span className="text-gray-400">
                  {method === 'porcentaje' ? 'Suma de Porcentajes:' : 'Diferencia:'}
                </span>
                <div className="text-right font-mono-numbers tabular-nums">
                  {method === 'porcentaje' ? (
                    <span
                      className={`font-bold ${
                        calculation.isPctValid ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {calculation.totalPctInput.toFixed(2)}% (Dif. {calculation.diffPercent.toFixed(2)}%)
                    </span>
                  ) : (
                    <span
                      className={`font-bold ${
                        Math.abs(calculation.diffVES) <= 0.1
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {formatVES(calculation.diffVES)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Real-time Validation Notice */}
            {method === 'porcentaje' && !calculation.isPctValid && (
              <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/50 text-xs text-amber-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {calculation.diffPercent > 0
                      ? `Falta asignar ${calculation.diffPercent.toFixed(2)}% (${formatVES(
                          calculation.diffVES
                        )}) para completar el 100%.`
                      : `Los porcentajes exceden el 100% por ${Math.abs(
                          calculation.diffPercent
                        ).toFixed(2)}% (${formatVES(Math.abs(calculation.diffVES))}).`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAdjustDiffOnLastRow}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-[#d4af37] text-black font-bold text-[11px] cursor-pointer"
                >
                  Ajustar diferencia en la última fila
                </button>
              </div>
            )}

            {method === 'fijo' && Math.abs(calculation.diffOrigin) > 0.05 && (
              <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/50 text-xs text-amber-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    La suma de montos fijos difiere del total objetivo en{' '}
                    <strong className="font-mono-numbers">{formatVES(calculation.diffVES)}</strong>.
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleAdjustDiffOnLastRow}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-[#d4af37] text-black font-bold text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    Ajustar última fila
                  </button>
                  <button
                    type="button"
                    onClick={handleMatchTotalToFixedSum}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-[#222034] border border-[#3a3754] text-amber-200 font-semibold text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    Usar suma como total
                  </button>
                </div>
              </div>
            )}

            {method === 'ponderado' && calculation.totalWeightInput <= 0 && (
              <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/50 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Ingrese al menos un valor de base ({weightUnit || 'peso'}) mayor a cero para calcular la distribución proporcional.
                </span>
              </div>
            )}

            {calculation.isReadyAndBalanced && (
              <div className="p-2.5 rounded-xl bg-emerald-950/35 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Distribución cuadrada al 100.00% y lista para contabilizar.</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={calculation.totalProratedVES <= 0}
              onClick={() => setShowJournalReviewModal(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-45 text-black text-xs font-bold shadow-lg flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>Revisar y Enviar al Libro Diario</span>
            </button>

            <button
              type="button"
              disabled={calculation.totalProratedVES <= 0}
              onClick={handleSendToProductionCif}
              className="w-full py-2 px-4 rounded-xl bg-[#191826] hover:bg-[#25233a] disabled:opacity-45 border border-[#d4af37]/45 text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Factory className="w-4 h-4 text-[#d4af37]" />
              <span>Enviar a CIF de Producción</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Proration Table */}
      <div className="bg-[#12121a] border border-[#28273c] rounded-2xl overflow-hidden shadow-xl print:bg-white print:text-black print:border-gray-300">
        <div className="px-5 py-3.5 border-b border-[#252438] flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-xs font-semibold text-gray-200">
            Desglose por Partida, Área o Sucursal ({rows.length} líneas)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDistributeEqually}
              className="px-3 py-1.5 rounded-lg bg-[#1a1928] hover:bg-[#252438] border border-[#32304a] text-gray-200 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              Repartir en partes iguales
            </button>
            <button
              type="button"
              onClick={handleAddRow}
              className="px-3 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar Partida</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#161522] text-gray-400 border-b border-[#26253a] print:bg-gray-100 print:text-black">
                <th className="py-2.5 px-3 text-left w-10">#</th>
                <th className="py-2.5 px-3 text-left min-w-[200px]">
                  Partida / Área / Sucursal / Concepto
                </th>
                <th className="py-2.5 px-3 text-left min-w-[230px]">Cuenta Contable Destino</th>
                <th className="py-2.5 px-3 text-right w-36">
                  {method === 'porcentaje'
                    ? '% Asignado'
                    : method === 'fijo'
                      ? `Monto Fijo (${currency})`
                      : `Base (${weightUnit || 'Peso'})`}
                </th>
                <th className="py-2.5 px-3 text-right w-28">% Calc.</th>
                <th className="py-2.5 px-3 text-right w-36 text-[#f5de8f] print:text-black">
                  Asignado (Bs.)
                </th>
                <th className="py-2.5 px-3 text-right w-32 text-emerald-300 print:text-black">
                  Equiv. USD
                </th>
                <th className="py-2.5 px-3 text-center w-14 no-print">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#201f32] print:divide-gray-300">
              {calculation.computedRows.map((row, index) => (
                <tr
                  key={row.id}
                  className="hover:bg-[#171625] transition-colors print:hover:bg-transparent"
                >
                  <td className="py-2.5 px-3 text-gray-500 font-mono-numbers tabular-nums">
                    {index + 1}
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) => handleUpdateRow(row.id, { label: e.target.value })}
                      placeholder="Nombre del área o partida"
                      className="w-full bg-[#0b0b11] border border-[#2e2d44] focus:border-[#d4af37] rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none print:border-0 print:bg-transparent print:text-black print:px-0"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={row.accountCode}
                      onChange={(e) => handleUpdateRow(row.id, { accountCode: e.target.value })}
                      className="w-full bg-[#0b0b11] border border-[#2e2d44] focus:border-[#d4af37] rounded-lg px-2 py-1.5 text-gray-200 text-xs focus:outline-none print:border-0 print:bg-transparent print:text-black"
                    >
                      {expenseAndCostAccounts.map((acc) => (
                        <option key={acc.code} value={acc.code}>
                          {acc.code} - {acc.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {method === 'porcentaje' && (
                      <div className="relative flex items-center justify-end">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={row.percentage}
                          onChange={(e) =>
                            handleUpdateRow(row.id, {
                              percentage: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="w-28 bg-[#0b0b11] border border-[#36344f] focus:border-[#d4af37] rounded-lg px-2.5 py-1.5 text-right text-amber-200 font-mono-numbers tabular-nums font-semibold focus:outline-none print:border-0 print:bg-transparent print:text-black"
                        />
                      </div>
                    )}
                    {method === 'fijo' && (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.fixedAmount}
                        onChange={(e) =>
                          handleUpdateRow(row.id, {
                            fixedAmount: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-32 bg-[#0b0b11] border border-[#36344f] focus:border-[#d4af37] rounded-lg px-2.5 py-1.5 text-right text-amber-200 font-mono-numbers tabular-nums font-semibold focus:outline-none print:border-0 print:bg-transparent print:text-black"
                      />
                    )}
                    {method === 'ponderado' && (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.weight}
                        onChange={(e) =>
                          handleUpdateRow(row.id, {
                            weight: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-28 bg-[#0b0b11] border border-[#36344f] focus:border-[#d4af37] rounded-lg px-2.5 py-1.5 text-right text-amber-200 font-mono-numbers tabular-nums font-semibold focus:outline-none print:border-0 print:bg-transparent print:text-black"
                      />
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-gray-300 print:text-black">
                    {row.computedPercent.toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums font-bold text-[#f5de8f] print:text-black">
                    {formatVES(row.computedAmountVES)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-emerald-300 print:text-black">
                    {formatUSD(row.computedAmountUSD)}
                  </td>
                  <td className="py-2.5 px-3 text-center no-print">
                    <button
                      type="button"
                      disabled={rows.length <= 1}
                      onClick={() => handleRemoveRow(row.id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-950/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      title="Eliminar fila"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#161522] border-t-2 border-[#d4af37]/40 font-bold print:bg-gray-100 print:text-black">
                <td colSpan={3} className="py-3 px-3 text-right text-gray-300 print:text-black">
                  TOTAL PRORRATEADO
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers tabular-nums text-amber-300 print:text-black">
                  {method === 'porcentaje'
                    ? `${calculation.totalPctInput.toFixed(2)}%`
                    : method === 'fijo'
                      ? currency === 'USD'
                        ? formatUSD(calculation.totalFixedInput)
                        : formatVES(calculation.totalFixedInput)
                      : `${calculation.totalWeightInput.toLocaleString('es-VE', {
                          maximumFractionDigits: 2,
                        })} ${weightUnit}`}
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers tabular-nums text-white print:text-black">
                  {calculation.totalComputedPercent.toFixed(2)}%
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers tabular-nums text-[#f5de8f] print:text-black">
                  {formatVES(calculation.totalProratedVES)}
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers tabular-nums text-emerald-300 print:text-black">
                  {formatUSD(calculation.totalProratedUSD)}
                </td>
                <td className="no-print" />
              </tr>
              <tr className="bg-[#101018] border-t border-[#252438] text-xs print:bg-white print:text-black">
                <td colSpan={4} className="py-2.5 px-3 text-right text-gray-400 print:text-gray-700">
                  DIFERENCIA POR ASIGNAR (OBJETIVO - PRORRATEADO)
                </td>
                <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-gray-300 print:text-black">
                  {calculation.diffPercent.toFixed(2)}%
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono-numbers tabular-nums font-semibold ${
                    Math.abs(calculation.diffVES) <= 0.1
                      ? 'text-emerald-400 print:text-black'
                      : 'text-amber-300 print:text-black'
                  }`}
                >
                  {formatVES(calculation.diffVES)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-gray-300 print:text-black">
                  {formatUSD(targetTotalUSD - calculation.totalProratedUSD)}
                </td>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Journal Entry Review Modal before saving */}
      {showJournalReviewModal && previewEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in no-print">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-3xl p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                    Revisión Previa del Asiento de Prorrateo
                  </h3>
                  <p className="text-xs text-gray-400">
                    Verifique las cuentas de cargo (Debe) y la contrapartida (Haber) antes de guardar en el Libro Diario.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowJournalReviewModal(false)}
                className="text-gray-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!calculation.isReadyAndBalanced && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/50 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Aviso: el prorrateo actual difiere del monto objetivo ({formatVES(calculation.diffVES)}). El asiento contable se generará cuadrado por el monto efectivamente prorrateado ({formatVES(previewEntry.amountVES)}).
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#171624] p-3.5 rounded-xl border border-[#2a293f]">
              <div>
                <span className="text-gray-400 block">Fecha</span>
                <strong className="text-white font-mono-numbers">{previewEntry.date}</strong>
              </div>
              <div>
                <span className="text-gray-400 block">Total del Asiento</span>
                <strong className="text-[#f5de8f] font-mono-numbers tabular-nums">
                  {formatVES(previewEntry.amountVES)} ({formatUSD(previewEntry.amountUSD ?? 0)})
                </strong>
              </div>
              <div>
                <span className="text-gray-400 block">Referencia</span>
                <strong className="text-gray-200 font-mono-numbers">{previewEntry.referenceDoc}</strong>
              </div>
              <div className="sm:col-span-3 pt-1 border-t border-[#252438]">
                <span className="text-gray-400 block">Descripción</span>
                <span className="text-white">{previewEntry.description}</span>
              </div>
            </div>

            <div className="border border-[#2d2c42] rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#181726] text-gray-400 border-b border-[#29283c]">
                    <th className="py-2.5 px-3 text-left">Cuenta Contable</th>
                    <th className="py-2.5 px-3 text-left">Detalle / Partida</th>
                    <th className="py-2.5 px-3 text-right w-32 text-emerald-300">Debe (Bs.)</th>
                    <th className="py-2.5 px-3 text-right w-32 text-amber-300">Haber (Bs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#201f32]">
                  {previewEntry.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="py-2 px-3 text-white font-medium">{line.accountName}</td>
                      <td className="py-2 px-3 text-gray-300">{line.memo}</td>
                      <td className="py-2 px-3 text-right font-mono-numbers tabular-nums text-emerald-300">
                        {line.debit > 0 ? formatVES(line.debit) : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers tabular-nums text-amber-300">
                        {line.credit > 0 ? formatVES(line.credit) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#181726] border-t border-[#d4af37]/40 font-bold">
                    <td colSpan={2} className="py-2.5 px-3 text-right text-gray-300">
                      TOTALES PARTIDA DOBLE:
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-emerald-300">
                      {formatVES(previewEntry.lines.reduce((s, l) => s + l.debit, 0))}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-amber-300">
                      {formatVES(previewEntry.lines.reduce((s, l) => s + l.credit, 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!canAccessGeneralLedger && (
              <div className="p-2.5 rounded-xl bg-[#191826] border border-[#32304a] text-[11px] text-gray-300">
                El asiento se guardará en su historial contable local; la visualización directa del Libro Diario está disponible desde el plan Empresa Pro.
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowJournalReviewModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 text-xs font-medium cursor-pointer"
              >
                Volver a Editar
              </button>
              <button
                type="button"
                onClick={() => handleConfirmSaveEntry(false)}
                className="px-4 py-2 rounded-xl bg-[#192820] hover:bg-[#21382c] border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Guardar Asiento</span>
              </button>
              {onNavigateToDiario && canAccessGeneralLedger && (
                <button
                  type="button"
                  onClick={() => handleConfirmSaveEntry(true)}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Guardar e Ir al Libro Diario</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
