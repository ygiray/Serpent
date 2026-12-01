// M4 – Assigner task status list (SCRUM-71)
// FR-M4-06: Assigners can view their own assigned tasks.
// FR-M4-07: Parents can view all tasks of their child.

import { useEffect, useState } from 'react';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';

const AREA_LABELS = {
  language: 'Language',
  motor: 'Motor',
  cognitive: 'Cognitive',
  social_emotional: 'Social / Emotional',
  self_care: 'Self Care'
};

async function readList(endpoint, fallback) {
  const res = await fetchWithToken(endpoint);

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || fallback);
  }

  const data = await res.json();

  if (!Array.isArray(data)) {
    throw new Error('Invalid server response.');
  }

  return data;
}

export default function AssignedTasks() {
  const { user } = useAuth();

  const isParent = user?.role === 'parent';
  const isSpecialist = user?.role === 'specialist';
  const canView = isParent || isSpecialist;

  const [children, setChildren] = useState([]);
  const [childId, setChildId] = useState('');
  const [filter, setFilter] = useState('all');
  const [tasks, setTasks] = useState([]);

  const [childrenLoading, setChildrenLoading] = useState(true);
  const [tasksLoading, setTasksLoading] = useState(false);

  const [childrenError, setChildrenError] = useState('');
  const [tasksError, setTasksError] = useState('');

  // Load only children accessible to the current user.
  useEffect(() => {
    if (!canView) return;

    let cancelled = false;

    async function loadChildren() {
      setChildrenLoading(true);
      setChildrenError('');

      try {
        const data = await readList(
          '/api/children',
          'Could not load children.'
        );

        if (!cancelled) {
          setChildren(data);
        }
      } catch (err) {
        if (!cancelled) {
          setChildrenError(
            err.message || 'Could not load children.'
          );
        }
      } finally {
        if (!cancelled) {
          setChildrenLoading(false);
        }
      }
    }

    loadChildren();

    return () => {
      cancelled = true;
    };
  }, [canView, user?.id]);

  // Specialists see their own tasks.
  // Parents can view all tasks or their own assigned tasks.
  const ownTasksOnly = isSpecialist || filter === 'me';

  useEffect(() => {
    if (!canView || !childId) return;

    let cancelled = false;

    async function loadTasks() {
      setTasksLoading(true);
      setTasksError('');
      setTasks([]);

      try {
        const endpoint =
          `/api/children/${encodeURIComponent(childId)}/tasks` +
          (ownTasksOnly ? '?assignedBy=me' : '');

        const data = await readList(
          endpoint,
          'Could not load tasks.'
        );

        if (!cancelled) {
          setTasks(data);
        }
      } catch (err) {
        if (!cancelled) {
          setTasksError(
            err.message || 'Could not load tasks.'
          );
        }
      } finally {
        if (!cancelled) {
          setTasksLoading(false);
        }
      }
    }

    loadTasks();

    return () => {
      cancelled = true;
    };
  }, [canView, childId, ownTasksOnly, user?.id]);

  function handleChildChange(event) {
    const nextChildId = event.target.value;

    setTasks([]);
    setTasksError('');
    setTasksLoading(Boolean(nextChildId));
    setChildId(nextChildId);
  }

  function handleFilterChange(event) {
    setTasks([]);
    setTasksError('');
    setTasksLoading(Boolean(childId));
    setFilter(event.target.value);
  }

  if (!canView) {
    return <p role="alert">Access denied.</p>;
  }

  return (
    <div
      style={{
        maxWidth: '640px',
        margin: '30px auto',
        padding: '0 16px'
      }}
    >
      <h2>Assigned Tasks</h2>

      {childrenError && (
        <p role="alert" style={{ color: 'red' }}>
          {childrenError}
        </p>
      )}

      {childrenLoading ? (
        <p>Loading children...</p>
      ) : !childrenError ? (
        children.length === 0 ? (
          <p>No accessible children found.</p>
        ) : (
          <>
            <div style={{ marginBottom: '16px' }}>
              <label htmlFor="assigned-child">
                Select Child
              </label>

              <select
                id="assigned-child"
                value={childId}
                onChange={handleChildChange}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '8px',
                  marginTop: '6px',
                  boxSizing: 'border-box'
                }}
              >
                <option value="">Select a child</option>

                {children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name}
                  </option>
                ))}
              </select>
            </div>

            {childId && isParent && (
              <div style={{ marginBottom: '16px' }}>
                <label htmlFor="assigned-filter">
                  Show Tasks
                </label>

                <select
                  id="assigned-filter"
                  value={filter}
                  onChange={handleFilterChange}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '8px',
                    marginTop: '6px',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="all">All tasks</option>
                  <option value="me">
                    My assigned tasks
                  </option>
                </select>
              </div>
            )}

            {!childId ? (
              <p>Select a child to view tasks.</p>
            ) : tasksLoading ? (
              <p>Loading tasks...</p>
            ) : tasksError ? (
              <p role="alert" style={{ color: 'red' }}>
                {tasksError}
              </p>
            ) : tasks.length === 0 ? (
              <p>No tasks found.</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0 }}>
                {tasks.map((task) => (
                  <li
                    key={task.id}
                    style={{
                      border: '1px solid #ccc',
                      borderRadius: '6px',
                      padding: '10px',
                      marginBottom: '8px'
                    }}
                  >
                    <strong>{task.title}</strong>

                    {task.description && (
                      <div>{task.description}</div>
                    )}

                    <div>
                      <small>
                        {AREA_LABELS[task.developmentArea] ||
                          task.developmentArea}
                        {' · Due '}
                        {task.dueDate}
                      </small>
                    </div>

                    <div style={{ marginTop: '6px' }}>
                      Status:{' '}
                      <strong>
                        {task.status === 'done'
                          ? 'Done'
                          : task.status === 'pending'
                            ? 'Pending'
                            : task.status}
                      </strong>
                    </div>

                    {task.status === 'done' &&
                      task.completedAt && (
                        <div>
                          <small>
                            Completed: {task.completedAt} UTC
                          </small>
                        </div>
                      )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      ) : null}
    </div>
  );
}
