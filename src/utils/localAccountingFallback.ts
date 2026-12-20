/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ParsedAccountingLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  concept: string;
}

export interface ProposedNewAccount {
  code: string;
  name: string;
  type: 'Activo' | 'Pasivo' | 'Patrimonio' | 'Ingresos' | 'Costos' | 'Gastos' | string;
  parentCode: string;
  reason: string;
}

export interface ParsedInvoiceData {
  isInvoice: boolean;
  book: 'VENTAS' | 'COMPRAS' | string;
  partyName: string;
  partyRif: string;
  invoiceNumber: string;
  controlNumber: string;
  series: string;
  documentType: string;
}

export interface CompanyAccountInput {
  code: string;
  name: string;
  type: string;
}

export interface ParsedOperation {
  operationIndex?: number;
  transactionType: string;
  date: string;
  summary: string;
  explanation: string;
  currencyOrigin: 'USD' | 'VES' | string;
  amountUSD: number;
  amountVES: number;
  bcvRateUsed: number;
  taxRate: number;
  baseAmountVES: number;
  vatAmountVES: number;
  exemptAmountVES: number;
  partyName: string;
  partyRif: string;
  invoiceNumber: string;
  controlNumber: string;
  missingFields: string[];
  isUnusuallyHigh?: boolean;
  isAmountAmbiguous?: boolean;
  warningMessage?: string;
  proposedNewAccount?: ProposedNewAccount;
  suggestedEntries: ParsedAccountingLine[];
  invoiceData?: ParsedInvoiceData;
  transcription?: string;
}

export interface ParsedVenezuelanNumberResult {
  amount: number;
  isAmbiguous: boolean;
  formattedVES: string;
}

export function explainTermLocally(question: string): string {
  const q = (question || '').toLowerCase();

  if (q.includes('mas compras que ventas') || q.includes('más compras que ventas') || q.includes('excedente')) {
    return 'Cuando en un mes tus compras con factura superan a tus ventas, generas más Crédito Fiscal (IVA pagado en compras) que Débito Fiscal (IVA cobrado en ventas). En tu Forma 30 ante el SENIAT el resultado a pagar de ese mes será Bs. 0,00 y la diferencia a tu favor se convierte en "Excedente de Crédito Fiscal", el cual se arrastra automáticamente para descontarlo en los meses siguientes.';
  }
  if (q.includes('costo promedio ponderado') || q.includes('cpp') || q.includes('inventario')) {
    return 'El Costo Promedio Ponderado (CPP), establecido por la VEN-NIF PYME (Sección 13), recalcula el costo unitario de cada producto cada vez que realizas una compra: suma el valor total del inventario que ya tenías más el costo neto (sin IVA) de la nueva compra, y lo divide entre la suma total de unidades disponibles. Así mantienes valorado tu inventario de forma justa y actualizada ante cambios de precios.';
  }
  if (q.includes('credito fiscal') || q.includes('crédito fiscal')) {
    return 'El crédito fiscal es el IVA que tú pagas cuando compras mercancía o pagas servicios para tu negocio con una factura legal. Imagínalo como un "saldo a tu favor" ante el SENIAT. Cuando tú vendes, cobras IVA a tus clientes (débito fiscal), y al final del mes le restas a ese IVA todo el crédito fiscal que pagaste en tus compras. Si compraste más de lo que vendiste, no pagas IVA y te queda un excedente para el mes siguiente.';
  }
  if (q.includes('debito fiscal') || q.includes('débito fiscal')) {
    return 'El débito fiscal es el IVA (generalmente 16%) que tú le cobras a tus clientes cuando les vendes un producto o servicio. Ese dinero del IVA no es ganancia de tu negocio: tú solo eres un recaudador del SENIAT. Al final del mes, sumas todo ese IVA recaudado, le restas tus créditos fiscales (IVA de compras) y le transfieres la diferencia al Estado.';
  }
  if (q.includes('retencion') || q.includes('retención') || q.includes('75%')) {
    return 'La retención del 75% ocurre cuando le vendes a una empresa grande que fue notificada por el SENIAT como "Contribuyente Especial". En vez de pagarte la factura completa con todo el IVA, ese cliente está obligado por ley a retener el 75% del IVA y entregarte un documento llamado "Comprobante de Retención". Ese comprobante vale dinero fiscal para ti: en tu declaración mensual de IVA (Forma 30), lo descuentas directamente del monto que te toque pagar.';
  }
  if (q.includes('igtf') || q.includes('3%')) {
    return 'El IGTF (Impuesto a las Grandes Transacciones Financieras) del 3% se aplica cuando un cliente paga en dólares o divisas en efectivo o transferencia internacional a un Contribuyente Especial designado como agente de percepción. Es un impuesto adicional que cobra el vendedor por separado y debe enterarse quincenalmente al SENIAT.';
  }
  if (q.includes('providencia') || q.includes('00093') || q.includes('maquina fiscal') || q.includes('máquina')) {
    return 'La Providencia SNAT/2026/00093 (publicada en Gaceta 43.484 del 21/10/2026) eliminó la obligación estricta de tener máquinas fiscales costosas. Ahora puedes elegir libremente facturar por la página web o App del SENIAT, por imprenta digital autorizada o por máquina fiscal si ya tienes una. Entra plenamente en vigor el 19 de abril de 2027 tras 180 días de período de transición.';
  }

  return 'En la contabilidad venezolana, la regla de oro es tener siempre respaldo de cada movimiento mediante una factura legal con RIF y número de control. Toda compra con IVA te genera crédito fiscal a favor, y toda venta genera un débito fiscal que debes declarar mensualmente ante el SENIAT.';
}

