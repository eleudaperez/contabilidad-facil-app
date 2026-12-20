/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Globe,
  FileCheck,
  ShieldAlert,
  ExternalLink,
  BookOpen,
  Search,
  Calendar,
  AlertCircle,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import {
  seniatNormativeArticles,
  OFFICIAL_SENIAT_LINKS,
  checkInvoicingRegimeStatus,
} from '../utils/seniatNorms';

export const SeniatReferenceCenter: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'normativa' | 'visor_web'>('normativa');
  const [selectedWebUrl, setSelectedWebUrl] = useState(OFFICIAL_SENIAT_LINKS[0].url);
  const [searchFilter, setSearchFilter] = useState('');
  const [iframeError, setIframeError] = useState(false);

  const regimeStatus = checkInvoicingRegimeStatus();

  const filteredArticles = seniatNormativeArticles.filter((art) => {
    return (
      art.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      art.legalRef.toLowerCase().includes(searchFilter.toLowerCase()) ||
      art.gaceta.toLowerCase().includes(searchFilter.toLowerCase()) ||
      art.explanation.toLowerCase().includes(searchFilter.toLowerCase())
    );
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-widest text-[#d4af37] font-bold">
              Base Jurídica & Enlaces Oficiales
            </div>
            <h2 className="text-xl font-bold text-white font-serif-cpa flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-400" />
              Centro de Referencia y Normativa SENIAT
            </h2>
            <p className="text-xs text-gray-300">
              Compendio legal con respaldo de Gaceta Oficial y Providencias Administrativas vigentes a octubre de 2026.
            </p>
          </div>

          <div className="flex bg-[#191924] p-1 rounded-xl border border-[#2c2b3e]">
            <button
              onClick={() => setActiveTab('normativa')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'normativa'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Compendio Legal y Gacetas
            </button>
            <button
              onClick={() => setActiveTab('visor_web')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'visor_web'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Visor Interno de Portales SENIAT
            </button>
          </div>
        </div>

        {/* Transition Regime Warning Box */}
        <div className="mt-4 p-4 rounded-xl bg-gradient-to-r from-[#211d10] to-[#17150c] border border-[#d4af37]/40 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#d4af37]/20 text-[#f5de8f] shrink-0 mt-0.5">
            <Calendar className="w-5 h-5 text-[#d4af37]" />
          </div>
          <div className="space-y-1 text-xs text-gray-300">
            <div className="flex items-center gap-2">
              <strong className="text-amber-200 text-sm font-semibold">
                {regimeStatus.providencia} ({regimeStatus.gaceta})
              </strong>
              <span className="bg-amber-950 text-amber-300 border border-amber-600/40 text-[10px] px-1.5 py-0.5 rounded font-bold">
                Publicada: {regimeStatus.publishDateStr}
              </span>
            </div>
            <p className="leading-relaxed text-gray-200">{regimeStatus.message}</p>
            <div className="text-[11px] text-amber-300 font-medium pt-0.5">
              • Fecha límite de adecuación legal: <strong>{regimeStatus.effectiveDateStr}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* TAB 1: COMPENDIO LEGAL */}
      {activeTab === 'normativa' && (
        <div className="space-y-4">
          <div className="relative w-full sm:w-80">
            <input
              type="text"
              placeholder="Buscar por gaceta, providencia o palabra clave..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full bg-[#161622] border border-[#2f2e42] rounded-xl px-3 py-2 pl-9 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
            />
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredArticles.map((article) => (
              <div
                key={article.id}
                className="bg-[#12121a] border border-[#27263b] hover:border-[#d4af37]/50 rounded-2xl p-5 shadow-xl space-y-3 transition-colors flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] bg-[#1d1b28] text-amber-300 border border-[#3b3652] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                      {article.category}
                    </span>
                    <span className="text-[11px] text-gray-400 font-mono-numbers">
                      {article.gaceta}
                    </span>
                  </div>

                  <h3 className="font-serif-cpa text-base font-bold text-white leading-snug">
                    {article.title}
                  </h3>

                  <div className="p-2.5 rounded-lg bg-[#181724] border border-[#2c2b3e] text-xs font-mono-numbers text-[#f5de8f]">
                    <strong>Base Legal:</strong> {article.legalRef}
                  </div>

                  <p className="text-xs text-gray-300 leading-relaxed">{article.explanation}</p>
                </div>

                <div className="pt-2 border-t border-[#252438] bg-[#161421] -mx-5 -mb-5 p-4 rounded-b-2xl">
                  <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider block mb-1 flex items-center gap-1">
                    <HelpCircle className="w-3 h-3" />
                    Criterio Práctico para el Contribuyente:
                  </span>
                  <p className="text-xs text-gray-300 italic">{article.practicalAdvice}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: VISOR INTERNO WEB */}
      {activeTab === 'visor_web' && (
        <div className="bg-[#12121a] border border-[#27263b] rounded-2xl overflow-hidden shadow-2xl space-y-4 p-5">
          {/* Sub-navigation between official portals */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252538] pb-4">
            <div className="flex flex-wrap gap-2">
              {OFFICIAL_SENIAT_LINKS.map((link) => (
                <button
                  key={link.url}
                  onClick={() => {
                    setSelectedWebUrl(link.url);
                    setIframeError(false);
                  }}
                  className={`py-2 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                    selectedWebUrl === link.url
                      ? 'bg-[#d4af37] text-black shadow-lg shadow-[#d4af37]/20 font-bold'
                      : 'bg-[#181824] text-gray-300 hover:text-white border border-[#2d2c40]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{link.displayUrl}</span>
                </button>
              ))}
            </div>

            <a
              href={selectedWebUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-amber-300 hover:underline flex items-center gap-1"
            >
              <span>Abrir en ventana externa</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Description of active portal */}
          <div className="text-xs text-gray-400">
            {OFFICIAL_SENIAT_LINKS.find((l) => l.url === selectedWebUrl)?.description}
          </div>

          {/* Embedded Web Viewer */}
          <div className="border border-[#2d2c40] rounded-xl overflow-hidden bg-white min-h-[550px] relative">
            <iframe
              src={selectedWebUrl}
              title="Portal Oficial SENIAT"
              className="w-full h-[550px] border-0"
              sandbox="allow-same-origin allow-scripts allow-forms"
              onError={() => setIframeError(true)}
            />

            {/* In case government headers prevent embedding via SAMEORIGIN, show a graceful fallback */}
            <div className="absolute bottom-3 right-3 left-3 sm:left-auto bg-black/90 text-amber-200 border border-[#d4af37]/50 p-3 rounded-xl text-xs max-w-sm shadow-xl backdrop-blur-md">
              <p className="font-semibold text-white mb-1 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                Seguridad de Portales Gubernamentales
              </p>
              <p className="text-[11px] text-gray-300 leading-normal">
                Si su navegador restringe la conexión con los servidores del SENIAT por políticas de
                marcos (iFrame), puede consultar de inmediato el <strong>Compendio Legal y Gacetas</strong>{' '}
                o abrir el portal directamente.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
