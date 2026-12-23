// Google Drive, hanya baca. Folder publik cukup API key; folder tertutup pakai token (di memori saja).
import { CLIENT_ID, API_KEY } from './config.js';

export const canOpenPublic = Boolean(API_KEY);
export const canLogin = Boolean(CLIENT_ID);

async function request(path, token) {
  const url = `https://www.googleapis.com/drive/v3/${path}${token ? '' : `&key=${API_KEY}`}`;
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store' });
  if (!res.ok) throw new Error(`Google Drive menolak (${res.status})`);
  return res;
}

export const folderId = (link) => link.match(/folders\/([\w-]+)/)?.[1];

// Daftar PDF di folder sebagai [{name, load}]. Token kosong = tanpa login.
export async function listFolder(id, token = '') {
  const files = [];
  let pageToken = '';
  do {
    const q = new URLSearchParams({ q: `'${id}' in parents and mimeType='application/pdf' and trashed=false`, fields: 'nextPageToken,files(id,name)', orderBy: 'name', pageSize: '200', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', pageToken });
    const json = await (await request(`files?${q}`, token)).json();
    files.push(...json.files);
    pageToken = json.nextPageToken ?? '';
  } while (pageToken);
  if (!files.length) throw new Error(token ? 'Tidak ada PDF di folder itu.' : 'Tidak ada PDF, atau folder tidak publik. Coba login Google.');
  return files.map((f) => ({ name: f.name, remote: true, load: async () => (await request(`files/${f.id}?alt=media&supportsAllDrives=true`, token)).arrayBuffer() }));
}

export function login() {
  return new Promise((resolve, reject) => {
    if (!window.google) return reject(new Error('Login Google belum termuat. Cek internet lalu coba lagi.'));
    google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error('Login dibatalkan.'))),
      error_callback: (e) => reject(new Error(`Login Google gagal (${e.type}). Coba klik lagi.`)),
    }).requestAccessToken();
  });
}