export function parseVenezuelanNumber(val: string): ParsedVenezuelanNumberResult {
  if (!val) return { amount: 0, isAmbiguous: false, formattedVES: 'Bs. 0,00' };

  let clean = String(val).trim().toLowerCase();

  // Multipliers: "mil" / "millon" / "millones"
  let multiplier = 1;
  const milMatch = clean.match(/([\d\s.,]+)\s*mil(?:es)?\b/i);
  const millonMatch = clean.match(/([\d\s.,]+)\s*mill[oó]n(?:es)?\b/i);

  if (millonMatch) {
    clean = millonMatch[1].trim();
    multiplier = 1000000;
  } else if (milMatch) {
    clean = milMatch[1].trim();
    multiplier = 1000;
  }

  // Remove whitespace between numbers (e.g. "18 000" -> "18000")
  clean = clean.replace(/(\d)\s+(\d)/g, '$1$2').trim();

  let isAmbiguous = false;
  let parsed = 0;

  if (clean.includes('.') && clean.includes(',')) {
    // Standard Venezuelan format: 18.000,50 or 1.500.000,25 (dots = thousands, comma = decimal)
    clean = clean.replace(/\./g, '').replace(',', '.');
    parsed = parseFloat(clean);
  } else if (clean.includes(',')) {
    // Comma as decimal: 18000,50 or 15,52
    clean = clean.replace(',', '.');
    parsed = parseFloat(clean);
  } else if (clean.includes('.')) {
    // Only dot present:
    const dotCount = (clean.match(/\./g) || []).length;
    if (dotCount > 1) {
      // Multiple dots: 1.500.000 -> thousands!
      clean = clean.replace(/\./g, '');
      parsed = parseFloat(clean);
    } else {
      // Single dot: e.g. "18.000" vs "18.50"
      const parts = clean.split('.');
      if (parts[1] && parts[1].length === 3) {
        // In Venezuela, single dot with exactly 3 digits is thousands (e.g. 18.000 = 18000, 1.500 = 1500)
        parsed = parseFloat(parts[0] + parts[1]);
        isAmbiguous = true;
      } else {
        // Dot with 1 or 2 digits is decimal
        parsed = parseFloat(clean);
      }
    }
  } else {
    parsed = parseFloat(clean);
  }

  const finalAmount = isNaN(parsed) ? 0 : +(parsed * multiplier).toFixed(2);
  const formattedVES = `Bs. ${finalAmount.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  return { amount: finalAmount, isAmbiguous, formattedVES };
}

export function cleanNumberString(val: string): number {
  return parseVenezuelanNumber(val).amount;
}

// STRICT ANTI-ERROR SANITIZER (RULES 1, 2, 4 & 5)
export function sanitizeParsedOperation<T extends Record<string, any>>(
  op: T,
  rawSegmentText: string,
  currentBcv: number,
  avgHistorical: number
): T {
  if (!op) return op;

  const missingFields: string[] = Array.isArray(op.missingFields) ? [...op.missingFields] : [];

  // 1. Collect all identifier digit patterns found in raw text or extracted fields
  const identifierDigitsList: string[] = [];

  // RIFs in text or in op.partyRif (e.g. J-31089234-5)
  const rifMatches =
    (rawSegmentText + ' ' + (op.partyRif || '')).match(/[VEJPGvejpg]-?\d{6,9}-?\d?/gi) || [];
  for (const rm of rifMatches) {
    const dOnly = rm.replace(/\D/g, '');
    if (dOnly.length >= 6) {
      identifierDigitsList.push(dOnly);
      identifierDigitsList.push(dOnly.slice(0, -1)); // without check digit
    }
  }

  // Cédulas
  const ciMatches =
    (rawSegmentText + ' ' + (op.partyRif || '')).match(
      /(?:c\.?i\.?|c[eé]dula|ci)\s*(?:v|e)?-?\s*(\d{6,9})/gi
    ) || [];
  for (const cm of ciMatches) {
    const dOnly = cm.replace(/\D/g, '');
    if (dOnly.length >= 6) identifierDigitsList.push(dOnly);
  }

  // Invoice numbers
  if (op.invoiceNumber) {
    const dOnly = String(op.invoiceNumber).replace(/\D/g, '');
    if (dOnly.length >= 3) identifierDigitsList.push(dOnly);
  }
  const invMatches =
    rawSegmentText.match(
      /\b(?:facturas?|fac\b|fac\.|nro\.?\s*factura|factura\s*n[°o.]?)\s*#?\s*([0-9-]+)/gi
    ) || [];
  for (const im of invMatches) {
    const dOnly = im.replace(/\D/g, '');
    if (dOnly.length >= 3) identifierDigitsList.push(dOnly);
  }

  // Control numbers
  if (op.controlNumber) {
    const dOnly = String(op.controlNumber).replace(/\D/g, '');
    if (dOnly.length >= 3) identifierDigitsList.push(dOnly);
  }

  // Phone numbers (0414, 0424, 0412, etc.)
  const phoneMatches =
    rawSegmentText.match(/(?:0414|0424|0412|0416|0426|0212|0241|0261)[\s-]?\d{7}/gi) || [];
  for (const pm of phoneMatches) {
    const dOnly = pm.replace(/\D/g, '');
    if (dOnly.length >= 7) identifierDigitsList.push(dOnly);
  }

  // Bank account numbers (20 digits)
  const bankMatches =
    rawSegmentText.match(/\b01\d{2}[-\s]?\d{4}[-\s]?\d{2}[-\s]?\d{10}\b/gi) || [];
  for (const bm of bankMatches) {
    const dOnly = bm.replace(/\D/g, '');
    if (dOnly.length >= 10) identifierDigitsList.push(dOnly);
  }

  // Dates and years
  const dateMatches =
    rawSegmentText.match(/\b\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})\b/gi) || [];
  for (const dm of dateMatches) {
    const dOnly = dm.replace(/\D/g, '');
    if (dOnly.length >= 4) identifierDigitsList.push(dOnly);
  }
  const yearMatches = rawSegmentText.match(/\b202[0-9]\b/gi) || [];
  for (const ym of yearMatches) {
    identifierDigitsList.push(ym);
  }

  // Check if text has ANY monetary indicator
  const hasMonetaryIndicator =
    /(?:\$|usd|d[oó]lares?|bs\.?|ves|bol[ií]vares?|pagu[eé]|cobr[eé]|vend[ií]\s+por|compr[eé]\s+por|cost[oó]|total\s+de|monto\s+de|valor\s+de|precio)/i.test(
      rawSegmentText
    );

  const numUSD = Number(op.amountUSD) || 0;
  const numVES = Number(op.amountVES) || 0;
  const strUSD = String(Math.round(numUSD));
  const strVES = String(Math.round(numVES));

  let amountIsIdentifier = false;
  for (const idDigits of identifierDigitsList) {
    if (
      (strUSD.length >= 5 && idDigits.includes(strUSD)) ||
      (idDigits.length >= 5 && strUSD.includes(idDigits)) ||
      (strVES.length >= 5 && idDigits.includes(strVES)) ||
      (idDigits.length >= 5 && strVES.includes(idDigits))
    ) {
      amountIsIdentifier = true;
      break;
    }
  }

  // RULE 1 & 2: If amount matches an identifier OR there's no monetary context in text, reset amount to 0
  if (amountIsIdentifier || !hasMonetaryIndicator || (numUSD <= 0 && numVES <= 0)) {
    (op as any).amountUSD = 0;
    (op as any).amountVES = 0;
    (op as any).baseAmountVES = 0;
    (op as any).vatAmountVES = 0;
    (op as any).exemptAmountVES = 0;
    (op as any).suggestedEntries = [];
    missingFields.push('amount');
    if (amountIsIdentifier) {
      (op as any).explanation =
        'Se detectó que un número de identificación (como el RIF o factura) fue tomado erróneamente como importe. Por seguridad contable, el monto se ha restablecido a cero y se solicita que ingrese el monto real.';
      (op as any).warningMessage =
        'El monto fue bloqueado porque correspondía al número de RIF o identificador.';
    } else {
      (op as any).explanation =
        'No se indicó un monto monetario explícito (en Bs. o USD) para esta operación. Por favor ingrese el importe antes de generar el asiento.';
    }
  }

  // RULE 4: Never silently fill with generic placeholders
  const genericParties = [
    'cliente general',
    'proveedor general',
    'general',
    'consumidor final',
    'cliente',
    'proveedor',
    'tercero',
    'sin nombre',
    'n/a',
    'no especificado',
    'desconocido',
    'por definir',
  ];
  if (!op.partyName || genericParties.includes(String(op.partyName).trim().toLowerCase())) {
    (op as any).partyName = '';
    missingFields.push('partyName');
  }

  const genericInvoices = [
    'factura s/n',
    's/n',
    'sn',
    'sin numero',
    'sin número',
    '0',
    '000000',
    'n/a',
    'por definir',
    'pendiente',
  ];
  if (
    !op.invoiceNumber ||
    genericInvoices.includes(String(op.invoiceNumber).trim().toLowerCase()) ||
    /^factura\s*s\/?n$/i.test(String(op.invoiceNumber).trim())
  ) {
    (op as any).invoiceNumber = '';
    if (op.transactionType === 'VENTA' || op.transactionType === 'COMPRA') {
      const rawInvMatch = rawSegmentText.match(
        /\b(?:facturas?|fac\b|fac\.|nro\.?\s*factura|n[úu]m(?:ero)?\.?\s*factura|factura\s*n[°ºo.]?|n[°º]\s*factura)\s*(?:[:#°ºnN.-]|\bn[úu]m(?:ero)?\.?|\bnro\.?|\bno\.?)*\s*([A-Za-z0-9-]+)/i
      );
      if (rawInvMatch && !genericInvoices.includes(rawInvMatch[1].toLowerCase())) {
        (op as any).invoiceNumber = rawInvMatch[1].trim();
      } else {
        missingFields.push('invoiceNumber');
      }
    }
  }

  const genericRifs = ['j-00000000-0', 'v-00000000-0', '00000000-0', '00000000', '0'];
  if (!op.partyRif || genericRifs.includes(String(op.partyRif).trim().toLowerCase())) {
    (op as any).partyRif = '';
    missingFields.push('partyRif');
  }

  // VENEZUELAN THOUSANDS RECOVERY:
  const rawThousandMatch = rawSegmentText.match(
    /(?:por|de|bs\.?|bol[ií]vares?|\$|usd)?\s*(\d{1,4})\.000\b/i
  );
  const rawMilMatch = rawSegmentText.match(/(\d+(?:[.,]\d+)?)\s*mil(?:es)?\b/i);
  let effectiveVES = Number(op.amountVES) || 0;
  let effectiveUSD = Number(op.amountUSD) || 0;
  const safeBcv = currentBcv > 0 ? currentBcv : 896.1225;

  if (rawThousandMatch && effectiveVES > 0 && effectiveVES < 1000) {
    const recovered = parseFloat(rawThousandMatch[1]) * 1000;
    if (op.currencyOrigin === 'USD') {
      (op as any).amountUSD = recovered;
      (op as any).amountVES = +(recovered * safeBcv).toFixed(2);
    } else {
      (op as any).amountVES = recovered;
      (op as any).amountUSD = +(recovered / safeBcv).toFixed(2);
    }
    (op as any).isAmountAmbiguous = true;
    effectiveVES = (op as any).amountVES;
    effectiveUSD = (op as any).amountUSD;
    if (op.taxRate === 16) {
      (op as any).baseAmountVES = +(effectiveVES / 1.16).toFixed(2);
      (op as any).vatAmountVES = +(effectiveVES - (op as any).baseAmountVES).toFixed(2);
    }
  } else if (rawMilMatch && effectiveVES > 0 && effectiveVES < 1000) {
    const multVal = parseFloat(rawMilMatch[1].replace(',', '.')) * 1000;
    if (op.currencyOrigin === 'USD') {
      (op as any).amountUSD = multVal;
      (op as any).amountVES = +(multVal * safeBcv).toFixed(2);
    } else {
      (op as any).amountVES = multVal;
      (op as any).amountUSD = +(multVal / safeBcv).toFixed(2);
    }
    effectiveVES = (op as any).amountVES;
    effectiveUSD = (op as any).amountUSD;
    if (op.taxRate === 16) {
      (op as any).baseAmountVES = +(effectiveVES / 1.16).toFixed(2);
      (op as any).vatAmountVES = +(effectiveVES - (op as any).baseAmountVES).toFixed(2);
    }
  }

  // Check if amount in raw text was ambiguous (single dot followed by 3 digits like 18.000 or 1.500)
  if (/(?:^|\s)\d{1,4}\.\d{3}(?:[^\d]|$)/.test(rawSegmentText)) {
    (op as any).isAmountAmbiguous = true;
  }

  // RULE 5: Outlier warning
  const isUnusuallyHigh =
    effectiveVES > avgHistorical * 3 || effectiveVES > 200000 || effectiveUSD > 5000;

  if (isUnusuallyHigh && effectiveVES > 0) {
    (op as any).isUnusuallyHigh = true;
    (op as any).warningMessage =
      '⚠️ Este monto (Bs. ' +
      effectiveVES.toLocaleString('es-VE', { minimumFractionDigits: 2 }) +
      ') es mucho mayor que lo habitual para la empresa (promedio histórico: Bs. ' +
      avgHistorical.toLocaleString('es-VE', { minimumFractionDigits: 2 }) +
      '). Requiere confirmación expresa antes de guardar para verificar que no corresponda a un número de RIF, cédula o factura.';
  } else if (op.isAmountAmbiguous) {
    (op as any).warningMessage =
      'ℹ️ Monto interpretado según norma venezolana: Bs. ' +
      effectiveVES.toLocaleString('es-VE', { minimumFractionDigits: 2 }) +
      ' (punto de miles). Verifique la cifra antes de registrar.';
  } else if (!amountIsIdentifier) {
    (op as any).isUnusuallyHigh = false;
    (op as any).warningMessage = '';
  }

  (op as any).missingFields = Array.from(new Set(missingFields));
  return op;
}

export function parseTransactionsLocally(
  prompt: string,
  bcvRate: number,
  _isSpecialTaxpayer: boolean,
  avgHistorical: number = 50000,
  _companyAccounts: CompanyAccountInput[] = []
): ParsedOperation[] {
  const safePrompt = (prompt || '').trim();
  if (!safePrompt) return [];

  // Split potential multiple operations: by newlines, bullet points, semicolons, or numbered list prefixes (1. 2.)
  const rawSegments = safePrompt
    .split(/(?:\r?\n)+(?:\d{1,2}[.)]\s+)?|;\s*(?:\d{1,2}[.)]\s+)?|(?:\s*[-•*]\s+)/)
    .map((s) => s.replace(/^\d{1,2}[.)]\s+/, '').trim())
    .filter((s) => s.length > 5);

  // Filter out non-operational lines (headings, notes, greetings)
  const nonOperationalKeywords = [
    'operaciones',
    'resumen',
    'nota',
    'asientos',
    'atentamente',
    'buenos dias',
    'buenas tardes',
    'estimado',
  ];
  const operationalSegments = rawSegments.filter((seg) => {
    const sLower = seg.toLowerCase();
    if (nonOperationalKeywords.some((kw) => sLower === kw || sLower.startsWith(`${kw}:`))) {
      return false;
    }
    return (
      sLower.includes('vendi') ||
      sLower.includes('vendí') ||
      sLower.includes('venta') ||
      sLower.includes('compre') ||
      sLower.includes('compré') ||
      sLower.includes('compra') ||
      sLower.includes('pague') ||
      sLower.includes('pagué') ||
      sLower.includes('cobre') ||
      sLower.includes('cobré') ||
      sLower.includes('gasto') ||
      sLower.includes('factur') ||
      sLower.includes('$') ||
      sLower.includes('usd') ||
      sLower.includes('bs') ||
      sLower.includes('dolar') ||
      sLower.includes('bolivar')
    );
  });

  const segmentsToProcess = operationalSegments.length > 0 ? operationalSegments : [safePrompt];

  const results: ParsedOperation[] = segmentsToProcess.map((segment, idx) => {
    let workingText = segment;
    const missingFields: string[] = [];

    // 1. EXTRACT IDENTIFIERS FIRST AND STRIP FROM TEXT SO THEY ARE NEVER PARSED AS AMOUNTS
    // A) Extract RIF (e.g. J-31089234-5, V-14258900-1, G-20000000-0)
    let partyRif = '';
    const rifMatch = workingText.match(/\b([VEJPGvejpg]-?\d{7,9}-?\d?)\b/i);
    if (rifMatch) {
      partyRif = rifMatch[1].toUpperCase();
      if (!partyRif.includes('-')) {
        const letter = partyRif.charAt(0);
        const digits = partyRif.slice(1);
        if (digits.length >= 8) {
          partyRif = `${letter}-${digits.slice(0, digits.length - 1)}-${digits.slice(-1)}`;
        }
      }
      workingText = workingText.replace(rifMatch[0], ' ');
    }

    // B) Extract and strip Cédula
    const ciMatch = workingText.match(/\b(?:C\.?I\.?|c[eé]dula|ci)\s*(?:V|E)?-?\s*(\d{6,9})\b/i);
    if (ciMatch) {
      if (!partyRif) {
        partyRif = `V-${ciMatch[1]}`;
      }
      workingText = workingText.replace(ciMatch[0], ' ');
    }

    // C) Extract and strip Invoice Number
    let invoiceNumber = '';
    const invMatch = workingText.match(
      /\b(?:facturas?|fac\b|fac\.|nro\.?\s*factura|n[úu]m(?:ero)?\.?\s*factura|factura\s*n[°ºo.]?|n[°º]\s*factura)\s*(?:[:#°ºnN.-]|\bn[úu]m(?:ero)?\.?|\bnro\.?|\bno\.?)*\s*([A-Za-z0-9-]+)/i
    );
    if (invMatch) {
      invoiceNumber = invMatch[1].trim();
      workingText = workingText.replace(invMatch[0], ' ');
    }

    // D) Extract and strip Control Number
    let controlNumber = '';
    const ctrlMatch = workingText.match(/(?:control|nro\.?\s*control)\s*#?\s*([0-9-]+)/i);
    if (ctrlMatch) {
      controlNumber = ctrlMatch[1].trim();
      workingText = workingText.replace(ctrlMatch[0], ' ');
    }

    // E) Strip telephone numbers
    workingText = workingText.replace(
      /\b(?:0414|0424|0412|0416|0426|0212|0241|0261)[\s-]?\d{7}\b/gi,
      ' '
    );

    // F) Strip bank account numbers (20 digits)
    workingText = workingText.replace(/\b01\d{2}[-\s]?\d{4}[-\s]?\d{2}[-\s]?\d{10}\b/gi, ' ');

    // G) Strip dates (e.g. 21/10/2026, 2026)
    workingText = workingText.replace(/\b\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})\b/gi, ' ');
    workingText = workingText.replace(/\b202[0-9]\b/gi, ' ');

    // H) Strip account codes (e.g. 1.1.01.01)
    workingText = workingText.replace(/\b\d\.\d\.\d{2}(?:\.\d{2})?\b/gi, ' ');

    // I) Extract party name
    let partyName = '';
    const nameMatch = workingText.match(
      /(?:cliente|proveedor|empresa|a\s+favor\s+de|al\s+sr\.?|a\s+la\s+sra\.?|de\s+la\s+empresa|compr[eé]\s+a|vend[ií]\s+a)\s+([A-Za-zÁ-ÿ0-9\s.]+?)(?=\s+(?:rif|por|factura|con|el|\$|bs|seg[uú]n|\d|$))/i
    );
    if (nameMatch) {
      partyName = nameMatch[1].trim();
      workingText = workingText.replace(nameMatch[0], ' ');
    }

    // 2. PARSE MONETARY AMOUNT STRICTLY WITH MONETARY CONTEXT
    let rawAmount = 0;
    let currencyOrigin: 'USD' | 'VES' = 'VES';
    let amountFound = false;
    let isAmountAmbiguous = false;

    const dollarMatch = workingText.match(
      /(?:\$|usd|d[oó]lares?)\s*([\d]+(?:[\s.,]\d+)*(?:\s*(?:mil(?:es)?|mill[oó]n(?:es)?))?)|([\d]+(?:[\s.,]\d+)*(?:\s*(?:mil(?:es)?|mill[oó]n(?:es)?))?)\s*(?:\$|usd|d[oó]lares?)/i
    );
    if (dollarMatch) {
      const numStr = dollarMatch[1] || dollarMatch[2];
      const parsedRes = parseVenezuelanNumber(numStr);
      rawAmount = parsedRes.amount;
      isAmountAmbiguous = parsedRes.isAmbiguous;
      currencyOrigin = 'USD';
      amountFound = true;
    }

    if (!amountFound) {
      const bsMatch = workingText.match(
        /(?:bs\.?|ves|bol[ií]vares?)\s*([\d]+(?:[\s.,]\d+)*(?:\s*(?:mil(?:es)?|mill[oó]n(?:es)?))?)|([\d]+(?:[\s.,]\d+)*(?:\s*(?:mil(?:es)?|mill[oó]n(?:es)?))?)\s*(?:bs\.?|ves|bol[ií]vares?)/i
      );
      if (bsMatch) {
        const numStr = bsMatch[1] || bsMatch[2];
        const parsedRes = parseVenezuelanNumber(numStr);
        rawAmount = parsedRes.amount;
        isAmountAmbiguous = parsedRes.isAmbiguous;
        currencyOrigin = 'VES';
        amountFound = true;
      }
    }

    if (!amountFound) {
      const verbMatch = workingText.match(
        /(?:por|monto\s+de|valor\s+de|pagu[eé]|cobr[eé]|cost[oó]|total\s+de)\s*(?:de\s*)?(?:\$|usd|bs\.?|ves)?\s*([\d]+(?:[\s.,]\d+)*(?:\s*(?:mil(?:es)?|mill[oó]n(?:es)?))?)/i
      );
      if (verbMatch) {
        const parsedRes = parseVenezuelanNumber(verbMatch[1]);
        rawAmount = parsedRes.amount;
        isAmountAmbiguous = parsedRes.isAmbiguous;
        const lower = segment.toLowerCase();
        currencyOrigin =
          lower.includes('$') || lower.includes('usd') || lower.includes('dolar') ? 'USD' : 'VES';
        amountFound = true;
      }
    }

    if (!amountFound || rawAmount <= 0) {
      missingFields.push('amount');
      rawAmount = 0;
    }

    const currentBcv = bcvRate > 0 ? bcvRate : 896.1225;
    const amountUSD =
      currencyOrigin === 'USD'
        ? rawAmount
        : rawAmount > 0
          ? +(rawAmount / currentBcv).toFixed(2)
          : 0;
    const amountVES = currencyOrigin === 'USD' ? +(rawAmount * currentBcv).toFixed(2) : rawAmount;

    // Check transaction type
    const sLower = segment.toLowerCase();
    const isSale =
      sLower.includes('vendi') ||
      sLower.includes('vendí') ||
      sLower.includes('venta') ||
      sLower.includes('facture') ||
      sLower.includes('facturé');
    const isPayment = sLower.includes('pague') || sLower.includes('pagué') || sLower.includes('pago');
    const isCollection =
      sLower.includes('cobre') || sLower.includes('cobré') || sLower.includes('cobro');
    const isCredit =
      sLower.includes('credito') || sLower.includes('crédito') || sLower.includes('por cobrar');
    const isExempt =
      sLower.includes('harina') ||
      sLower.includes('leche') ||
      sLower.includes('arroz') ||
      sLower.includes('exento') ||
      sLower.includes('medicina') ||
      sLower.includes('huevo');

    let transactionType = 'COMPRA';
    if (isSale) transactionType = 'VENTA';
    else if (isCollection) transactionType = 'COBRO';
    else if (
      isPayment &&
      (sLower.includes('servicio') ||
        sLower.includes('cantv') ||
        sLower.includes('luz') ||
        sLower.includes('alquiler'))
    ) {
      transactionType = 'GASTO';
    } else if (isPayment) {
      transactionType = 'PAGO';
    }

    // Tax calculation
    const taxRate = isExempt ? 0 : 16;
    let baseAmountVES = amountVES;
    let vatAmountVES = 0;
    let exemptAmountVES = 0;

    if (isExempt) {
      exemptAmountVES = amountVES;
      baseAmountVES = 0;
    } else {
      baseAmountVES = +(amountVES / 1.16).toFixed(2);
      vatAmountVES = +(amountVES - baseAmountVES).toFixed(2);
    }

    // RULE 4: Check missing fields without silently defaulting to generic placeholders
    if (!partyName) missingFields.push('partyName');
    if (!partyRif) missingFields.push('partyRif');
    if ((isSale || (!isCollection && !isPayment)) && !invoiceNumber) {
      missingFields.push('invoiceNumber');
    }

    // RULE 5: Outlier / Anomaly Detection & Ambiguous Amounts
    const isUnusuallyHigh =
      amountVES > avgHistorical * 3 || amountVES > 500000 || amountUSD > 10000;
    let warningMessage = '';
    if (isUnusuallyHigh) {
      warningMessage =
        'Este monto es mucho mayor que lo habitual para la empresa, por favor confírmalo para asegurar que no se haya confundido un número de RIF, cédula o factura con un importe.';
    } else if (isAmountAmbiguous) {
      warningMessage = `ℹ️ Monto interpretado según norma venezolana: Bs. ${amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })} (punto de miles). Confirme la cifra antes de registrar.`;
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Build suggested balanced accounting entries
    const suggestedEntries: ParsedAccountingLine[] = [];
    let proposedNewAccount: ProposedNewAccount | undefined = undefined;
    const lowerSeg = segment.toLowerCase();
    let expenseAccountCode = isExempt ? '5.1.01.01' : '1.1.03.01';
    let expenseAccountName = isExempt
      ? '5.1.01.01 - Compras de Mercancías Exentas'
      : '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)';

    if (!isSale) {
      if (
        lowerSeg.includes('software') ||
        lowerSeg.includes('hosting') ||
        lowerSeg.includes('nube') ||
        lowerSeg.includes('servidor') ||
        lowerSeg.includes('suscripci')
      ) {
        proposedNewAccount = {
          code: '6.1.01.15',
          name: 'Software, Licencias y Servidores en la Nube',
          type: 'Gastos',
          parentCode: '6.1.01',
          reason:
            'Esta operación corresponde a tecnología y servicios digitales. Separarla en su propia subcuenta permite visualizar claramente el costo de infraestructura en el Estado de Resultados.',
        };
        expenseAccountCode = proposedNewAccount.code;
        expenseAccountName = `${proposedNewAccount.code} - ${proposedNewAccount.name}`;
      } else if (
        lowerSeg.includes('refrigeraci') ||
        lowerSeg.includes('cava') ||
        lowerSeg.includes('cadena de frio')
      ) {
        proposedNewAccount = {
          code: '6.1.01.16',
          name: 'Mantenimiento de Cavas y Refrigeración',
          type: 'Gastos',
          parentCode: '6.1.01',
          reason:
            'Los costos de conservación en frío son críticos para este tipo de negocio. Crear una subcuenta especializada optimiza el control de costos operativos.',
        };
        expenseAccountCode = proposedNewAccount.code;
        expenseAccountName = `${proposedNewAccount.code} - ${proposedNewAccount.name}`;
      } else if (
        lowerSeg.includes('fumigaci') ||
        lowerSeg.includes('sanitiz') ||
        lowerSeg.includes('plagas')
      ) {
        proposedNewAccount = {
          code: '6.1.01.17',
          name: 'Fumigación y Control de Plagas Sanitario',
          type: 'Gastos',
          parentCode: '6.1.01',
          reason:
            'Requerimiento de control sanitario con impacto en permisos y solvencias comerciales de la empresa.',
        };
        expenseAccountCode = proposedNewAccount.code;
        expenseAccountName = `${proposedNewAccount.code} - ${proposedNewAccount.name}`;
      } else if (
        lowerSeg.includes('flete') ||
        lowerSeg.includes('transporte') ||
        lowerSeg.includes('envio') ||
        lowerSeg.includes('envío')
      ) {
        expenseAccountCode = '6.1.01.05';
        expenseAccountName = '6.1.01.05 - Fletes y Acarreos en Compras';
      }
    }

    if (isSale) {
      suggestedEntries.push(
        {
          accountCode: isCredit ? '1.1.02.01' : '1.1.01.01',
          accountName: isCredit
            ? '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)'
            : '1.1.01.01 - Caja Principal (Moneda Nacional)',
          debit: amountVES,
          credit: 0,
          concept: `Cobro de venta ${partyName ? 'a ' + partyName : ''}`,
        },
        {
          accountCode: isExempt ? '4.1.01.02' : '4.1.01.01',
          accountName: isExempt
            ? '4.1.01.02 - Ventas Exentas / Exoneradas'
            : '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
          debit: 0,
          credit: isExempt ? amountVES : baseAmountVES,
          concept: 'Registro del ingreso por ventas',
        }
      );
      if (vatAmountVES > 0) {
        suggestedEntries.push({
          accountCode: '2.1.03.01',
          accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
          debit: 0,
          credit: vatAmountVES,
          concept: `Débito fiscal IVA s/f ${invoiceNumber || 'legal'}`,
        });
      }
    } else {
      suggestedEntries.push({
        accountCode: expenseAccountCode,
        accountName: expenseAccountName,
        debit: isExempt ? amountVES : baseAmountVES,
        credit: 0,
        concept: `Adquisición de mercancía / servicio ${partyName ? 'de ' + partyName : ''}`,
      });
      if (vatAmountVES > 0) {
        suggestedEntries.push({
          accountCode: '1.1.04.01',
          accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
          debit: vatAmountVES,
          credit: 0,
          concept: `Crédito fiscal IVA deducible s/f ${invoiceNumber || 'legal'}`,
        });
      }
      suggestedEntries.push({
        accountCode: '1.1.01.01',
        accountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
        debit: 0,
        credit: amountVES,
        concept: 'Cancelación al contado / tipo de cambio BCV',
      });
    }

    const rawItem: ParsedOperation = {
      operationIndex: idx + 1,
      transactionType,
      date: todayStr,
      summary: `${transactionType === 'VENTA' ? 'Venta' : 'Compra'} por Bs. ${amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })} ${amountUSD > 0 ? `($${amountUSD} USD)` : ''} ${partyName ? `(${partyName})` : ''}`.trim(),
      explanation: isSale
        ? 'Registramos la venta con abono a Ventas de Mercancías y Débito Fiscal IVA (16%), cargando a Caja o Cuentas por Cobrar. Cumple con la normativa SENIAT.'
        : `Registramos la adquisición con cargo a ${expenseAccountName} y Crédito Fiscal IVA soportado, acreditando Caja o Banco.`,
      currencyOrigin,
      amountUSD,
      amountVES,
      bcvRateUsed: currentBcv,
      taxRate,
      baseAmountVES,
      vatAmountVES,
      exemptAmountVES,
      partyName: partyName || '',
      partyRif: partyRif || '',
      invoiceNumber: invoiceNumber || '',
      controlNumber: controlNumber || '',
      missingFields,
      isUnusuallyHigh,
      isAmountAmbiguous,
      warningMessage,
      proposedNewAccount,
      suggestedEntries,
      invoiceData: {
        isInvoice: isSale || transactionType === 'COMPRA',
        book: isSale ? 'VENTAS' : 'COMPRAS',
        partyName: partyName || '',
        partyRif: partyRif || '',
        invoiceNumber: invoiceNumber || '',
        controlNumber: controlNumber || '',
        series: 'A',
        documentType: 'Factura',
      },
    };

    return sanitizeParsedOperation(rawItem, segment, currentBcv, avgHistorical);
  });

  return results;
}

export function parseTransactionLocally(
  prompt: string,
  bcvRate: number,
  isSpecialTaxpayer: boolean
): ParsedOperation | null {
  const ops = parseTransactionsLocally(prompt, bcvRate, isSpecialTaxpayer);
  return ops[0] || null;
}
