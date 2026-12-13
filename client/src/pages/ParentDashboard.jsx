// Parent dashboard (SCRUM-49): links to the parent's pages and to each child's pages.
// The weekly widgets (M3, M4, M5, M7, M8) are added here by their owners.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';
import StatsWidget from '../components/StatsWidget';

export default function ParentDashboard() {
  const { user, logout } = useAuth();
  const [children, setChildren] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchWithToken('/api/children')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then(setChildren)
      .catch(() => setError('Çocuklar yüklenemedi.'));
  }, []);

  return (
    <div style={{ maxWidth: '760px', margin: '30px auto', padding: '0 16px' }}>
      <h2>Veli Paneli</h2>
      {user && <p>Merhaba {user.name} · <button type="button" onClick={logout}>Çıkış yap</button></p>}

      <nav style={{ marginBottom: '16px' }}>
        <Link to="/events">Haftalık takvim</Link>
        {' · '}
        <Link to="/tasks/assign">Görev ata</Link>
        {' · '}
        <Link to="/tasks/assigned">Görev durumu</Link>
      </nav>

      {error && <div role="alert" style={{ color: 'red' }}>{error}</div>}

      {children.map((child) => (
        <section key={child.id} style={{ border: '1px solid #ccc', borderRadius: '6px', padding: '10px', marginBottom: '8px' }}>
          <h3 style={{ margin: '0 0 6px' }}>{child.name}</h3>
          <Link to={`/children/${child.id}/links`}>Bağlı uzmanlar</Link>
          {' · '}
          <Link to={`/children/${child.id}/documents`}>Belgeler</Link>
          {' · '}
          <Link to={`/children/${child.id}/summary`}>Yapay zekâ özeti</Link>
          <StatsWidget childId={child.id} />
        </section>
      ))}
    </div>
  );
}