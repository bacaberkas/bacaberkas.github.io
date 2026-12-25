// Google Drive, hanya baca. Folder publik cukup API key; folder tertutup pakai token (di memori saja).
import { CLIENT_ID, API_KEY } from './config.js';
import { t } from './i18n.js';

export const canOpenPublic = Boolean(API_KEY);
export const canLogin = Boolean(CLIENT_ID);

async function request(path, token) {
  const url = `https://www.googleapis.com/drive/v3/${path}${token ? '' : `&key=${API_KEY}`}`;
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store' });
  if (!res.ok) throw new Error(t('Google Drive menolak ({kode})', { kode: res.status }));
  return res;
}

export const folderId = (link) => link.match(/folders\/([\w-]+)/)?.[1];

const FOLDER = 'application/vnd.google-apps.folder';

// Isi langsung satu folder: PDF dan subfolder.
async function children(id, token) {
  const items = [];
  let pageToken = '';
  do {
    const q = new URLSearchParams({ q: `'${id}' in parents and (mimeType='application/pdf' or mimeType='${FOLDER}') and trashed=false`, fields: 'nextPageToken,files(id,name,mimeType)', orderBy: 'name', pageSize: '200', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', pageToken });
    const json = await (await request(`files?${q}`, token)).json();
    items.push(...json.files);
    pageToken = json.nextPageToken ?? '';
  } while (pageToken);
  return items;
}

// PDF di folder dan semua subfoldernya.
async function walk(id, token, folder = '') {
  const items = await children(id, token);
  const files = items.filter((f) => f.mimeType !== FOLDER).map((f) => ({ ...f, folder }));
  const subs = items.filter((f) => f.mimeType === FOLDER).sort((a, b) => a.name.localeCompare(b.name));
  for (const s of subs) files.push(...await walk(s.id, token, folder ? `${folder}/${s.name}` : s.name));
  return files;
}

// Daftar PDF sebagai [{name, folder, load}]. Token kosong = tanpa login.
export async function listFolder(id, token = '') {
  const files = await walk(id, token);
  if (!files.length) throw new Error(token ? t('Tidak ada PDF di folder itu maupun subfoldernya.') : t('Tidak ada PDF, atau folder tidak publik. Coba login Google.'));
  return files.map((f) => ({ name: f.name, folder: f.folder, remote: true, load: async () => (await request(`files/${f.id}?alt=media&supportsAllDrives=true`, token)).arrayBuffer() }));
}

// Skrip Google baru dimuat saat tombol login ditekan, supaya tidak ikut berjalan di halaman orang yang tidak login.
let gsi;
function loadGoogle() {
  gsi ??= new Promise((resolve, reject) => {
    const gagal = () => { gsi = undefined; script.remove(); reject(new Error(t('Login Google belum termuat. Cek internet lalu coba lagi.'))); };
    const script = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', onload: resolve, onerror: gagal });
    document.head.append(script);
  });
  return gsi;
}

export async function login() {
  await loadGoogle();
  return new Promise((resolve, reject) => {
    google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error(t('Login dibatalkan.')))),
      error_callback: (e) => reject(new Error(t('Login Google gagal ({kode}). Coba klik lagi.', { kode: e.type }))),
    }).requestAccessToken();
  });
}
