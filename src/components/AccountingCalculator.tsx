/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Calculator as CalcIcon, X, Copy, Check, ArrowRightLeft, Percent, ShieldCheck, Calendar } from 'lucide-react';
import { BcvRateService } from '../services/BcvRateService';
import { safeCopyToClipboard, safeDivide, safeNumber } from '../utils/safeMath';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bcvRate: number;
}

export const AccountingCalculator: React.FC<Props> = ({ isOpen, onClose, bcvRate }) => {
  const [display, setDisplay] = useState('0');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [copied, sehtCopied] = useState(false);
  const [calcDate, setCalcDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [taxBreakdown, setTaxBreakdown] = useState<{
    base: number;
    vat16: number;
    ret75: number;
    ret100: number;
    igtf3: number;
    equivUsd: number;
  } | null>(null);

  const activeRateLookup = BcvRateService.getRateForDate(calcDate);
  const rawRate = activeRateLookup.rate > 0 ? activeRateLookup.rate : bcvRate;
  const effectiveRate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 0;

  if (!isOpen) return null;

  const parsedDisplay = parseFloat(display);
  const currentNumber = Number.isFinite(parsedDisplay) ? parsedDisplay : 0;

  const handleDigit = (digit: string) => {
    if (display === 'Error') {
      setDisplay(digit === '.' ? '0.' : digit);
      return;
    }
    if (display === '0' && digit !== '.') {
      setDisplay(digit);
    } else {
      if (digit === '.' && display.includes('.')) return;
      setDisplay(display + digit);
    }
  };

  const handleClear = () => {
    setDisplay('0');
    setPrevValue(null);
    setOperation(null);
    setTaxBreakdown(null);
  };

  const handleOp = (op: string) => {
    setPrevValue(currentNumber);
    setOperation(op);
    setDisplay('0');
  };

  const handleEquals = () => {
    if (prevValue === null || operation === null) return;
    const current = currentNumber;
    let result = 0;
    if (operation === '/' && current === 0) {
      setDisplay('Error');
      setPrevValue(null);
      setOperation(null);
      return;
    }
    switch (operation) {
      case '+': result = prevValue + current; break;
      case '-': result = prevValue - current; break;
      case '*': result = prevValue * current; break;
      case '/': result = safeDivide(prevValue, current, 0); break;
    }
    const clean = safeNumber(result, 0);
    setDisplay(clean.toFixed(2).replace(/\.?0+$/, ''));
    setPrevValue(null);
    setOperation(null);
  };

  const calculateTaxes = (amount: number) => {
    const safeAmt = safeNumber(amount, 0);
    const base = safeAmt / 1.16;
    const vat16 = safeAmt - base;
    const ret75 = vat16 * 0.75;
    const ret100 = vat16;
    const igtf3 = safeAmt * 0.03;
    const equivUsd = effectiveRate > 0 ? safeDivide(safeAmt, effectiveRate, 0) : 0;

    setTaxBreakdown({
      base: +base.toFixed(2),
      vat16: +vat16.toFixed(2),
      ret75: +ret75.toFixed(2),
      ret100: +ret100.toFixed(2),
      igtf3: +igtf3.toFixed(2),
      equivUsd: +equivUsd.toFixed(2),
    });
  };

  const applyAddVat16 = () => {
    const val = currentNumber * 1.16;
    setDisplay(val.toFixed(2));
    calculateTaxes(val);
  };

  const applyBreakdownVat16 = () => {
    calculateTaxes(currentNumber);
  };

  const applyAddVat8 = () => {
    const val = currentNumber * 1.08;
    setDisplay(val.toFixed(2));
  };

  const applyAddVat31 = () => {
    const val = currentNumber * 1.31;
    setDisplay(val.toFixed(2));
  };

  const applyIgtf3 = () => {
    const igtf = currentNumber * 0.03;
    const total = currentNumber + igtf;
    setDisplay(total.toFixed(2));
  };

  const applyConvertToVES = () => {
    if (effectiveRate <= 0) return;
    const ves = currentNumber * effectiveRate;
    setDisplay(ves.toFixed(2));
    calculateTaxes(ves);
  };

  const applyConvertToUSD = () => {
    if (effectiveRate <= 0) return;
    const usd = safeDivide(currentNumber, effectiveRate, 0);
    setDisplay(usd.toFixed(2));
  };

  const copyDisplay = async () => {
    const ok = await safeCopyToClipboard(display);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-hidden">
      <div className="bg-[#121217] border border-[#d4af37]/40 rounded-2xl w-full max-w-md max-h-[92dvh] sm:max-h-[90vh] shadow-2xl overflow-hidden flex flex-col">
        {/* Fixed Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#252530] bg-[#181820]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-[#d4af37]/15 text-[#d4af37] shrink-0">
              <CalcIcon className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-white font-medium text-sm truncate">Calculadora Fiscal SENIAT</h3>
              <div className="flex items-center gap-1.5 text-xs text-amber-300/90 font-mono-numbers truncate">
                <span>Tasa: {effectiveRate > 0 ? `Bs. ${effectiveRate.toFixed(2)}` : 'Sin tasa'}</span>
                <span className="text-[10px] text-gray-400">
                  ({activeRateLookup.source === 'AUTO' ? 'BCV Oficial' : 'Manual'})
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar calculadora"
            title="Cerrar calculadora"
            className="shrink-0 text-gray-200 hover:text-white p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Panel Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Date Selector for Historical Operations */}
          <div className="px-4 sm:px-5 py-2 bg-[#14141c] border-b border-[#22222e] flex items-center justify-between gap-2 text-xs">
            <span className="text-gray-400 flex items-center gap-1 shrink-0">
              <Calendar className="w-3 h-3 text-[#d4af37]" />
              Fecha de cálculo:
            </span>
            <input
              type="date"
              value={calcDate}
              onChange={(e) => setCalcDate(e.target.value)}
              className="bg-[#0b0b0e] border border-[#313044] rounded px-2 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          {/* Display */}
          <div className="p-3.5 sm:p-5 bg-[#0a0a0d] border-b border-[#252530]">
            <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
              <span>{operation ? `${prevValue} ${operation}` : 'Resultado / Monto'}</span>
              <button
                type="button"
                onClick={copyDisplay}
                className="flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
            <div className="text-right text-2xl sm:text-3xl font-mono-numbers font-semibold text-[#f5d77f] tracking-tight truncate">
              {display}
            </div>
          </div>

          {/* Quick Tax & Fiscal Actions */}
          <div className="p-3 sm:p-4 bg-[#15151c] border-b border-[#252530] space-y-2">
            <div className="text-[11px] font-semibold text-gray-400 tracking-wider uppercase flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5 text-[#d4af37]" />
              Operaciones Fiscales SENIAT
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={applyBreakdownVat16}
                className="py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-lg bg-[#1f1f28] hover:bg-[#d4af37]/20 border border-[#333342] text-amber-200 hover:border-[#d4af37]/50 transition-all font-medium leading-tight"
              >
                Desglosar IVA 16%
              </button>
              <button
                type="button"
                onClick={applyAddVat16}
                className="py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-lg bg-[#1f1f28] hover:bg-[#d4af37]/20 border border-[#333342] text-amber-200 hover:border-[#d4af37]/50 transition-all font-medium leading-tight"
              >
                + IVA 16% (Gral)
              </button>
              <button
                type="button"
                onClick={applyAddVat8}
                className="py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-lg bg-[#1f1f28] hover:bg-[#d4af37]/20 border border-[#333342] text-amber-200 hover:border-[#d4af37]/50 transition-all font-medium leading-tight"
              >
                + IVA 8% (Red.)
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={applyAddVat31}
                className="py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-lg bg-[#1f1f28] hover:bg-[#d4af37]/20 border border-[#333342] text-amber-200 hover:border-[#d4af37]/50 transition-all font-medium leading-tight"
              >
                + IVA 31% (Lujo)
              </button>
              <button
                type="button"
                onClick={applyIgtf3}
                className="py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-lg bg-[#1f1f28] hover:bg-[#d4af37]/20 border border-[#333342] text-amber-200 hover:border-[#d4af37]/50 transition-all font-medium leading-tight"
              >
                + IGTF 3% Divisas
              </button>
              <button
                type="button"
                onClick={() => {
                  const vat = currentNumber * 0.16;
                  setDisplay((vat * 0.75).toFixed(2));
                }}
                className="py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-lg bg-[#1f1f28] hover:bg-[#d4af37]/20 border border-[#333342] text-amber-200 hover:border-[#d4af37]/50 transition-all font-medium leading-tight"
              >
                Ret. 75% IVA
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-0.5">
              <button
                type="button"
                onClick={applyConvertToVES}
                className="py-1.5 px-2 sm:px-3 text-[11px] sm:text-xs rounded-lg bg-[#242014] hover:bg-[#d4af37]/30 border border-[#d4af37]/40 text-[#f3d98b] font-medium flex items-center justify-center gap-1.5 transition-all"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                <span>USD a Bs. (BCV)</span>
              </button>
              <button
                type="button"
                onClick={applyConvertToUSD}
                className="py-1.5 px-2 sm:px-3 text-[11px] sm:text-xs rounded-lg bg-[#242014] hover:bg-[#d4af37]/30 border border-[#d4af37]/40 text-[#f3d98b] font-medium flex items-center justify-center gap-1.5 transition-all"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Bs. a USD (BCV)</span>
              </button>
            </div>
          </div>

          {/* Breakdown Panel if calculated */}
          {taxBreakdown && (
            <div className="p-3 bg-[#111116] border-b border-[#252530] text-xs space-y-1">
              <div className="flex justify-between text-gray-400">
                <span>Base Imponible:</span>
                <span className="font-mono-numbers text-white">Bs. {taxBreakdown.base.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>IVA Causado (16%):</span>
                <span className="font-mono-numbers text-amber-300">Bs. {taxBreakdown.vat16.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Retención 75% (Especiales):</span>
                <span className="font-mono-numbers text-emerald-400">Bs. {taxBreakdown.ret75.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-gray-400">
                <span>Equivalente BCV:</span>
                <span className="font-mono-numbers text-blue-300">${taxBreakdown.equivUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD</span>
              </div>
            </div>
          )}

          {/* Standard Keypad */}
          <div className="p-3 sm:p-4 grid grid-cols-4 gap-2 bg-[#121217]">
            <button type="button" onClick={handleClear} className="py-2.5 sm:py-3 rounded-xl bg-red-950/40 hover:bg-red-900/60 text-red-200 border border-red-800/30 font-medium">C</button>
            <button type="button" onClick={() => handleOp('/')} className="py-2.5 sm:py-3 rounded-xl bg-[#23232e] hover:bg-[#323242] text-amber-300 border border-[#353545] font-semibold text-lg">÷</button>
            <button type="button" onClick={() => handleOp('*')} className="py-2.5 sm:py-3 rounded-xl bg-[#23232e] hover:bg-[#323242] text-amber-300 border border-[#353545] font-semibold text-lg">×</button>
            <button type="button" onClick={() => setDisplay(display.length > 1 ? display.slice(0, -1) : '0')} className="py-2.5 sm:py-3 rounded-xl bg-[#23232e] hover:bg-[#323242] text-gray-300 border border-[#353545]">⌫</button>

            <button type="button" onClick={() => handleDigit('7')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">7</button>
            <button type="button" onClick={() => handleDigit('8')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">8</button>
            <button type="button" onClick={() => handleDigit('9')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">9</button>
            <button type="button" onClick={() => handleOp('-')} className="py-2.5 sm:py-3 rounded-xl bg-[#23232e] hover:bg-[#323242] text-amber-300 border border-[#353545] font-semibold text-lg">−</button>

            <button type="button" onClick={() => handleDigit('4')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">4</button>
            <button type="button" onClick={() => handleDigit('5')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">5</button>
            <button type="button" onClick={() => handleDigit('6')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">6</button>
            <button type="button" onClick={() => handleOp('+')} className="py-2.5 sm:py-3 rounded-xl bg-[#23232e] hover:bg-[#323242] text-amber-300 border border-[#353545] font-semibold text-lg">+</button>

            <button type="button" onClick={() => handleDigit('1')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">1</button>
            <button type="button" onClick={() => handleDigit('2')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">2</button>
            <button type="button" onClick={() => handleDigit('3')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">3</button>
            <button type="button" onClick={handleEquals} className="row-span-2 py-2.5 sm:py-3 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black font-bold text-xl flex items-center justify-center shadow-lg shadow-[#d4af37]/20">=</button>

            <button type="button" onClick={() => handleDigit('0')} className="col-span-2 py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-medium text-lg">0</button>
            <button type="button" onClick={() => handleDigit('.')} className="py-2.5 sm:py-3 rounded-xl bg-[#1a1a23] hover:bg-[#252532] text-white border border-[#2d2d3a] font-semibold text-lg">.</button>
          </div>
        </div>
      </div>
    </div>
  );
};
