// M4 – Parent and specialist task assignment (SCRUM-69)
import { useEffect, useState } from 'react';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';
import TaskForm from '../components/TaskForm';

export default function TaskAssignment() {
  const { user } = useAuth();
  const [children, setChildren] = useState([]);
  const [childId, setChildId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadChildren() {
      setLoading(true);
      setError('');

      try {
        const res = await fetchWithToken('/api/children');

        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(
            data?.error || 'Could not load children.'
          );
        }

        const data = await res.json();

        if (!Array.isArray(data)) {
          throw new Error('Invalid children response.');
        }

        if (!cancelled) {
          setChildren(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Could not load children.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadChildren();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      style={{
        maxWidth: '640px',
        margin: '30px auto',
        padding: '0 16px'
      }}
    >
      <h2>Assign Task</h2>

      {user && <p>Hi {user.name}!</p>}

      {error && (
        <div
          role="alert"
          style={{
            color: 'red',
            marginBottom: '10px'
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading children...</p>
      ) : !error ? (
        children.length === 0 ? (
          <p>No accessible children found.</p>
        ) : (
          <>
            <div style={{ marginBottom: '20px' }}>
              <label htmlFor="child-select">
                Select Child
              </label>

              <select
                id="child-select"
                value={childId}
                onChange={(e) => setChildId(e.target.value)}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '8px',
                  marginTop: '6px',
                  boxSizing: 'border-box'
                }}
              >
                <option value="">
                  Select a child
                </option>

                {children.map((child) => (
                  <option
                    key={child.id}
                    value={child.id}
                  >
                    {child.name}
                  </option>
                ))}
              </select>
            </div>

            {childId ? (
              <TaskForm
                key={childId}
                childId={childId}
                token={localStorage.getItem('token')}
              />
            ) : (
              <p>Select a child to assign a task.</p>
            )}
          </>
        )
      ) : null}
    </div>
  );
}
