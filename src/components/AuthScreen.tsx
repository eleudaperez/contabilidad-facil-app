/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
} from 'firebase/auth';
import { auth } from '../services/firebase';
import {
  ShieldCheck,
  Lock,
  Mail,
  Download,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Database,
  Play,
  Send,
  Layers,
  X,
  CheckCircle2,
  TrendingUp,
  BellRing,
  Palette,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface Props {
  onExportBackup: () => void;
  onEnterDemoMode: () => void;
  telegramUrl?: string;
}

const PLANS = [
  {
    name: 'Emprendedor',
    price: '$14.99 / mes',
    badge: 'Inicio claro',
    summary: 'Ideal para arrancar ordenado; si necesitas más potencia, puedes subir de plan cuando quieras.',
    features: [
      'Operación diaria, caja bimonetaria y libros base',
      'Guías en lenguaje simple para entender los cambios',
      'Alertas por Telegram + acceso directo a webmail',
    ],
    cta: 'Solicitar por Telegram',
    highlight: false,
  },
  {
    name: 'Empresa Pro',
    price: '$34.99 / mes',
    badge: 'Extra Correo + Alertas',
    summary: 'También disponible para emprendedores que quieren correo integrado, control fiscal y marca.',
    features: [
      'Todo lo de Emprendedor + IVA, ISLR, IGTF y retenciones',
      'Extra: bandeja/enlace de correo y notificaciones en app',
      'Extra: personalización visual controlada (acento y lectura)',
    ],
    cta: 'Activar Pro por Telegram',
    highlight: true,
  },
  {
    name: 'Firma Contable',
    price: '$69.99 / mes',
    badge: 'Escala total',
    summary: 'Abierto a firmas y emprendedores multimarca o multi-RIF con auditoría y soporte prioritario.',
    features: [
      'Multiempresa, nómina, prestaciones y auditoría por lapso',
      'Extra: alertas avanzadas + correo conectado por cuenta',
      'Temas de marca y reportes con identidad propia',
    ],
    cta: 'Coordinar por Telegram',
    highlight: false,
  },
];

export const AuthScreen: React.FC<Props> = ({
  onExportBackup,
  onEnterDemoMode,
  telegramUrl = 'https://t.me/',
}) => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPlansModal, setShowPlansModal] = useState(false);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Por favor ingrese su correo electrónico y contraseña.');
      return;
    }

    if (isRegister && password !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden. Por favor verifíquelas.');
      return;
    }

    if (isRegister && password.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err: any) {
      console.error('Auth error:', err);
      let userFriendly = 'Ocurrió un error al autenticar.';
      const code = err.code || '';
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential'
      ) {
        userFriendly = 'Correo electrónico o contraseña incorrectos.';
      } else if (code === 'auth/email-already-in-use') {
        userFriendly = 'Este correo ya está registrado. Intente iniciar sesión en su lugar.';
      } else if (code === 'auth/invalid-email') {
        userFriendly = 'El formato del correo electrónico no es válido.';
      } else if (code === 'auth/weak-password') {
        userFriendly =
          'La contraseña es muy débil. Use al menos 6 caracteres con letras y números.';
      } else if (code === 'auth/network-request-failed') {
        userFriendly =
          'Error de conexión con los servidores de autenticación. Verifique su red.';
      } else if (err.message) {
        userFriendly = err.message;
      }
      setErrorMsg(userFriendly);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error('Google Auth error:', err);
      if (err.code === 'auth/unauthorized-domain') {
        setErrorMsg(
          'Este dominio aún no está autorizado en Firebase para acceso con Google. Puedes usar el Modo Demo o correo local sin restricciones, o autorizar este dominio en Firebase Console.'
        );
      } else if (err.code !== 'auth/popup-closed-by-user') {
        setErrorMsg(
          'Error al iniciar sesión con Google: ' + (err.message || 'Intente nuevamente.')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0b0e] text-gray-200 flex flex-col justify-between p-4 sm:p-6 pb-24 font-sans selection:bg-[#d4af37] selection:text-black">
      {/* Top Header / Branding */}
      <header className="max-w-5xl mx-auto w-full pt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" alt="Contabilidad Fácil" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold font-serif-cpa text-white tracking-wide">
                Contabilidad Fácil
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#f5de8f] text-[10px] font-semibold">
                v2026.12
              </span>
            </div>
            <p className="text-[11px] text-gray-400">
              Control Contable, Caja Bimonetaria y Fiscal • Venezuela
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPlansModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#161822] hover:bg-[#1f2332] border border-sky-400/40 text-sky-200 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-sky-300" />
            <span>Planes / Telegram</span>
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="px-3.5 py-2 rounded-xl bg-[#1e1b12] hover:bg-[#2e2817] border border-[#d4af37] text-[#f7de8a] text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/15 transition-all cursor-pointer"
            title="Descarga una copia completa en archivo JSON de todas las empresas y asientos de prueba guardados en este navegador"
          >
            <Download className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Respaldo (.json)</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto w-full my-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Benefits & Positioning */}
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-[#12121a] border border-[#d4af37]/35 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                Arranque 1 de enero
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30">
                Planes avanzados abiertos a emprendedores
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight font-serif-cpa">
              Deja atrás los números sueltos:{' '}
              <span className="text-[#f5de8f]">
                entiende los cambios y controla tu negocio en un toque
              </span>
            </h2>

            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
              Traducimos los cambios tributarios a decisiones claras para que no te
              agarren desprevenido. <strong className="text-white">Los planes avanzados
              y de mayor alcance también pueden ser adquiridos por emprendedores</strong>{' '}
              que quieran crecer rápido, trabajar con su contador o sumar extras de
              productividad.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl bg-[#181722] border border-[#2c2b3f] p-3">
                <p className="text-xs font-bold text-[#f5de8f]">Claridad para emprender</p>
                <p className="text-[11px] text-gray-400 mt-1">
                  Caja bimonetaria (Bs./USD), inventario CPP, libros y explicaciones simples.
                </p>
              </div>
              <div className="rounded-xl bg-[#181722] border border-sky-400/30 p-3">
                <p className="text-xs font-bold text-sky-200 flex items-center gap-1">
                  <BellRing className="w-3.5 h-3.5 shrink-0" />
                  <span>Extra: Correo y Alertas</span>
                </p>
                <p className="text-[11px] text-gray-400 mt-1">
                  Incluido en <strong className="text-gray-200">Empresa Pro</strong> y{' '}
                  <strong className="text-gray-200">Firma Contable</strong> para gestionar
                  avisos y correo desde la app.
                </p>
              </div>
              <div className="rounded-xl bg-[#181722] border border-[#d4af37]/30 p-3">
                <p className="text-xs font-bold text-[#f5de8f] flex items-center gap-1">
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                  <span>Extra: Apariencia Pro</span>
                </p>
                <p className="text-[11px] text-gray-400 mt-1">
                  Colores de acento y lectura cuidada con contraste protegido en planes
                  avanzados.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={onEnterDemoMode}
                disabled={loading}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#c49f29] to-[#a3801e] hover:brightness-110 text-black font-bold text-xs shadow-lg shadow-[#d4af37]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Probar Plataforma Demo</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPlansModal(true)}
                className="py-2.5 px-4 rounded-xl bg-[#1a1d29] hover:bg-[#232737] border border-[#3a3f57] text-white font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Ver Planes y Extras</span>
              </button>

              <a
                href={telegramUrl}
                target="_blank"
                rel="noreferrer"
                className="py-2.5 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-semibold text-xs transition-all flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Canal Telegram</span>
              </a>
            </div>
          </div>

          {/* Quick-Access Demo Mode Card */}
          <div className="bg-[#16141e] border border-[#d4af37]/50 rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#f5de8f] font-bold text-xs uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-[#d4af37] shrink-0" />
                <span>Acceso Rápido · Sin Registro</span>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                Opera localmente con la empresa de ejemplo para validar flujos antes de
                activar tu plan por Telegram.
              </p>
            </div>
            <button
              type="button"
              onClick={onEnterDemoMode}
              disabled={loading}
              className="shrink-0 py-2 px-4 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/50 text-[#f7de8a] font-bold text-xs transition-all cursor-pointer"
            >
              Abrir Demo
            </button>
          </div>

          {/* Cloud Backup Notice */}
          <div className="bg-[#171511] border border-[#d4af37]/30 rounded-2xl p-4 text-xs text-gray-300 space-y-1.5 shadow-lg">
            <div className="flex items-center gap-2 text-amber-300 font-bold uppercase tracking-wider text-[11px]">
              <Database className="w-4 h-4 text-[#d4af37]" />
              <span>Respaldo en la Nube (Cloud Firestore)</span>
            </div>
            <p className="text-gray-300 leading-relaxed">
              Inicia sesión para activar el respaldo aislado por usuario. Los datos de pago
              y activación se coordinan directamente por Telegram para evitar confusiones.
            </p>
          </div>
        </section>

        {/* Right Column: Auth Card */}
        <section className="lg:col-span-5 bg-[#12121a] border border-[#2f2e44] rounded-2xl p-6 shadow-2xl space-y-5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-44 h-44 bg-[#d4af37]/5 rounded-full blur-3xl pointer-events-none" />

          <div className="space-y-2 text-center relative">
            <BrandLogo size="xl" alt="Contabilidad Fácil" className="mx-auto mb-1" />
            <h2 className="text-xl font-bold text-white font-serif-cpa">
              {isRegister ? 'Crear Cuenta Profesional' : 'Iniciar Sesión'}
            </h2>
            <p className="text-xs text-gray-400">
              {isRegister
                ? 'Administra tus empresas con aislamiento privado'
                : 'Accede a tus Libros Diarios, Mayores y Fiscales'}
            </p>
          </div>

          {errorMsg && (
            <div className="bg-red-950/50 border border-red-500/60 rounded-xl p-3 text-xs text-red-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Google Sign-in */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1d1c28] hover:bg-[#282736] border border-[#3b3a4f] hover:border-[#d4af37]/50 text-white text-xs font-semibold flex items-center justify-center gap-3 transition-all shadow-md cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continuar con Cuenta Google</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="h-px bg-[#2b2a3d] flex-1" />
            <span className="text-[11px] text-gray-500 uppercase tracking-widest font-mono">
              o con correo
            </span>
            <div className="h-px bg-[#2b2a3d] flex-1" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleEmailAuth} className="space-y-4 text-xs">
            <div>
              <label className="block text-gray-400 mb-1 font-medium">
                Correo Electrónico:
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ejemplo@empresa.com"
                  required
                  className="w-full bg-[#0a0a0f] border border-[#333246] focus:border-[#d4af37] rounded-xl px-3.5 py-2 pl-9 text-white placeholder-gray-500 focus:outline-none transition-colors"
                />
                <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <div>
              <label className="block text-gray-400 mb-1 font-medium">Contraseña:</label>
              <div className="relative">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  className="w-full bg-[#0a0a0f] border border-[#333246] focus:border-[#d4af37] rounded-xl px-3.5 py-2 pl-9 text-white placeholder-gray-500 focus:outline-none transition-colors"
                />
                <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
              </div>
            </div>

            {isRegister && (
              <div>
                <label className="block text-gray-400 mb-1 font-medium">
                  Confirmar Contraseña:
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita su contraseña"
                    required
                    className="w-full bg-[#0a0a0f] border border-[#333246] focus:border-[#d4af37] rounded-xl px-3.5 py-2 pl-9 text-white placeholder-gray-500 focus:outline-none transition-colors"
                  />
                  <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#c49f29] to-[#a3801e] text-black font-bold text-xs shadow-lg shadow-[#d4af37]/20 hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <span>Procesando...</span>
              ) : isRegister ? (
                <>
                  <span>Registrar Cuenta</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <span>Entrar al Sistema</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="text-center pt-2 border-t border-[#232233]">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setErrorMsg('');
              }}
              className="text-xs text-[#f5de8f] hover:text-[#ffd700] hover:underline transition-colors cursor-pointer"
            >
              {isRegister
                ? '¿Ya tiene cuenta? Iniciar Sesión'
                : '¿No tiene cuenta aún? Regístrese aquí'}
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 text-[11px] text-gray-500 pt-1">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Aislamiento por usuario y cifrado en tránsito</span>
          </div>
        </section>
      </main>

      {/* Plans & Telegram Modal */}
      {showPlansModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-4xl w-full bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white font-serif-cpa">
                  Planes Contabilidad Fácil
                </h3>
                <p className="text-xs text-gray-400">
                  Todos los planes están abiertos a emprendedores. Los datos de cobro y
                  activación se coordinan directo por Telegram.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlansModal(false)}
                className="p-1.5 rounded-lg bg-[#1d1c28] text-gray-300 hover:text-white cursor-pointer"
                aria-label="Cerrar planes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`rounded-xl p-4 border flex flex-col justify-between space-y-4 ${
                    plan.highlight
                      ? 'bg-[#191724] border-[#d4af37]'
                      : 'bg-[#15141f] border-[#2c2b3f]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white text-sm">{plan.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#d4af37]/15 text-[#f5de8f]">
                        {plan.badge}
                      </span>
                    </div>
                    <p className="text-xl font-bold text-[#f5de8f]">{plan.price}</p>
                    <p className="text-xs text-gray-400">{plan.summary}</p>
                    <ul className="space-y-1.5 pt-1">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="text-[11px] text-gray-300 flex items-start gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`w-full py-2 rounded-xl font-bold text-xs text-center ${
                      plan.highlight
                        ? 'bg-[#d4af37] text-black hover:brightness-110'
                        : 'bg-sky-500/20 border border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                    }`}
                  >
                    {plan.cta}
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="text-center text-[11px] text-gray-500 py-2">
        Contabilidad Fácil • Referencia SENIAT (Providencias 00093 y 0071)
      </footer>
    </div>
  );
};
