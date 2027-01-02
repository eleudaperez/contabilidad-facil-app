/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  HelpCircle,
  Sparkles,
  Send,
  MessageCircle,
  X,
  BookOpen,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { Company } from '../types/accounting';
import { explainTermLocally } from '../utils/localAccountingFallback';

interface Props {
  isOpen: boolean;
  activeCompany: Company;
  onClose: () => void;
}

export const PlainLanguageExplainerModal: React.FC<Props> = ({
  isOpen,
  activeCompany,
  onClose,
}) => {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [history, setHistory] = useState<Array<{ q: string; a: string }>>([
    {
      q: '¿Qué es el Crédito Fiscal y cómo me beneficia?',
      a: 'El crédito fiscal es el IVA que tú pagas cuando compras mercancía o pagas un servicio con una factura legal a nombre de tu negocio. Imagínalo como un saldo a favor con el SENIAT: cuando tú vendes y cobras IVA, le restas ese crédito que pagaste en tus compras para pagarle menos al Estado al final del mes.',
    },
  ]);

  if (!isOpen) return null;

  const quickQuestions = [
    '¿Qué es el crédito fiscal y el débito fiscal?',
    '¿Por qué me retuvieron el 75% del IVA en una venta?',
    '¿Qué significa la Providencia 00093 para mi negocio?',
    '¿Tengo que cobrar IGTF del 3% si me pagan en dólares?',
    '¿Qué pasa si este mes tuve más compras que ventas?',
    '¿Cómo funciona el Costo Promedio Ponderado (CPP)?',
  ];

  const handleAsk = async (textToAsk?: string) => {
    const q = textToAsk || question;
    if (!q.trim()) return;

    setIsLoading(true);
    setAnswer(null);

    try {
      let resolvedAnswer: string | null = null;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const res = await fetch('/api/accounting/explain-term', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            question: q,
            context: `Empresa: ${activeCompany.name}, RIF: ${activeCompany.rif}, Tipo: ${activeCompany.businessType}, Especial: ${activeCompany.isSpecialTaxpayer}`,
          }),
        });
        clearTimeout(timeoutId);

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('application/json')) {
          const json = await res.json();
          if (json?.success && json.answer) {
            resolvedAnswer = json.answer;
          }
        }
      } catch {
        // Sin servidor activo: usar base de conocimiento contable local
      }

      const finalAnswer = resolvedAnswer || explainTermLocally(q);
      setAnswer(finalAnswer);
      setHistory((prev) => [{ q, a: finalAnswer }, ...prev]);
      setQuestion('');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-3xl p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252538] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black">
              <HelpCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                Pregúntale a la Contadora (Explicaciones en Lenguaje Sencillo)
              </h3>
              <p className="text-xs text-gray-400">
                Consulte cualquier término, impuesto o resultado contable y reciba una respuesta clara, sin tecnicismos complejos.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Question Form */}
        <div className="space-y-3">
          <div className="relative">
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="¿Qué duda tiene sobre un término, factura o resultado? ej. ¿Qué significa retención de IVA?"
              className="w-full bg-[#181726] border border-[#3b3855] focus:border-[#d4af37] rounded-xl p-3 text-xs text-white placeholder-gray-500 focus:outline-none transition-all pr-24 resize-none"
            />
            <button
              type="button"
              disabled={isLoading || !question.trim()}
              onClick={() => handleAsk()}
              className="absolute right-2.5 bottom-2.5 py-1.5 px-4 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black font-bold text-xs flex items-center gap-1 shadow-md shadow-[#d4af37]/20 cursor-pointer"
            >
              {isLoading ? <span>Consultando...</span> : <span>Preguntar</span>}
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Quick Questions Pills */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-gray-400">Preguntas comunes:</span>
            <div className="flex flex-wrap gap-1.5">
              {quickQuestions.map((qq, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setQuestion(qq);
                    handleAsk(qq);
                  }}
                  className="py-1 px-2.5 rounded-lg bg-[#181824] hover:bg-[#252438] border border-[#2d2c42] hover:border-[#d4af37]/40 text-[11px] text-gray-300 hover:text-amber-200 transition-colors text-left"
                >
                  "{qq}"
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Current / Latest Answer Card */}
        {answer && (
          <div className="p-4 bg-[#1a1829] border border-[#d4af37]/60 rounded-xl space-y-2 animate-fade-in text-xs">
            <div className="flex items-center gap-2 text-amber-300 font-bold uppercase tracking-wider text-[11px]">
              <Sparkles className="w-4 h-4 text-[#d4af37]" />
              Respuesta de la Contadora:
            </div>
            <div className="text-gray-200 leading-relaxed space-y-2 whitespace-pre-line">
              {answer}
            </div>
          </div>
        )}

        {/* History of Consultations */}
        {history.length > 0 && !answer && (
          <div className="space-y-3 pt-2">
            <span className="text-xs font-bold text-[#f5de8f] uppercase tracking-wider block">
              Consultas Explicadas
            </span>
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {history.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 bg-[#171626] border border-[#2c2b3e] rounded-xl space-y-1.5 text-xs"
                >
                  <div className="font-semibold text-amber-200 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>{item.q}</span>
                  </div>
                  <p className="text-gray-300 leading-relaxed text-[11px] pl-5 border-l-2 border-[#3b3855]">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end pt-3 border-t border-[#252538]">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3d] text-gray-300 text-xs font-medium"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
