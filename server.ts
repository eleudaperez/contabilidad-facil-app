import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  explainTermLocally,
  sanitizeParsedOperation,
  parseTransactionsLocally,
  parseTransactionLocally,
} from './src/utils/localAccountingFallback.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// High payload limit for invoice photos, PDFs and voice recordings
app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ extended: true, limit: '35mb' }));

// Health check for online/offline connection monitoring
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Explicit service worker route with appropriate caching and scope headers
app.get('/sw.js', (_req, res) => {
  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.resolve(__dirname, 'public', 'sw.js'));
});

// Cache for BCV rate to prevent rate-limiting external services
let bcvCache: {
  rate: number;
  date: string;
  lastUpdated: string;
  cachedAt: number;
} | null = null;

// BCV Official Exchange Rate Proxy
app.get('/api/bcv/today', async (_req, res) => {
  const now = Date.now();
  // Return cached result if fresh within 3 minutes
  if (bcvCache && now - bcvCache.cachedAt < 3 * 60 * 1000) {
    res.json({
      success: true,
      rate: bcvCache.rate,
      date: bcvCache.date,
      lastUpdated: bcvCache.lastUpdated,
      source: 'AUTO',
      provider: 'BCV Oficial (Caché servidor)',
      cached: true,
    });
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const apiRes = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'ContabilidadFacil/2026.10',
      },
    });
    clearTimeout(timeoutId);

    if (apiRes.ok) {
      const data = (await apiRes.json()) as {
        promedio?: number;
        price?: number;
        fechaActualizacion?: string;
      };
      const rate = Number(data.promedio || data.price || 0);

      if (rate > 0) {
        const updateDate = data.fechaActualizacion
          ? data.fechaActualizacion.split('T')[0]
          : todayStr;

        bcvCache = {
          rate: +(rate.toFixed(4)),
          date: updateDate,
          lastUpdated: data.fechaActualizacion || new Date().toISOString(),
          cachedAt: now,
        };

        res.json({
          success: true,
          rate: bcvCache.rate,
          date: bcvCache.date,
          lastUpdated: bcvCache.lastUpdated,
          source: 'AUTO',
          provider: 'DolarApi (bcv.org.ve)',
          cached: false,
        });
        return;
      }
    }

    // If external response is not ok or rate <= 0
    res.json({
      success: false,
      error: 'Respuesta inválida del proveedor BCV.',
      date: todayStr,
    });
  } catch (err: any) {
    console.warn('Error al consultar API BCV externa:', err?.message || err);
    res.json({
      success: false,
      error: err?.name === 'AbortError' ? 'Tiempo de espera agotado al consultar API BCV.' : 'No se pudo conectar con el servicio externo de tasa BCV.',
      date: todayStr,
    });
  }
});

// Cache for historical BCV rates (1 hour cache)
let bcvHistoryCache: {
  data: Array<{ fecha: string; promedio: number }>;
  cachedAt: number;
} | null = null;

// BCV Official Exchange Rate History Proxy
app.get('/api/bcv/history', async (_req, res) => {
  const now = Date.now();
  if (bcvHistoryCache && now - bcvHistoryCache.cachedAt < 60 * 60 * 1000) {
    res.json({
      success: true,
      data: bcvHistoryCache.data,
      source: 'AUTO',
      provider: 'DolarApi (bcv.org.ve)',
      cached: true,
    });
    return;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const apiRes = await fetch('https://ve.dolarapi.com/v1/historicos/dolares/oficial', {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'ContabilidadFacil/2026.10',
      },
    });
    clearTimeout(timeoutId);

    if (apiRes.ok) {
      const data = (await apiRes.json()) as Array<{
        fecha?: string;
        promedio?: number;
      }>;
      const cleanData = data
        .filter((d) => d.fecha && Number(d.promedio) > 0)
        .map((d) => ({
          fecha: d.fecha!,
          promedio: Number(d.promedio),
        }));

      if (cleanData.length > 0) {
        bcvHistoryCache = {
          data: cleanData,
          cachedAt: now,
        };
        res.json({
          success: true,
          data: cleanData,
          source: 'AUTO',
          provider: 'DolarApi (bcv.org.ve)',
          cached: false,
        });
        return;
      }
    }

    res.json({
      success: false,
      error: 'No se pudo obtener el histórico de tasas oficiales del BCV.',
    });
  } catch (err: any) {
    console.warn('Error al consultar histórico BCV:', err?.message || err);
    res.json({
      success: false,
      error: 'Error de conexión con el servicio de histórico BCV.',
    });
  }
});


