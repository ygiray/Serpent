import { useEffect, useState } from 'react';
import { fetchWithToken } from '../api';

const AREA_LABELS = {
  language: 'Dil',
  motor: 'Motor',
  cognitive: 'Bilişsel',
  social_emotional: 'Sosyal-Duygusal',
  self_care: 'Öz Bakım',
};

function shiftWeek(mondayStr, days) {
  const date = new Date(`${mondayStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export default function StatsWidget({ childId }) {
  const [week, setWeek] = useState('');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const query = week ? `?week=${encodeURIComponent(week)}` : '';
    fetchWithToken(`/api/children/${childId}/stats${query}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) setError('İstatistikler yüklenemedi.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [childId, week]);

  return (
    <div style={{ marginTop: '10px', padding: '8px', background: '#f9f9f9', borderRadius: '4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <strong>Haftalık Tamamlanma {stats?.weekStart ? `(${stats.weekStart})` : ''}</strong>
        {stats?.weekStart && (
          <div>
            <button type="button" onClick={() => setWeek(shiftWeek(stats.weekStart, -7))}>
              ← Önceki
            </button>
            {' '}
            <button type="button" onClick={() => setWeek(shiftWeek(stats.weekStart, 7))}>
              Sonraki →
            </button>
          </div>
        )}
      </div>

      {loading && <p style={{ margin: 0 }}>Yükleniyor...</p>}
      {error && <p role="alert" style={{ color: 'red', margin: 0 }}>{error}</p>}

      {!loading && !error && stats && (
        stats.total.rate === null ? (
          <p style={{ margin: 0 }}>Bu hafta görev bulunmuyor.</p>
        ) : (
          <div>
            <p style={{ margin: '0 0 6px' }}>
              Genel oran: <strong>%{stats.total.rate}</strong> ({stats.total.done}/{stats.total.tasks} görev)
            </p>
            <ul style={{ margin: 0, paddingLeft: '18px' }}>
              {stats.byArea.map((item) => (
                <li key={item.developmentArea}>
                  {AREA_LABELS[item.developmentArea] || item.developmentArea}:{' '}
                  <strong>%{item.rate}</strong> ({item.done}/{item.tasks})
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}