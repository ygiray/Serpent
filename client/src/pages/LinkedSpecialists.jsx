// M2 – Parent: linked specialists page (SCRUM-49)
// Address: /children/:childId/links (parent only)
// Link a registered specialist by email and type, list the linked specialists,
// unlink with confirmation, and show an error for an unregistered email (Appendix A.6).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchWithToken } from '../api';

export const SPECIALIST_TYPES = {
  teacher: 'Öğretmen',
  psychologist: 'Psikolog',
  doctor: 'Doktor',
  special_education_teacher: 'Özel eğitim öğretmeni',
  coach: 'Koç',
};

// Turns the API's error into a sentence for the parent.
async function errorText(res, fallback) {
  if (res.status === 404) return 'Bu e-posta ile kayıtlı bir uzman yok.';
  if (res.status === 409) return 'Bu uzman çocuğa zaten bağlı.';
  try {
    const body = await res.json();
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export default function LinkedSpecialists() {
  const { childId } = useParams();
  const baseUrl = `/api/children/${childId}/links`;

  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [email, setEmail] = useState('');
  const [specialistType, setSpecialistType] = useState('teacher');
  const [formError, setFormError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  // The link that is waiting for "Evet, çıkar" (in-page confirmation).
  const [confirmId, setConfirmId] = useState(null);

  const loadLinks = useCallback(async () => {
    setListError('');
    try {
      const res = await fetchWithToken(baseUrl);
      if (!res.ok) {
        setListError(await errorText(res, 'Bağlı uzmanlar yüklenemedi.'));
        return;
      }
      setLinks(await res.json());
    } catch {
      setListError('Sunucuya bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

    const handleLink = async (e) => {
    e.preventDefault();
    setFormError('');
    setMessage('');
    if (!email.trim()) {
      setFormError('Lütfen uzmanın e-posta adresini yazın.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetchWithToken(baseUrl, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), specialistType }),
      });
      if (!res.ok) {
        setFormError(await errorText(res, 'Uzman bağlanamadı.'));
        return;
      }
      const created = await res.json();
      setMessage(`${created.name} bağlandı.`);
      setEmail('');
      await loadLinks();
    } catch {
      setFormError('Sunucuya bağlanılamadı.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlink = async (link) => {
    setListError('');
    setMessage('');
    try {
      const res = await fetchWithToken(`${baseUrl}/${link.id}`, { method: 'DELETE' });
      if (!res.ok) {
        setListError(await errorText(res, 'Bağlantı kaldırılamadı.'));
        return;
      }
      setConfirmId(null);
      setMessage(`${link.name} artık bu çocuğun bilgilerini göremez.`);
      await loadLinks();
    } catch {
      setListError('Sunucuya bağlanılamadı.');
    }
  };

    return (
    <div style={{ maxWidth: '760px', margin: '30px auto', padding: '0 16px' }}>
      <p><Link to="/parent-dashboard">← Panele dön</Link></p>
      <h2>Bağlı uzmanlar</h2>

      <form onSubmit={handleLink} style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label htmlFor="specialist-email">Uzmanın e-postası</label>
            <br />
            <input
              id="specialist-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ornek@okul.com"
            />
          </div>
          <div>
            <label htmlFor="specialist-type">Uzman türü</label>
            <br />
            <select
              id="specialist-type"
              value={specialistType}
              onChange={(e) => setSpecialistType(e.target.value)}
            >
              {Object.entries(SPECIALIST_TYPES).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={saving}>
            {saving ? 'Bağlanıyor...' : 'Bağla'}
          </button>
        </div>
        {formError && <div role="alert" style={{ color: 'red', marginTop: '8px' }}>{formError}</div>}
      </form>

      {message && <div role="status" style={{ color: 'green', marginBottom: '10px' }}>{message}</div>}
      {listError && <div role="alert" style={{ color: 'red', marginBottom: '10px' }}>{listError}</div>}

      {loading ? (
        <p>Yükleniyor...</p>
      ) : links.length === 0 ? (
        <p>Henüz bağlı uzman yok.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {links.map((link) => (
            <li
              key={link.id}
              style={{ border: '1px solid #ccc', borderRadius: '6px', padding: '10px', marginBottom: '8px' }}
            >
              <strong>{link.name}</strong> · {SPECIALIST_TYPES[link.specialistType] || link.specialistType}
              <div><small>{link.email}</small></div>
              <div style={{ marginTop: '6px' }}>
                {confirmId === link.id ? (
                  <>
                    <span>{link.name} bu çocuğun bilgilerini artık göremeyecek. Emin misiniz? </span>
                    <button type="button" onClick={() => handleUnlink(link)}>Evet, çıkar</button>{' '}
                    <button type="button" onClick={() => setConfirmId(null)}>Vazgeç</button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmId(link.id)}>Bağlantıyı kaldır</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}