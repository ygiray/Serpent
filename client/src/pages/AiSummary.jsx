// M8 – AI weekly summary page (SCRUM-91)
// Address: /children/:childId/summary (parent and linked specialists)
// - pick a week and ask for a summary of that week (SCRUM-90 API)
// - the summary is labelled "AI-generated" and lists the records it is based on (FR-M8-04)
// - the reader can mark it helpful or incorrect (FR-M8-06)
// - if the AI is not available, a message says so and the rest of the app keeps working (FR-M8-07)
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';
import { addDays, mondayOf } from './WeeklySchedule';

// Where each kind of source record can be seen in the app.
const SOURCE_PAGES = {
  event: { label: 'Etkinlik', path: () => '/events' },
  task: { label: 'Görev', path: () => '/tasks/assigned' },
  entry: { label: 'Uzman notu', path: null },
};

const FEEDBACK_TEXT = { helpful: 'Faydalı', incorrect: 'Hatalı' };

async function errorText(res) {
  if (res.status === 503) return 'Yapay zekâ servisi şu an kullanılamıyor. Daha sonra tekrar deneyin.';
  try {
    const body = await res.json();
    return body.error || 'Bir hata oluştu.';
  } catch {
    return 'Bir hata oluştu.';
  }
}

export function SourceList({ sources }) {
  if (!sources.length) return <p><small>Bu hafta için kayıt yoktu.</small></p>;
  return (
    <ul>
      {sources.map((s) => {
        const page = SOURCE_PAGES[s.type] || { label: s.type, path: null };
        const text = `${page.label} #${s.id}`;
        return <li key={`${s.type}-${s.id}`}>{page.path ? <Link to={page.path(s)}>{text}</Link> : text}</li>;
      })}
    </ul>
  );
}
export default function AiSummary() {
  const { childId } = useParams();
  const { user } = useAuth();
  const baseUrl = `/api/children/${childId}/summaries`;

  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [summaries, setSummaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  // The user's earlier summaries of this week (newest first).
  const loadSummaries = useCallback(async () => {
    setError('');
    try {
      const res = await fetchWithToken(`${baseUrl}?week=${week}`);
      if (!res.ok) {
        setError(await errorText(res));
        return;
      }
      setSummaries(await res.json());
    } catch {
      setError('Sunucuya bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [baseUrl, week]);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries]);

  const generate = async () => {
    setError('');
    setGenerating(true);
    try {
      const res = await fetchWithToken(baseUrl, {
        method: 'POST',
        body: JSON.stringify({ weekStart: week }),
      });
      if (!res.ok) {
        setError(await errorText(res));
        return;
      }
      const created = await res.json();
      setSummaries((list) => [created, ...list]);
    } catch {
      setError('Sunucuya bağlanılamadı.');
    } finally {
      setGenerating(false);
    }
  };

  const sendFeedback = async (summary, feedback) => {
    setError('');
    try {
      const res = await fetchWithToken(`${baseUrl}/${summary.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ feedback }),
      });
      if (!res.ok) {
        setError(await errorText(res));
        return;
      }
      const updated = await res.json();
      setSummaries((list) => list.map((s) => (s.id === updated.id ? updated : s)));
    } catch {
      setError('Sunucuya bağlanılamadı.');
    }
  };

  const backTo = user?.role === 'specialist' ? '/specialist-dashboard' : '/parent-dashboard';
  return (
    <div style={{ maxWidth: '760px', margin: '30px auto', padding: '0 16px' }}>
      <p><Link to={backTo}>← Panele dön</Link></p>
      <h2>Haftalık yapay zekâ özeti</h2>

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setWeek(addDays(week, -7))}>← Önceki hafta</button>
        <span>Hafta: <strong>{week}</strong></span>
        <button type="button" onClick={() => setWeek(addDays(week, 7))}>Sonraki hafta →</button>
        <button type="button" onClick={generate} disabled={generating}>
          {generating ? 'Özet hazırlanıyor...' : 'Bu haftanın özetini oluştur'}
        </button>
      </div>

      <p><small>
        Özet sadece bu haftanın kayıtlarından yapay zekâ ile hazırlanır. Teşhis ya da tedavi önerisi değildir;
        karar vermeden önce kayıtların kendisine bakın.
      </small></p>

      {error && <div role="alert" style={{ color: 'red', margin: '10px 0' }}>{error}</div>}

      {loading ? (
        <p>Yükleniyor...</p>
      ) : summaries.length === 0 ? (
        <p>Bu hafta için henüz özet yok.</p>
      ) : (
        summaries.map((s) => (
          <article
            key={s.id}
            style={{ border: '1px solid #ccc', borderRadius: '6px', padding: '12px', marginTop: '12px' }}
          >
            <div>
              <strong style={{ background: '#eef', padding: '2px 6px', borderRadius: '4px' }}>{s.label}</strong>{' '}
              <small>{s.createdAt}</small>
            </div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{s.text}</p>
            <div><strong>Kaynak kayıtlar:</strong></div>
            <SourceList sources={s.sources} />
            <div>
              {s.feedback ? (
                <small>Geri bildiriminiz: {FEEDBACK_TEXT[s.feedback]}</small>
              ) : (
                <>
                  <small>Bu özet nasıldı? </small>
                  <button type="button" onClick={() => sendFeedback(s, 'helpful')}>Faydalı</button>{' '}
                  <button type="button" onClick={() => sendFeedback(s, 'incorrect')}>Hatalı</button>
                </>
              )}
            </div>
          </article>
        ))
      )}
    </div>
  );
}