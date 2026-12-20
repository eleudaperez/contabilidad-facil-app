/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Configure Google Auth Provider with Workspace Scopes
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/documents');

// Scopes constant for inspection and verification
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/documents',
];

// In-memory token storage (per Google Workspace security guidelines - NOT in localStorage)
let cachedAccessToken: string | null = null;
let currentUser: User | null = null;
let isSigningIn = false;

export interface DriveFolderInfo {
  rootFolderId: string;
  rootFolderName: string;
  rootFolderUrl: string;
  subfolders: {
    librosReportesId: string;
    librosReportesUrl: string;
    actasId: string;
    actasUrl: string;
    cartasSeniatId: string;
    cartasSeniatUrl: string;
    respaldosId: string;
    respaldosUrl: string;
  };
}

export interface GoogleDocTemplate {
  id: 'acta_asamblea' | 'carta_seniat' | 'constancia_ingresos' | 'acta_inventario';
  title: string;
  category: 'Actas' | 'Cartas SENIAT';
  description: string;
  generateText: (company: {
    name: string;
    rif: string;
    address: string;
    fiscalPeriod: string;
    phone?: string;
    email?: string;
    businessType?: string;
    cpcName?: string;
    cpcNumber?: string;
  }, params?: Record<string, string>) => string;
}

