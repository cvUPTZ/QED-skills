import { getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// In-memory token cache ONLY (never persisted to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('تعذّر الحصول على رمز الوصول من Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearCachedToken = () => {
  cachedAccessToken = null;
};

export const logoutGoogle = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

/* ============================================================================
 * Real Google Drive REST API v3 Client
 * ============================================================================ */

export class DriveAuthError extends Error {
  constructor(message = 'انتهت صلاحية جلسة Google Drive. يُرجى إعادة تسجيل الدخول.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
  parents?: string[];
}

export type QedDriveFileKind = 'mastery' | 'path' | 'exercises' | 'decorticated' | 'backup';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

function escapeDriveQuery(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = cachedAccessToken;
  if (!token) {
    throw new DriveAuthError();
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = `خطأ Google Drive (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res;
}

export async function listDriveFiles(params: {
  search?: string;
  folderId?: string | null;
  qedOnly?: boolean;
  pdfsOnly?: boolean;
  pageToken?: string;
  pageSize?: number;
}): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const clauses: string[] = ['trashed = false'];

  if (params.qedOnly) {
    clauses.push("appProperties has { key='app' and value='qed-studio' }");
  } else if (params.folderId) {
    clauses.push(`'${escapeDriveQuery(params.folderId)}' in parents`);
  }

  if (params.pdfsOnly) {
    clauses.push(
      "(mimeType = 'application/pdf' or mimeType = 'application/vnd.google-apps.folder')"
    );
  }

  const trimmed = params.search?.trim();
  if (trimmed) {
    clauses.push(`name contains '${escapeDriveQuery(trimmed)}'`);
  }

  const qs = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(params.pageSize ?? 50),
    orderBy: 'folder,modifiedTime desc',
    fields:
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,appProperties,parents)',
  });
  if (params.pageToken) {
    qs.set('pageToken', params.pageToken);
  }

  const res = await driveFetch(`${DRIVE_FILES_API}?${qs.toString()}`);
  const data = (await res.json()) as {
    files?: DriveFileItem[];
    nextPageToken?: string;
  };
  return {
    files: Array.isArray(data.files) ? data.files : [],
    nextPageToken: data.nextPageToken,
  };
}

export async function findDriveFoldersByName(name: string): Promise<DriveFileItem[]> {
  const trimmed = name.trim();
  if (!trimmed) return [];
  const qs = new URLSearchParams({
    q: `trashed = false and mimeType = 'application/vnd.google-apps.folder' and name contains '${escapeDriveQuery(trimmed)}'`,
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,parents)',
  });
  const res = await driveFetch(`${DRIVE_FILES_API}?${qs.toString()}`);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  const list = Array.isArray(data.files) ? data.files : [];
  const lower = trimmed.toLowerCase();
  return list.sort((a, b) => {
    const aExact = a.name.toLowerCase() === lower ? 0 : 1;
    const bExact = b.name.toLowerCase() === lower ? 0 : 1;
    return aExact - bExact;
  });
}

export async function readDriveFileText(fileId: string): Promise<string> {
  const res = await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`);
  return res.text();
}

const MAX_PDF_BYTES = 18 * 1024 * 1024;

export async function readDriveFileBase64(fileId: string): Promise<string> {
  const res = await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`);
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0) {
    throw new Error('ملف PDF فارغ.');
  }
  if (buffer.byteLength > MAX_PDF_BYTES) {
    throw new Error('حجم ملف PDF يتجاوز 18 ميغابايت.');
  }
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function saveJsonToDrive(options: {
  fileName: string;
  data: unknown;
  kind: QedDriveFileKind;
  existingFileId?: string;
  folderId?: string | null;
}): Promise<DriveFileItem> {
  const boundary = `qed_boundary_${Date.now().toString(36)}`;
  const metadata: Record<string, unknown> = {
    name: options.fileName.endsWith('.json') ? options.fileName : `${options.fileName}.json`,
    mimeType: 'application/json',
    appProperties: {
      app: 'qed-studio',
      kind: options.kind,
    },
  };
  if (!options.existingFileId && options.folderId) {
    metadata.parents = [options.folderId];
  }

  const jsonBody = JSON.stringify(options.data, null, 2);
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonBody,
    `--${boundary}--`,
  ].join('\r\n');

  const url = options.existingFileId
    ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(options.existingFileId)}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,appProperties,parents`
    : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,appProperties,parents`;

  const res = await driveFetch(url, {
    method: options.existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });
}

export function formatDriveSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDriveDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ar-DZ', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}
