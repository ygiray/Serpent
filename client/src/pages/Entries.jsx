// M5 – Specialist entries page (SCRUM-75)
// Address: /children/:childId/entries (parent and linked specialists only; the child gets 403, FR-M5-05)
// A linked specialist adds an entry (FR-M5-01); everyone allowed sees the list, newest first (FR-M5-02);
// only the author can edit (FR-M5-03); edited entries show "düzenlendi" with the time (FR-M5-04).
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';

export const AREAS = {
  language: 'Dil',
  motor: 'Motor',
  cognitive: 'Bilişsel',
  social_emotional: 'Sosyal-duygusal',
  self_care: 'Öz bakım',
};

export const MAX_TEXT = 5000;

const today = () => new Date().toISOString().slice(0, 10);

// Checks the form before it is sent. The server checks the same rules again.
export function validateEntry({ entryDate, text }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate || '')) return 'Lütfen bir tarih seçin.';
  if (!text || !text.trim()) return 'Lütfen not metnini yazın.';
  if (text.length > MAX_TEXT) return `Not en fazla ${MAX_TEXT} karakter olabilir.`;
  return '';
}

// "2026-12-12" -> "12 Ara 2026"
export function formatDay(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('tr-TR', { dateStyle: 'medium', timeZone: 'UTC' });
}

// SQLite gives UTC times like "2026-11-30 19:20:05".
export function formatTime(value) {
  const date = new Date(`${String(value).replace(' ', 'T')}Z`);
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

// The same form is used to add a new entry and to edit one.
function EntryForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [entryDate, setEntryDate] = useState(initial.entryDate);
  const [text, setText] = useState(initial.text);
  const [developmentArea, setDevelopmentArea] = useState(initial.developmentArea || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const problem = validateEntry({ entryDate, text });
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    const result = await onSubmit({ entryDate, text, developmentArea: developmentArea || null });
    setSaving(false);
    if (result) {
      setError(result);
    } else if (!onCancel) {
      // New-entry form: clear it for the next entry.
      setText('');
      setDevelopmentArea('');
      setEntryDate(today());
      setError('');
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '8px', marginBottom: '16px' }}>
      <label>
        Tarih{' '}
        <input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
      </label>
      <label>
        Gelişim alanı (isteğe bağlı){' '}
        <select value={developmentArea} onChange={(e) => setDevelopmentArea(e.target.value)}>
          <option value="">Seçilmedi</option>
          {Object.entries(AREAS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label>
        Not
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={MAX_TEXT}
          style={{ display: 'block', width: '100%' }}
        />
      </label>
      {error && <div role="alert" style={{ color: 'red' }}>{error}</div>}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="submit" disabled={saving}>{saving ? 'Kaydediliyor...' : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel}>Vazgeç</button>}
      </div>
    </form>
  );
}

export default function Entries() {
  const { childId } = useParams();
  const { user } = useAuth() || {};
  const baseUrl = `/api/children/${childId}/entries`;
  const isSpecialist = user?.role === 'specialist';

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState(null);

  const loadEntries = useCallback(async () => {
    setListError('');
    try {
      const res = await fetchWithToken(baseUrl);
      if (!res.ok) {
        setListError(await errorText(res, 'Notlar yüklenemedi.'));
        return;
      }
      setEntries(await res.json());
    } catch {
      setListError('Sunucuya bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  // Sends the entry; returns an error message, or '' when it worked.
  const save = async (url, method, body, doneMessage) => {
    setMessage('');
    try {
      const res = await fetchWithToken(url, { method, body: JSON.stringify(body) });
      if (!res.ok) return errorText(res, 'Not kaydedilemedi.');
      setMessage(doneMessage);
      await loadEntries();
      return '';
    } catch {
      return 'Sunucuya bağlanılamadı.';
    }
  };

  const addEntry = (body) => save(baseUrl, 'POST', body, 'Not eklendi.');

  const editEntry = async (entryId, body) => {
    const problem = await save(`${baseUrl}/${entryId}`, 'PATCH', body, 'Not güncellendi.');
    if (!problem) setEditingId(null);
    return problem;
  };

  return (
    <div style={{ maxWidth: '900px', margin: '30px auto', padding: '0 16px' }}>
      <h2>Uzman Notları</h2>

      {isSpecialist && (
        <section>
          <h3>Yeni not ekle</h3>
          <EntryForm
            initial={{ entryDate: today(), text: '', developmentArea: '' }}
            submitLabel="Notu ekle"
            onSubmit={addEntry}
          />
        </section>
      )}

      {message && <div role="status" style={{ color: 'green', marginBottom: '10px' }}>{message}</div>}
      {listError && <div role="alert" style={{ color: 'red', marginBottom: '10px' }}>{listError}</div>}

      {loading ? (
        <p>Yükleniyor...</p>
      ) : entries.length === 0 ? (
        <p>Henüz not yok.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {entries.map((entry) => (
            <li
              key={entry.id}
              data-testid="entry"
              style={{ border: '1px solid #ddd', borderRadius: '6px', padding: '12px', marginBottom: '10px' }}
            >
              {editingId === entry.id ? (
                <EntryForm
                  initial={entry}
                  submitLabel="Kaydet"
                  onSubmit={(body) => editEntry(entry.id, body)}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <strong>{formatDay(entry.entryDate)}</strong>
                    <span>
                      {entry.authorName}
                      {entry.specialistType ? ` (${entry.specialistType})` : ''}
                    </span>
                  </div>
                  {entry.developmentArea && (
                    <div style={{ color: '#555' }}>Alan: {AREAS[entry.developmentArea] || entry.developmentArea}</div>
                  )}
                  <p style={{ whiteSpace: 'pre-wrap' }}>{entry.text}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <small style={{ color: '#777' }}>
                      {entry.isEdited ? `Düzenlendi: ${formatTime(entry.updatedAt)}` : ''}
                    </small>
                    {user && entry.specialistId === user.id && (
                      <button type="button" onClick={() => { setMessage(''); setEditingId(entry.id); }}>
                        Düzenle
                      </button>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
