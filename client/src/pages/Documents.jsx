// M6 – Documents page (SCRUM-86)
// Address: /children/:childId/documents (parent and linked specialists only, FR-M6-05)
// Upload a PDF / JPEG / PNG file of at most 10 MB, list the child's documents, view or download them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { fetchWithToken } from '../api';

export const MAX_BYTES = 10 * 1024 * 1024; // 10 MB (FR-M6-02)
export const ALLOWED_TYPES = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
};

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

// Checks the file before it is sent, so the user gets the error at once.
// The server checks the same rules again (and the file's content).
// Some browsers give no type for a file, so the extension is checked as well.
export function validateFile(file) {
  if (!file) return 'Lütfen bir dosya seçin.';
  const name = (file.name || '').toLowerCase();
  const extOk = ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));
  const typeOk = !file.type || Boolean(ALLOWED_TYPES[file.type]);
  if (!extOk || !typeOk) return 'Sadece PDF, JPEG ve PNG dosyaları yüklenebilir.';
  if (file.size > MAX_BYTES) return "Dosya 10 MB'tan büyük olamaz.";
  return '';
}

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// SQLite gives UTC times like "2026-11-30 19:20:05".
export function formatDate(value) {
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
}

async function errorText(res, fallback) {
  try {
    const body = await res.json();
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

const cell = { padding: '8px', borderBottom: '1px solid #ddd', textAlign: 'left' };

export default function Documents() {
  const { childId } = useParams();
  const baseUrl = `/api/children/${childId}/documents`;

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [file, setFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef(null);

  const loadDocuments = useCallback(async () => {
    setListError('');
    try {
      const res = await fetchWithToken(baseUrl);
      if (!res.ok) {
        setListError(await errorText(res, 'Belgeler yüklenemedi.'));
        return;
      }
      setDocuments(await res.json());
    } catch {
      setListError('Sunucuya bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleFileChange = (e) => {
    const chosen = e.target.files[0] || null;
    setFile(chosen);
    setMessage('');
    setUploadError(chosen ? validateFile(chosen) : '');
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setMessage('');
    const problem = validateFile(file);
    if (problem) {
      setUploadError(problem);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const res = await fetchWithToken(baseUrl, { method: 'POST', body: formData });
      if (!res.ok) {
        setUploadError(await errorText(res, 'Dosya yüklenemedi.'));
        return;
      }
      setUploadError('');
      setMessage(`"${file.name}" yüklendi.`);
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      await loadDocuments();
    } catch {
      setUploadError('Sunucuya bağlanılamadı.');
    } finally {
      setUploading(false);
    }
  };

  // The file needs the login token, so a plain link would not work: fetch it, then show or save it.
  const openFile = async (doc, download) => {
    setListError('');
    // Open the tab right away, otherwise the browser may block it as a pop-up.
    const tab = download ? null : window.open('', '_blank');
    try {
      const res = await fetchWithToken(`${baseUrl}/${doc.id}/file${download ? '?download=1' : ''}`);
      if (!res.ok) {
        if (tab) tab.close();
        setListError(await errorText(res, 'Dosya açılamadı.'));
        return;
      }
      const objectUrl = URL.createObjectURL(await res.blob());
      if (download) {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = doc.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } else if (tab) {
        tab.location.href = objectUrl;
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      if (tab) tab.close();
      setListError('Sunucuya bağlanılamadı.');
    }
  };

  return (
    <div style={{ maxWidth: '900px', margin: '30px auto', padding: '0 16px' }}>
      <h2>Belgeler</h2>

      <form onSubmit={handleUpload} style={{ marginBottom: '24px' }}>
        <label htmlFor="document-file">Dosya seç (PDF, JPEG veya PNG, en fazla 10 MB)</label>
        <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
          <input
            id="document-file"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={handleFileChange}
            ref={fileInput}
          />
          <button type="submit" disabled={uploading || !file || !!uploadError}>
            {uploading ? 'Yükleniyor...' : 'Yükle'}
          </button>
        </div>
        {uploadError && <div role="alert" style={{ color: 'red', marginTop: '8px' }}>{uploadError}</div>}
        {message && <div role="status" style={{ color: 'green', marginTop: '8px' }}>{message}</div>}
      </form>

      {listError && <div role="alert" style={{ color: 'red', marginBottom: '10px' }}>{listError}</div>}

      {loading ? (
        <p>Yükleniyor...</p>
      ) : documents.length === 0 ? (
        <p>Henüz belge yok.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={cell}>Dosya adı</th>
              <th style={cell}>Tür</th>
              <th style={cell}>Boyut</th>
              <th style={cell}>Yükleyen</th>
              <th style={cell}>Tarih</th>
              <th style={cell}></th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td style={cell}>{doc.fileName}</td>
                <td style={cell}>{ALLOWED_TYPES[doc.mimeType] || doc.mimeType}</td>
                <td style={cell}>{formatSize(doc.sizeBytes)}</td>
                <td style={cell}>{doc.uploaderName}</td>
                <td style={cell}>{formatDate(doc.uploadedAt)}</td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                  <button type="button" onClick={() => openFile(doc, false)}>Görüntüle</button>{' '}
                  <button type="button" onClick={() => openFile(doc, true)}>İndir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