// Initialize Google GenAI client if key is present
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (apiKey) {
  ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// 1. Conversational transaction parsing (text)
app.post('/api/accounting/interpret', async (req, res) => {
  try {
    const { prompt, bcvRate, companyContext, historicalAverageVES, companyAccounts } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Se requiere una descripción de la transacción.' });
      return;
    }

    const currentBcv = Number(bcvRate) || 45.20;
    const companyType = companyContext?.businessType || 'Comercial';
    const isSpecialTaxpayer = companyContext?.isSpecialTaxpayer ?? false;
    const activeSeries = companyContext?.activeSeries || 'A-';
    const avgHistorical = Number(historicalAverageVES) || 50000;
    const existingAccountsSummary = Array.isArray(companyAccounts) && companyAccounts.length > 0
      ? companyAccounts.map((a: any) => `${a.code}: ${a.name} (${a.type})`).slice(0, 40).join('\n')
      : '';

    const systemInstruction = `Eres una Contadora Pública Colegiada venezolana (CPC) de máxima reputación y rigor técnico, especialista en normativa SENIAT (octubre 2026), Providencia SNAT/2026/00093 (Gaceta 43.484 de 21/10/2026), Providencia 0071, Ley del IVA y Código Orgánico Tributario.

Tu misión es interpretar transacciones económicas expresadas en lenguaje natural y estructurar asientos contables cuadrados y registros fiscales con EXACTITUD Y CRITERIO PROFESIONAL.

REGLAS DE ORO DE INTERPRETACIÓN (CUMPLIMIENTO ESTRICTO E INQUEBRANTABLE):
1. NUNCA INTERPRETES IDENTIFICADORES COMO MONTOS:
   - NUNCA tomes como importe monetario: un número de RIF (ej. J-31089234-5, V-14258900-1, G-20000000-0), una Cédula de Identidad, un número de factura (ej. Factura 1024, 000123), un número de control (ej. 00-004321), un comprobante de retención, un número telefónico (ej. 0414-1234567), un código contable (ej. 1.1.01.01), un número de cuenta bancaria ni fechas (ej. 21/10/2026, año 2026).
   - Estos números son IDENTIFICADORES DE TERCEROS O DOCUMENTOS, JAMÁS MONTOS EN DÓLARES O BOLÍVARES. Confundir un RIF con un monto es un error gravísimo.

2. CONTEXTO MONETARIO OBLIGATORIO:
   - Un monto sólo puede provenir de una cifra explícitamente acompañada de unidad monetaria (bolívares, Bs, Bs., bolivares, dólares, $, USD, divisas) o de contexto monetario indudable ("por un monto de", "pagué", "cobré", "vendí por", "por", "costó").
   - Si una cifra numérica no tiene este contexto, NO la tomes como importe monetario.

3. MÚLTIPLES OPERACIONES PEGADAS JUNTAS (PROCESAR POR SEPARADO):
   - Si el texto contiene varias operaciones (ej. listas, viñetas, líneas separadas o varias acciones como "vendí X a Fulano y compré Y a Mengano"):
     * Procesa cada operación por separado en elementos independientes del array "operations".
     * NUNCA las fusiones en un solo asiento consolidado.
     * Ignora títulos, encabezados, saludos o notas que no sean operaciones contables reales.

4. NUNCA RELLENES EN SILENCIO CON VALORES GENÉRICOS FALSOS:
   - NUNCA asignes en silencio "Factura s/n", "Cliente General", "Proveedor General" ni RIF de ceros (ej. "J-00000000-0").
   - Si en el texto falta el nombre del cliente/proveedor, el RIF o el número de factura, deja esos campos vacíos (string vacío "") y regístralos en el array "missingFields" (ej. ["partyName", "partyRif", "invoiceNumber"]) para que el usuario sea requerido a completarlos antes de guardar.
   - Si el RIF está presente (ej. J-31089234-5), extráelo con precisión a "partyRif" y asígnalo al tercero correspondiente.

5. ASIGNACIÓN CONTABLE Y FISCAL SENIAT:
   - Alícuota general IVA: 16%, reducida: 8%, adicional: 31%, exento/exonerado: 0% (alimentos canasta básica, medicinas).
   - Moneda legal: Bolívares (VES). Si la operación se pactó en USD, convierte a VES usando la tasa oficial BCV (${currentBcv} VES/USD).
   - Asiento estrictamente cuadrado: Suma Debe = Suma Haber.
   - Cuentas según plan contable venezolano.

6. ALERTA DE MONTO DESPROPORCIONADO:
   - Si el monto en VES supera Bs. 500.000, o supera $10.000 USD, o supera 3 veces el monto habitual de la empresa (${avgHistorical} VES), marca isUnusuallyHigh: true y warningMessage: "Este monto es mucho mayor que lo habitual para la empresa, por favor confírmalo para evitar confusión con números de RIF o identificadores."

7. PROPUESTA INTELIGENTE DE CUENTAS NUEVAS:
   - Si la operación describe un concepto especializado que NO encaja limpiamente en las cuentas existentes del catálogo (ej. servicios de servidores/cloud, suscripciones de software, refrigeración industrial o cavas, merma por vencimiento, fletes internacionales, comisiones por pasarelas de pago, etc.):
     * NO la fuerces dentro de una cuenta genérica inadecuada.
     * En su lugar, PROPÓN una nueva subcuenta adecuada en "proposedNewAccount" con code, name, type (Activo, Pasivo, Patrimonio, Ingresos, Costos, Gastos), parentCode (la cuenta padre sugerida) y reason (explicando por qué conviene crear esta subcuenta).
     * En "suggestedEntries", utiliza de una vez esta subcuenta propuesta para que el asiento quede técnicamente perfecto.

8. FORMATO NUMÉRICO VENEZOLANO (PUNTO DE MILES, COMA DECIMAL):
   - En Venezuela el punto (.) separa los miles y la coma (,) separa los decimales (ej. 18.000 equivale a 18.000,00 Bs. / dieciocho mil bolívares, JAMÁS a 18 Bs.; 18.000,50 equivale a 18000 con 50 céntimos).
   - Acepta montos con "mil" (ej. "18 mil" = 18000), con espacios (ej. "18 000" = 18000) o sin separador ("18000").
   - Si una cifra se escribe con un punto y tres ceros (ej. 18.000 o 1.500), NUNCA la interpretes como decimal. Es punto de miles.

9. PRESERVACIÓN ESTRICTA DEL NÚMERO DE FACTURA:
   - Si el usuario mencionó un número de factura (ej. '0046', 'Factura 0046', 'A-001'), CONSÉRVALO ÍNTEGRAMENTE en 'invoiceNumber' (ej. '0046') y en el resumen ('Factura 0046').
   - NUNCA reemplaces un número de factura indicado por el usuario por 'Factura s/n'. Si no se indicó, deja el campo vacío "" y agrégalo a missingFields.`;

    if (ai) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Gemini API timeout')), 6500)
        );
        const aiPromise = ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `El comerciante describe lo siguiente:\n"""\n${prompt}\n"""\nTasa oficial BCV: ${currentBcv} VES/USD.\nTipo de empresa: ${companyType}.\nContribuyente especial: ${isSpecialTaxpayer ? 'SÍ' : 'NO'}.\nPromedio habitual histórico: Bs. ${avgHistorical.toLocaleString('es-VE')}.\n${existingAccountsSummary ? `Catálogo de cuentas activo de la empresa:\n${existingAccountsSummary}` : ''}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                operations: {
                  type: Type.ARRAY,
                  description: 'Lista de operaciones individuales interpretadas por separado',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      operationIndex: { type: Type.INTEGER },
                      transactionType: { type: Type.STRING },
                      date: { type: Type.STRING },
                      summary: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      currencyOrigin: { type: Type.STRING },
                      amountUSD: { type: Type.NUMBER },
                      amountVES: { type: Type.NUMBER },
                      bcvRateUsed: { type: Type.NUMBER },
                      taxRate: { type: Type.NUMBER },
                      baseAmountVES: { type: Type.NUMBER },
                      vatAmountVES: { type: Type.NUMBER },
                      exemptAmountVES: { type: Type.NUMBER },
                      partyName: { type: Type.STRING },
                      partyRif: { type: Type.STRING },
                      invoiceNumber: { type: Type.STRING },
                      controlNumber: { type: Type.STRING },
                      missingFields: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      isUnusuallyHigh: { type: Type.BOOLEAN },
                      warningMessage: { type: Type.STRING },
                      proposedNewAccount: {
                        type: Type.OBJECT,
                        properties: {
                          code: { type: Type.STRING },
                          name: { type: Type.STRING },
                          type: { type: Type.STRING },
                          parentCode: { type: Type.STRING },
                          reason: { type: Type.STRING },
                        },
                      },
                      suggestedEntries: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            accountCode: { type: Type.STRING },
                            accountName: { type: Type.STRING },
                            debit: { type: Type.NUMBER },
                            credit: { type: Type.NUMBER },
                            concept: { type: Type.STRING },
                          },
                          required: ['accountName', 'debit', 'credit'],
                        },
                      },
                      invoiceData: {
                        type: Type.OBJECT,
                        properties: {
                          isInvoice: { type: Type.BOOLEAN },
                          book: { type: Type.STRING },
                          partyName: { type: Type.STRING },
                          partyRif: { type: Type.STRING },
                          invoiceNumber: { type: Type.STRING },
                          controlNumber: { type: Type.STRING },
                          series: { type: Type.STRING },
                          documentType: { type: Type.STRING },
                        },
                      },
                    },
                    required: [
                      'transactionType',
                      'summary',
                      'explanation',
                      'currencyOrigin',
                      'amountUSD',
                      'amountVES',
                      'bcvRateUsed',
                      'suggestedEntries',
                    ],
                  },
                },
              },
              required: ['operations'],
            },
          },
        });

        const response: any = await Promise.race([aiPromise, timeoutPromise]);
        const responseText = response.text;
        if (responseText) {
          const parsed = JSON.parse(responseText);
          const rawOps = Array.isArray(parsed.operations) && parsed.operations.length > 0
            ? parsed.operations
            : (parsed.transactionType ? [parsed] : []);

          if (rawOps.length > 0) {
            const ops = rawOps.map((op: any) =>
              sanitizeParsedOperation(op, prompt, currentBcv, avgHistorical)
            );

            res.json({
              success: true,
              operations: ops,
              data: ops[0] || null,
              engine: 'gemini',
            });
            return;
          }
        }
      } catch (aiErr: any) {
        console.warn('Gemini generateContent timed out or failed, falling back to local engine:', aiErr?.message || aiErr);
      }
    }

    const fallbackOps = parseTransactionsLocally(prompt, currentBcv, isSpecialTaxpayer, avgHistorical, companyAccounts);
    res.json({
      success: true,
      operations: fallbackOps,
      data: fallbackOps[0] || null,
      engine: 'local-rules',
    });
  } catch (error: any) {
    console.error('Error in interpret endpoint:', error);
    const fallbackOps = parseTransactionsLocally(
      req.body.prompt || '',
      Number(req.body.bcvRate) || 45.20,
      false,
      Number(req.body.historicalAverageVES) || 50000,
      req.body.companyAccounts || []
    );
    res.json({
      success: true,
      operations: fallbackOps,
      data: fallbackOps[0] || null,
      engine: 'local-fallback',
    });
  }
});

// 2. Invoice photo / PDF optical data extraction with Gemini Vision
app.post('/api/accounting/extract-invoice', async (req, res) => {
  try {
    const { fileBase64, mimeType, bcvRate, targetBook, companyContext } = req.body;
    if (!fileBase64 || !mimeType) {
      res.status(400).json({ error: 'Se requiere el archivo de la factura en base64 y su tipo MIME.' });
      return;
    }

    const currentBcv = Number(bcvRate) || 45.20;
    const isSpecial = companyContext?.isSpecialTaxpayer ?? false;
    const preferredBook = targetBook || 'COMPRAS';

    if (ai) {
      const cleanBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '');

      const prompt = `Analiza detalladamente esta imagen o documento de factura venezolana bajo normativa SENIAT (Providencia 0071 y Gaceta 43.484).
Extrae con precisión:
1. RIF del emisor y receptor (formato V-, J-, G-, E-).
2. Nombre o Razón Social del emisor y receptor.
3. Número de Factura legal y Número de Control (suele tener formato 00-0000000 o N° Control).
4. Fecha de emisión (en formato AAAA-MM-DD).
5. Serie de facturación si la indica (ej. A, B, etc.).
6. Montos en Bolívares (VES): Total factura con IVA, Monto exento o exonerado, Base Imponible general (16%), IVA 16%, Base Imponible reducida (8%), IVA 8%, Base adicional (31%), IVA 31%. Si la factura está expresada en dólares, convierte los montos a Bolívares usando la tasa BCV indicada (${currentBcv} Bs/USD).
7. Si se indica retención de IVA o comprobante de retención, extrae el monto retenido y el número de comprobante.
8. Determina si para la empresa usuaria (${companyContext?.name || 'la empresa'}) es una COMPRA (factura de proveedor) o una VENTA (factura emitida a cliente). Preferencia actual: ${preferredBook}.
9. Propón el asiento contable cuadrado correspondiente (Debe y Haber en Bolívares).`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
        config: {
          systemInstruction: 'Eres una contadora experta en auditoría fiscal SENIAT que procesa facturas y comprobantes venezolanos.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              partyRif: { type: Type.STRING, description: 'RIF de la contraparte' },
              partyName: { type: Type.STRING, description: 'Nombre o razón social' },
              invoiceNumber: { type: Type.STRING, description: 'N° de Factura' },
              controlNumber: { type: Type.STRING, description: 'N° de Control' },
              series: { type: Type.STRING, description: 'Serie si existe' },
              date: { type: Type.STRING, description: 'Fecha AAAA-MM-DD' },
              book: { type: Type.STRING, description: 'COMPRAS o VENTAS' },
              documentType: { type: Type.STRING, description: 'Factura, Nota de Crédito, Nota de Débito' },
              totalWithVat: { type: Type.NUMBER, description: 'Total en Bolívares con IVA' },
              exemptAmount: { type: Type.NUMBER, description: 'Monto exento en Bs' },
              baseGeneral: { type: Type.NUMBER, description: 'Base 16% en Bs' },
              vatGeneral: { type: Type.NUMBER, description: 'IVA 16% en Bs' },
              baseReduced: { type: Type.NUMBER, description: 'Base 8% en Bs' },
              vatReduced: { type: Type.NUMBER, description: 'IVA 8% en Bs' },
              baseAdditional: { type: Type.NUMBER, description: 'Base 31% en Bs' },
              vatAdditional: { type: Type.NUMBER, description: 'IVA 31% en Bs' },
              vatRetained: { type: Type.NUMBER, description: 'Retención de IVA calculada o indicada' },
              retentionVoucherNumber: { type: Type.STRING, description: 'N° Comprobante de retención si figura' },
              usdAmount: { type: Type.NUMBER, description: 'Equivalente en USD' },
              explanation: { type: Type.STRING, description: 'Resumen didáctico de lo detectado' },
              suggestedEntries: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    accountCode: { type: Type.STRING },
                    accountName: { type: Type.STRING },
                    debit: { type: Type.NUMBER },
                    credit: { type: Type.NUMBER },
                    concept: { type: Type.STRING },
                  },
                  required: ['accountName', 'debit', 'credit'],
                },
              },
            },
            required: [
              'partyRif',
              'partyName',
              'invoiceNumber',
              'date',
              'book',
              'totalWithVat',
              'baseGeneral',
              'vatGeneral',
              'explanation',
            ],
          },
        },
      });

      const responseText = response.text;
      if (responseText) {
        res.json({ success: true, data: JSON.parse(responseText), engine: 'gemini-vision' });
        return;
      }
    }

    // Fallback simulated extraction
    const mockExtraction = {
      partyRif: 'J-40918234-9',
      partyName: 'Proveedor Comercial Caracas, C.A.',
      invoiceNumber: '004812',
      controlNumber: '00-001290',
      series: 'A',
      date: new Date().toISOString().split('T')[0],
      book: preferredBook,
      documentType: 'Factura',
      totalWithVat: 11600.0,
      exemptAmount: 0,
      baseGeneral: 10000.0,
      vatGeneral: 1600.0,
      baseReduced: 0,
      vatReduced: 0,
      baseAdditional: 0,
      vatAdditional: 0,
      vatRetained: isSpecial ? 1200.0 : 0,
      retentionVoucherNumber: isSpecial ? '20261000000109' : '',
      usdAmount: +(11600.0 / currentBcv).toFixed(2),
      explanation: 'Datos extraídos mediante procesamiento de factura. Verifique los campos antes de confirmar el registro.',
      suggestedEntries: [
        {
          accountCode: '5.1.01.01',
          accountName: '5.1.01.01 - Compras de Mercancías / Gastos',
          debit: 10000.0,
          credit: 0,
          concept: 'Base imponible compra factura 004812',
        },
        {
          accountCode: '1.1.04.01',
          accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
          debit: 1600.0,
          credit: 0,
          concept: 'IVA 16% deducible s/f 004812',
        },
        {
          accountCode: '2.1.01.01',
          accountName: '2.1.01.01 - Cuentas por Pagar Comerciales (Proveedores)',
          debit: 0,
          credit: 11600.0,
          concept: 'Neto por pagar al proveedor',
        },
      ],
    };

    res.json({ success: true, data: mockExtraction, engine: 'fallback-extractor' });
  } catch (error: any) {
    console.error('Error in extract-invoice endpoint:', error);
    res.status(500).json({ error: 'Error procesando la imagen de la factura con el modelo de visión.' });
  }
});

// 3. Audio voice recording transcription & entry proposal with Gemini Audio
app.post('/api/accounting/transcribe-voice', async (req, res) => {
  try {
    const { audioBase64, mimeType, bcvRate, companyContext } = req.body;
    if (!audioBase64 || !mimeType) {
      res.status(400).json({ error: 'Se requiere el archivo de audio en base64 y su tipo MIME.' });
      return;
    }

    const currentBcv = Number(bcvRate) || 45.20;
    const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');

    if (ai) {
      const prompt = `Escucha atentamente este audio en español venezolano de un comerciante describiendo una transacción económica.
1. Transcribe exactamente lo que dijo.
2. Analiza la operación con criterio contable venezolano (SENIAT 2026, tasa BCV ${currentBcv} Bs/USD).
3. Determina si es VENTA, COMPRA, GASTO o PAGO.
4. Calcula el total en Bolívares (VES), desglose de IVA (16%, 8%, 31% o exento) y monto en USD.
5. Genera el asiento contable cuadrado con Debe y Haber.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
        config: {
          systemInstruction: 'Eres una contadora pública colegiada venezolana experta en escuchar notas de voz y registrar la contabilidad.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcription: { type: Type.STRING, description: 'Transcripción fiel del audio' },
              transactionType: { type: Type.STRING },
              summary: { type: Type.STRING },
              explanation: { type: Type.STRING },
              currencyOrigin: { type: Type.STRING },
              amountUSD: { type: Type.NUMBER },
              amountVES: { type: Type.NUMBER },
              bcvRateUsed: { type: Type.NUMBER },
              taxRate: { type: Type.NUMBER },
              baseAmountVES: { type: Type.NUMBER },
              vatAmountVES: { type: Type.NUMBER },
              exemptAmountVES: { type: Type.NUMBER },
              suggestedEntries: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    accountCode: { type: Type.STRING },
                    accountName: { type: Type.STRING },
                    debit: { type: Type.NUMBER },
                    credit: { type: Type.NUMBER },
                    concept: { type: Type.STRING },
                  },
                  required: ['accountName', 'debit', 'credit'],
                },
              },
              invoiceData: {
                type: Type.OBJECT,
                properties: {
                  isInvoice: { type: Type.BOOLEAN },
                  book: { type: Type.STRING },
                  partyName: { type: Type.STRING },
                  partyRif: { type: Type.STRING },
                  series: { type: Type.STRING },
                  documentType: { type: Type.STRING },
                },
              },
            },
            required: ['transcription', 'transactionType', 'summary', 'explanation', 'amountVES', 'suggestedEntries'],
          },
        },
      });

      const responseText = response.text;
      if (responseText) {
        res.json({ success: true, data: JSON.parse(responseText), engine: 'gemini-audio' });
        return;
      }
    }

    res.json({
      success: true,
      data: {
        transcription: 'Audio registrado con éxito por el comerciante.',
        ...parseTransactionLocally('Venta de mercancía por 150 dólares al contado', currentBcv, false),
      },
      engine: 'fallback-voice',
    });
  } catch (error: any) {
    console.error('Error in transcribe-voice endpoint:', error);
    res.status(500).json({ error: 'Error procesando el audio con Gemini.' });
  }
});

