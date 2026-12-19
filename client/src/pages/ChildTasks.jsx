// M4 – Child: my tasks list and mark as done (SCRUM-70)
// The logged-in child sees their tasks and can mark a pending task as done.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';

const AREA_LABELS = {
  language: 'Language',
  motor: 'Motor',
  cognitive: 'Cognitive',
  social_emotional: 'Social / Emotional',
  self_care: 'Self Care'
};

async function readError(res, fallback) {
  try {
    const data = await res.json();
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export default function ChildTasks() {
  const { user, logout } = useAuth();
  const [childId, setChildId] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        // A child user gets only their own profile from GET /api/children (SCRUM-50).
        const childrenRes = await fetchWithToken('/api/children');
        if (!childrenRes.ok) {
          throw new Error(await readError(childrenRes, 'Could not load your profile.'));
        }
        const children = await childrenRes.json();
        const child = Array.isArray(children) ? children[0] : null;
        if (!child) {
          throw new Error('No child profile found for this account.');
        }

        const tasksRes = await fetchWithToken(`/api/children/${child.id}/tasks`);
        if (!tasksRes.ok) {
          throw new Error(await readError(tasksRes, 'Could not load your tasks.'));
        }
        const taskList = await tasksRes.json();

        if (!cancelled) {
          setChildId(child.id);
          setTasks(taskList);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function markDone(taskId) {
    setSavingId(taskId);
    setError('');
    try {
      const res = await fetchWithToken(`/api/children/${childId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'done' })
      });
      if (!res.ok) {
        throw new Error(await readError(res, 'Could not mark the task as done.'));
      }
      const updated = await res.json();
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  const pending = tasks.filter((t) => t.status !== 'done');
  const done = tasks.filter((t) => t.status === 'done');

  return (
    <div style={{ maxWidth: '640px', margin: '30px auto', padding: '0 16px' }}>
      <h2>My Tasks</h2>
      {user && (
        <p>
          Hi {user.name}! · <button type="button" onClick={logout}>Log out</button>
        </p>
      )}
      <nav style={{ marginBottom: '16px' }}>
        <Link to="/events">My weekly schedule</Link>
      </nav>

      {error && (
        <div role="alert" style={{ color: 'red', marginBottom: '10px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : (
        <>
          <h3>To do ({pending.length})</h3>
          {pending.length === 0 ? (
            <p>No tasks to do. Great job!</p>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {pending.map((task) => (
                <li
                  key={task.id}
                  style={{ border: '1px solid #ccc', borderRadius: '6px', padding: '10px', marginBottom: '8px' }}
                >
                  <strong>{task.title}</strong>
                  {task.description && <div>{task.description}</div>}
                  <small>
                    {AREA_LABELS[task.developmentArea] || task.developmentArea} · Due {task.dueDate}
                  </small>
                  <div style={{ marginTop: '6px' }}>
                    <button
                      type="button"
                      onClick={() => markDone(task.id)}
                      disabled={savingId === task.id}
                    >
                      {savingId === task.id ? 'Saving...' : 'Mark as done'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h3>Done ({done.length})</h3>
          {done.length === 0 ? (
            <p>No finished tasks yet.</p>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {done.map((task) => (
                <li
                  key={task.id}
                  style={{ border: '1px solid #ccc', borderRadius: '6px', padding: '10px', marginBottom: '8px', opacity: 0.7 }}
                >
                  <span style={{ textDecoration: 'line-through' }}>{task.title}</span>{' '}
                  <span aria-label="done">✓</span>
                  <div>
                    <small>
                      {AREA_LABELS[task.developmentArea] || task.developmentArea} · Due {task.dueDate}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