export const GoogleDriveService = {
  /**
   * Listen to auth state changes
   */
  initAuth(
    onSuccess?: (user: User, token: string) => void,
    onFailure?: () => void
  ) {
    return onAuthStateChanged(auth, (user) => {
      currentUser = user;
      if (user && cachedAccessToken) {
        if (onSuccess) onSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        if (onFailure) onFailure();
      }
    });
  },

  /**
   * Check if user is currently connected to Google with a valid memory token
   */
  isConnected(): boolean {
    return !!(currentUser && cachedAccessToken);
  },

  /**
   * Get current user profile
   */
  getCurrentUser(): User | null {
    return currentUser;
  },

  /**
   * Get cached access token in memory
   */
  async getAccessToken(): Promise<string | null> {
    return cachedAccessToken;
  },

  /**
   * Connect with Google Account using popup
   */
  async signIn(): Promise<{ user: User; accessToken: string }> {
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('No se pudo obtener el token de acceso de Google');
      }

      cachedAccessToken = credential.accessToken;
      currentUser = result.user;
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      throw err;
    } finally {
      isSigningIn = false;
    }
  },

  /**
   * Disconnect Google Account
   */
  async signOut(): Promise<void> {
    await firebaseSignOut(auth);
    cachedAccessToken = null;
    currentUser = null;
  },

  /**
   * Helper: Make authenticated Google API request
   */
  async fetchGoogleApi(endpoint: string, options: RequestInit = {}): Promise<any> {
    const token = await this.getAccessToken();
    if (!token) {
      throw new Error('No hay sesión de Google activa. Por favor conecte su cuenta de Google.');
    }

    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(endpoint, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let errDetail = '';
      try {
        const errJson = await res.json();
        errDetail = errJson.error?.message || JSON.stringify(errJson);
      } catch {
        errDetail = await res.text();
      }
      throw new Error(`Error en API de Google (${res.status}): ${errDetail}`);
    }

    return res.json();
  },

  /**
   * Helper: Find or create a folder in Google Drive
   */
  async findOrCreateFolder(name: string, parentFolderId?: string): Promise<{ id: string; url: string }> {
    const queryParts = [
      `mimeType = 'application/vnd.google-apps.folder'`,
      `name = '${name.replace(/'/g, "\\'")}'`,
      'trashed = false',
    ];

    if (parentFolderId) {
      queryParts.push(`'${parentFolderId}' in parents`);
    }

    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      queryParts.join(' and ')
    )}&fields=files(id,name,webViewLink)&spaces=drive`;

    const searchRes = await this.fetchGoogleApi(searchUrl);
    if (searchRes.files && searchRes.files.length > 0) {
      const folder = searchRes.files[0];
      return {
        id: folder.id,
        url: folder.webViewLink || `https://drive.google.com/drive/folders/${folder.id}`,
      };
    }

    // Create folder
    const metadata: any = {
      name,
      mimeType: 'application/vnd.google-apps.folder',
    };
    if (parentFolderId) {
      metadata.parents = [parentFolderId];
    }

    const createRes = await this.fetchGoogleApi('https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    });

    return {
      id: createRes.id,
      url: createRes.webViewLink || `https://drive.google.com/drive/folders/${createRes.id}`,
    };
  },

  /**
   * Initialize Drive Storage:
   * 1. Finds or creates 'Contabilidad Fácil' root folder.
   * 2. Finds or creates Company folder inside it.
   * 3. Finds or creates subfolders:
   *    - 'Libros y Reportes'
   *    - 'Actas'
   *    - 'Cartas SENIAT'
   *    - 'Respaldos'
   */
  async initializeDriveStorage(companyName: string = 'Empresa'): Promise<DriveFolderInfo> {
    // 1. Root: 'Contabilidad Fácil'
    const rootFolder = await this.findOrCreateFolder('Contabilidad Fácil');

    // 2. Company subfolder inside root
    const companyFolder = await this.findOrCreateFolder(companyName, rootFolder.id);

    // 3. Four required subfolders
    const [libros, actas, cartas, respaldos] = await Promise.all([
      this.findOrCreateFolder('Libros y Reportes', companyFolder.id),
      this.findOrCreateFolder('Actas', companyFolder.id),
      this.findOrCreateFolder('Cartas SENIAT', companyFolder.id),
      this.findOrCreateFolder('Respaldos', companyFolder.id),
    ]);

    return {
      rootFolderId: companyFolder.id,
      rootFolderName: `${rootFolder.id}/${companyName}`,
      rootFolderUrl: companyFolder.url,
      subfolders: {
        librosReportesId: libros.id,
        librosReportesUrl: libros.url,
        actasId: actas.id,
        actasUrl: actas.url,
        cartasSeniatId: cartas.id,
        cartasSeniatUrl: cartas.url,
        respaldosId: respaldos.id,
        respaldosUrl: respaldos.url,
      },
    };
  },

  /**
   * a. Save backup JSON file directly into Google Drive 'Respaldos' subfolder
   */
  async saveBackupToDrive(
    jsonString: string,
    fileName: string,
    companyName: string
  ): Promise<{ fileId: string; fileName: string; webViewLink: string }> {
    const folders = await this.initializeDriveStorage(companyName);
    const token = await this.getAccessToken();
    if (!token) throw new Error('No hay token de Google disponible');

    const metadata = {
      name: fileName,
      parents: [folders.subfolders.respaldosId],
      mimeType: 'application/json',
    };

    // Multipart upload
    const boundary = '-------CF_BOUNDARY_' + Date.now();
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      jsonString +
      closeDelimiter;

    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartRequestBody,
      }
    );

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Error subiendo respaldo a Drive: ${err}`);
    }

    const file = await res.json();
    return {
      fileId: file.id,
      fileName: file.name,
      webViewLink: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
    };
  },

  /**
   * b. Export report to Google Sheets directly and place into 'Libros y Reportes' folder
   */
  async exportReportToGoogleSheet(
    title: string,
    sheets: Array<{ title: string; rows: (string | number)[][] }>,
    companyName: string
  ): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
    const folders = await this.initializeDriveStorage(companyName);

    // 1. Create Spreadsheet via Sheets API v4
    const spreadsheetPayload: any = {
      properties: {
        title: `${title} - ${companyName} (${new Date().toLocaleDateString('es-VE')})`,
      },
      sheets: sheets.map((sheet) => ({
        properties: {
          title: sheet.title.slice(0, 50), // Sheet titles max 50 chars
          gridProperties: {
            frozenRowCount: 1,
          },
        },
      })),
    };

    const created = await this.fetchGoogleApi('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(spreadsheetPayload),
    });

    const spreadsheetId = created.spreadsheetId;

    // 2. Populate values into each sheet
    for (const sheet of sheets) {
      if (sheet.rows && sheet.rows.length > 0) {
        const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
          sheet.title
        )}!A1?valueInputOption=USER_ENTERED`;

        await this.fetchGoogleApi(updateUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            range: `${sheet.title}!A1`,
            values: sheet.rows,
          }),
        });
      }
    }

    // 3. Move spreadsheet file to 'Libros y Reportes' subfolder
    await this.fetchGoogleApi(
      `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?addParents=${folders.subfolders.librosReportesId}&removeParents=root&fields=id,parents`,
      {
        method: 'PATCH',
      }
    );

    return {
      spreadsheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    };
  },

  /**
   * c. Generate text document in Google Docs directly and place into subfolder
   */
  async generateDocumentInGoogleDocs(
    title: string,
    content: string,
    targetCategory: 'Actas' | 'Cartas SENIAT',
    companyName: string
  ): Promise<{ documentId: string; documentUrl: string }> {
    const folders = await this.initializeDriveStorage(companyName);
    const targetFolderId =
      targetCategory === 'Actas'
        ? folders.subfolders.actasId
        : folders.subfolders.cartasSeniatId;

    // 1. Create empty Google Doc
    const doc = await this.fetchGoogleApi('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `${title} - ${companyName}`,
      }),
    });

    const documentId = doc.documentId;

    // 2. Insert formatted text content via batchUpdate
    await this.fetchGoogleApi(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: content,
            },
          },
        ],
      }),
    });

    // 3. Move file to target subfolder
    await this.fetchGoogleApi(
      `https://www.googleapis.com/drive/v3/files/${documentId}?addParents=${targetFolderId}&removeParents=root&fields=id,parents`,
      {
        method: 'PATCH',
      }
    );

    return {
      documentId,
      documentUrl: `https://docs.google.com/document/d/${documentId}/edit`,
    };
  },

  /**
   * Pre-built Legal and SENIAT Document Templates
   */
  templates: [
    {
      id: 'acta_asamblea',
      title: 'Acta de Asamblea Ordinaria de Accionistas',
      category: 'Actas',
      description: 'Aprobación de Estados Financieros, nombramiento de comisario y destino de utilidades según el Código de Comercio Venezolano.',
      generateText: (company, params = {}) => {
        const fecha = params.fecha || new Date().toLocaleDateString('es-VE');
        const presidente = params.presidente || 'Ciudadano Presidente';
        const comisario = company.cpcName || 'Lic. Contador Público Colegiado';
        const cpc = company.cpcNumber || 'CPC N° 000.000';
        const utilidad = params.utilidad || '0,00';

        return `ACTA DE ASAMBLEA GENERAL ORDINARIA DE ACCIONISTAS
DE LA SOCIEDAD MERCANTIL ${company.name.toUpperCase()}
RIF: ${company.rif}

En la ciudad de Caracas, a los ${fecha}, siendo las 10:00 a.m., se reunieron en la sede social ubicada en ${company.address}, los accionistas que representan el cien por ciento (100%) del capital social de la compañía ${company.name.toUpperCase()}.

Presidió la asamblea el ${presidente}, quien verificó el quórum legal estatutario y declaró válidamente instalada la sesión. Acto seguido, se procedió a considerar los puntos del Orden del Día:

PRIMERO: Consideración y aprobación de los Estados Financieros (Estado de Situación Financiera y Estado de Resultados) correspondientes al ejercicio económico fiscal finalizado el ${company.fiscalPeriod}, preparados bajo Normas Internacionales de Información Financiera (VEN-NIF) y las disposiciones del Código de Comercio Venezolano.

SEGUNDO: Lectura y consideración del informe del Comisario Mercantil, presentado por el profesional ${comisario}, titular de la colegiatura ${cpc}.

TERCERO: Destino y distribución de los resultados netos del ejercicio económico.

Tomada la palabra por la Presidencia, se dio lectura detallada a las cifras contables del ejercicio, las cuales arrojan un resultado del ejercicio de Bs. ${utilidad}. Los accionistas procedieron a debatir los informes presentados y, tras el análisis técnico-contable, acordaron por unanimidad:
1. Aprobar en todas y cada una de sus partes los Estados Financieros del ejercicio ${company.fiscalPeriod}.
2. Ratificar en sus funciones al Comisario Mercantil para el próximo ejercicio estatutario.
3. Traspasar el resultado neto del ejercicio a la cuenta de Superávit / Utilidades no Distribuidas, cumpliendo con la reserva legal del cinco por ciento (5%) estipulada en el artículo 262 del Código de Comercio.

No habiendo otro asunto que tratar, se levantó la sesión y se redactó la presente acta que firman los comparecientes en señal de conformidad.`;
      },
    },
    {
      id: 'carta_seniat',
      title: 'Carta de Descargo / Solicitud ante el SENIAT',
      category: 'Cartas SENIAT',
      description: 'Comunicación formal ante la Gerencia Regional de Tributos Internos en respuesta a requerimientos o notificaciones fiscales.',
      generateText: (company, params = {}) => {
        const fecha = params.fecha || new Date().toLocaleDateString('es-VE');
        const numeroNotificacion = params.notificacion || 'SNAT/GER/DIV-FIS/2026/0000';
        const sectorSeniat = params.sector || 'Sector Tributos Internos de la Jurisdicción';
        const representante = params.representante || 'Representante Legal';
        const ci = params.ci || 'V-00.000.000';

        return `Caracas, ${fecha}

CIUDADANOS
GERENCIA REGIONAL DE TRIBUTOS INTERNOS
${sectorSeniat.toUpperCase()}
SERVICIO NACIONAL INTEGRADO DE ADMINISTRACIÓN ADUANERA Y TRIBUTARIA (SENIAT)
PRESENTE.-

Atención: División de Fiscalización / Cobranzas

ASUNTO: Respuesta a Acta de Requerimiento N° ${numeroNotificacion}
CONTRIBUYENTE: ${company.name.toUpperCase()}
RIF: ${company.rif}
DOMICILIO FISCAL: ${company.address}

Quien suscribe, ${representante}, de nacionalidad venezolana, mayor de edad, titular de la Cédula de Identidad N° ${ci}, actuando en mi carácter de Representante Legal de la sociedad mercantil ${company.name.toUpperCase()}, debidamente inscrita en el Registro de Información Fiscal (RIF) bajo el N° ${company.rif}, acudo muy respetuosamente ante su digno despacho a los fines de exponer:

En fecha reciente fue notificada a nuestra representada el Acta de Requerimiento N° ${numeroNotificacion}, mediante la cual se solicita la consignación de documentación contable, Libro de Compras y Libro de Ventas en formato de la Providencia Administrativa SNAT/2014/0071, declaraciones de IVA (Forma 30) y comprobantes de retención correspondientes al período fiscal ${company.fiscalPeriod}.

Al respecto, manifestamos nuestra total disposición y apego a la legalidad tributaria, haciendo formal entrega de los recaudos solicitados en folios debidamente ordenados, foliados y cotejados con el sistema de contabilidad computarizado de la empresa, conforme a lo establecido en el Código Orgánico Tributario (COT) y la Providencia SNAT/2026/00093.

Asimismo, dejamos constancia de que los libros fiscales se encuentran al día en Bolívares y soportados con sus respectivos comprobantes digitales y físicos en nuestra sede social.

Agradeciendo de antemano la receptividad de los funcionarios actuantes, quedamos a su entera disposición para cualquier aclaratoria complementaria.

Atentamente,

___________________________________________
${representante}
C.I. N° ${ci}
Representante Legal - ${company.name}
Teléfono: ${company.phone || 'N/D'} • Correo: ${company.email || 'N/D'}`;
      },
    },
    {
      id: 'constancia_ingresos',
      title: 'Certificación de Ingresos para Fines Financieros',
      category: 'Cartas SENIAT',
      description: 'Constancia oficial de ingresos del negocio o propietario avalada con soporte contable para entidades bancarias venezolanas.',
      generateText: (company, params = {}) => {
        const fecha = params.fecha || new Date().toLocaleDateString('es-VE');
        const solicitante = params.solicitante || company.name;
        const rifSolicitante = params.rif || company.rif;
        const promedioBs = params.promedioBs || '150.000,00';
        const promedioUsd = params.promedioUsd || '3.500,00';
        const cpcName = company.cpcName || params.cpcName || 'Lic. Profesional de la Contaduría Pública';
        const cpcNum = company.cpcNumber || params.cpcNum || 'CPC N° 123.456';

        return `CERTIFICACIÓN DE INGRESOS
CONSTANCIA CONTABLE PARA FINES BANCARIOS Y ADMINISTRATIVOS

A QUIEN PUEDA INTERESAR:

El suscrito, ${cpcName}, Contador Público Colegiado inscrito en el Colegio de Contadores Públicos bajo el ${cpcNum}, por medio de la presente CERTIFICA que ha revisado la documentación financiera, libros de contabilidad (Libro Diario, Mayor y Libro de Ventas) e información fiscal de:

RAZÓN SOCIAL / NOMBRE: ${solicitante.toUpperCase()}
RIF: ${rifSolicitante}
ACTIVIDAD ECONÓMICA: ${company.businessType}
DOMICILIO FISCAL: ${company.address}

Habiendo efectuado la revisión y verificación correspondiente de las operaciones mercantiles realizadas durante los últimos seis (6) meses, se determinó que el promedio de ingresos brutos mensuales obtenidos asciende a la cantidad de:

BOLÍVARES: Bs. ${promedioBs}
EQUIVALENTE REFERENCIAL: USD $${promedioUsd} (Convertido a tasa oficial del Banco Central de Venezuela - BCV)

Constancia que se expide a solicitud de la parte interesada en la ciudad de Caracas, a los ${fecha}, para ser presentada ante instituciones financieras o personas jurídicas correspondientes.

Atentamente,

___________________________________________
${cpcName}
Contador Público Colegiado
${cpcNum}`;
      },
    },
    {
      id: 'acta_inventario',
      title: 'Acta de Toma Física y Cierre de Inventarios',
      category: 'Actas',
      description: 'Acta de verificación física de mercancías para balance general y costo promedio ponderado (CPP) según VEN-NIF.',
      generateText: (company, params = {}) => {
        const fecha = params.fecha || new Date().toLocaleDateString('es-VE');
        const responsable = params.responsable || 'Jefe de Almacén e Inventario';
        const totalItems = params.itemsCount || '0';
        const valorTotalBs = params.valorTotal || '0,00';

        return `ACTA DE TOMA FÍSICA Y ARQUEO DE INVENTARIOS
PERÍODO FISCAL ${company.fiscalPeriod}
${company.name.toUpperCase()} • RIF: ${company.rif}

En las instalaciones del almacén principal de la empresa ${company.name}, ubicado en ${company.address}, a los ${fecha}, se constituyó la comisión de inventario conformada por el ${responsable} y el equipo contable, con el propósito de realizar el conteo físico exhaustivo de las existencias para el cierre del período fiscal.

HECHOS CONSTATADOS:
1. Se procedió al conteo ítem por ítem de la totalidad de las existencias de mercancía para la venta.
2. El total de líneas de productos inventariados fue de ${totalItems} ítems.
3. Las existencias físicas coinciden plenamente con el reporte auxiliar del Kardex del sistema contable, valorado bajo el método de Costo Promedio Ponderado (CPP), conforme al estándar VEN-NIF y la Ley de Impuesto sobre la Renta.
4. El valor total del inventario final para el Estado de Situación Financiera asciende a Bs. ${valorTotalBs}.

No evidenciándose mermas no justificadas, averías ni faltantes atípicos, se da por concluida la toma física a las 05:00 p.m., firmando la presente acta en dos (2) ejemplares de un mismo tenor.

____________________________          ____________________________
${responsable}                         Revisión Contable & Auditoría
Responsable de Almacén                  ${company.name}`;
      },
    },
  ] as GoogleDocTemplate[],
};