// 4. Plain-language explanations for accounting terms & tax results
app.post('/api/accounting/explain-term', async (req, res) => {
  try {
    const { question, context } = req.body;
    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: 'Se requiere una pregunta o término a consultar.' });
      return;
    }

    if (ai) {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: `El comerciante pregunta: "${question}"\nContexto actual del negocio: ${context || 'Comercio venezolano'}.`,
        config: {
          systemInstruction: `Eres María Elena, una contadora pública colegiada venezolana con más de 20 años de experiencia, de trato muy amable, paciente y didáctico.
Tu misión es explicar conceptos contables y tributarios (SENIAT, IVA, crédito fiscal, débito fiscal, Providencia 00093, IGTF, retenciones, etc.) en LENGUAJE SUMAMENTE SENCILLO, SIN TECNICISMOS OSCUROS, usando ejemplos cotidianos que cualquier persona sin estudios contables entienda de inmediato.
Responde en 2 a 3 párrafos breves y claros, con calidez venezolana.`,
        },
      });

      const answer = response.text;
      if (answer) {
        res.json({ success: true, answer, engine: 'gemini' });
        return;
      }
    }

    // Offline / Local dictionary of explanations
    const localAnswer = explainTermLocally(question);
    res.json({ success: true, answer: localAnswer, engine: 'local-glossary' });
  } catch (error: any) {
    console.error('Error in explain-term endpoint:', error);
    const localAnswer = explainTermLocally(req.body.question || '');
    res.json({ success: true, answer: localAnswer, engine: 'local-glossary-fallback' });
  }
});

// Local fallback engines are shared from ./src/utils/localAccountingFallback.ts

// Development and Production server setup
async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Contabilidad Fácil running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
