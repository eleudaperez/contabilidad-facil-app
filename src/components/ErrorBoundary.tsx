/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  moduleName?: string;
  onReturnDashboard?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Error inesperado al procesar la vista contable.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Error capturado en módulo:', this.props.moduleName || 'General', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleReturn = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReturnDashboard) {
      this.props.onReturnDashboard();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="my-6 mx-auto max-w-2xl bg-[#13131c] border border-amber-500/50 rounded-2xl p-6 shadow-2xl text-white space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-950/70 border border-amber-500/40 text-amber-400 shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                Aviso de Recuperación del Sistema
              </h3>
              <p className="text-xs text-gray-300 leading-relaxed">
                Ocurrió un inconveniente al calcular o mostrar{' '}
                <strong className="text-white">
                  {this.props.moduleName || 'este módulo'}
                </strong>
                . Sus registros contables y fiscales permanecen protegidos e intactos.
              </p>
              {this.state.errorMessage && (
                <div className="mt-2 p-2.5 rounded-lg bg-[#0d0d14] border border-[#2a293c] text-[11px] font-mono text-amber-200/90 break-words">
                  Detalle técnico: {this.state.errorMessage}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#252538]">
            {this.props.onReturnDashboard && (
              <button
                type="button"
                onClick={this.handleReturn}
                className="px-4 py-2 rounded-xl bg-[#222133] hover:bg-[#2d2b44] border border-[#3a3854] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Volver al Tablero Principal</span>
              </button>
            )}
            <button
              type="button"
              onClick={this.handleRetry}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reintentar Módulo</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
