// Specialist dashboard (SCRUM-100, M2): the specialist's linked children with links to their pages.
// GET /api/children returns only the children the specialist is linked to right now.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';
import StatsWidget from '../components/StatsWidget';

const TYPE_LABELS = {
  teacher: 'Öğretmen',
  psychologist: 'Psikolog',
  doctor: 'Doktor',
  special_education_teacher: 'Özel eğitim öğretmeni',
  coach: 'Antrenör',
};

export default function SpecialistDashboard() {
  const { user, logout } = useAuth();
  const [children, setChildren] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchWithToken('/api/children')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then(setChildren)
      .catch(() => setError('Çocuklar yüklenemedi.'))
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div style={{ maxWidth: '760px', margin: '30px auto', padding: '0 16px' }}>
      <h2>Uzman Paneli</h2>
      {user && <p>Merhaba {user.name} · <button type="button" onClick={logout}>Çıkış yap</button></p>}

      <nav style={{ marginBottom: '16px' }}>
        <Link to="/events">Haftalık takvim</Link>
        {' · '}
        <Link to="/tasks/assign">Görev ata</Link>
        {' · '}
        <Link to="/tasks/assigned">Görev durumu</Link>
      </nav>

      {error && <div role="alert" style={{ color: 'red' }}>{error}</div>}
      {loaded && !error && children.length === 0 && <p>Henüz bağlı olduğunuz bir çocuk yok.</p>}

      {children.map((child) => (
        <section key={child.id} style={{ border: '1px solid #ccc', borderRadius: '6px', padding: '10px', marginBottom: '8px' }}>
          <h3 style={{ margin: '0 0 6px' }}>
            {child.name}
            {child.specialistType && ` (${TYPE_LABELS[child.specialistType] || child.specialistType})`}
          </h3>
          <Link to={`/children/${child.id}/entries`}>Notlar</Link>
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
