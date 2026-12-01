import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen
} from '@testing-library/react';

import AssignedTasks from './AssignedTasks';
import { useAuth } from '../context/AuthContext';

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn()
}));

const children = [
  { id: 5, name: 'Alex' },
  { id: 8, name: 'Emma' }
];

const pendingTask = {
  id: 10,
  childId: 5,
  assignedBy: 1,
  title: 'Read a book',
  description: 'Read for 20 minutes',
  developmentArea: 'language',
  dueDate: '2026-12-06',
  status: 'pending',
  completedAt: null
};

const doneTask = {
  id: 11,
  childId: 5,
  assignedBy: 2,
  title: 'Practice drawing',
  description: 'Draw a picture',
  developmentArea: 'motor',
  dueDate: '2026-12-05',
  status: 'done',
  completedAt: '2026-12-04 10:30:00'
};

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data
  };
}

function mockApi(taskList = [pendingTask, doneTask]) {
  const mockFetch = vi.fn(async (endpoint) => {
    if (endpoint === '/api/children') {
      return response(children);
    }

    if (endpoint === '/api/children/5/tasks') {
      return response(taskList);
    }

    if (
      endpoint ===
      '/api/children/5/tasks?assignedBy=me'
    ) {
      const userId = useAuth().user.id;

      return response(
        taskList.filter(
          (task) => task.assignedBy === userId
        )
      );
    }

    if (endpoint === '/api/children/8/tasks') {
      return response([]);
    }

    throw new Error(`Unexpected endpoint: ${endpoint}`);
  });

  vi.stubGlobal('fetch', mockFetch);

  return mockFetch;
}

async function selectChild(id = '5') {
  const select = await screen.findByLabelText(
    'Select Child'
  );

  fireEvent.change(select, {
    target: { value: id }
  });
}

beforeEach(() => {
  localStorage.setItem('token', 'test-token');

  useAuth.mockReturnValue({
    user: {
      id: 1,
      name: 'Test Parent',
      role: 'parent'
    }
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('AssignedTasks (SCRUM-71)', () => {
  it('loads accessible children with authentication', async () => {
    const mockFetch = mockApi();

    render(<AssignedTasks />);

    expect(
      await screen.findByRole('option', {
        name: 'Alex'
      })
    ).toBeTruthy();

    expect(
      screen.getByRole('option', {
        name: 'Emma'
      })
    ).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/children',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token'
        })
      })
    );
  });

  it('does not request tasks before selecting a child', async () => {
    const mockFetch = mockApi();

    render(<AssignedTasks />);

    await screen.findByLabelText('Select Child');

    expect(
      screen.getByText(
        'Select a child to view tasks.'
      )
    ).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('FR-M4-07: parent can view all tasks of their child', async () => {
    const mockFetch = mockApi();

    render(<AssignedTasks />);

    await selectChild();

    expect(
      await screen.findByText('Read a book')
    ).toBeTruthy();

    expect(
      screen.getByText('Practice drawing')
    ).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/children/5/tasks',
      expect.any(Object)
    );
  });

  it('FR-M4-06: parent can filter their own assigned tasks', async () => {
    const mockFetch = mockApi();

    render(<AssignedTasks />);

    await selectChild();

    await screen.findByText('Practice drawing');

    fireEvent.change(
      screen.getByLabelText('Show Tasks'),
      { target: { value: 'me' } }
    );

    expect(
      await screen.findByText('Read a book')
    ).toBeTruthy();

    expect(
      screen.queryByText('Practice drawing')
    ).toBeNull();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/children/5/tasks?assignedBy=me',
      expect.any(Object)
    );
  });

  it('FR-M4-06: specialist requests only their assigned tasks', async () => {
    useAuth.mockReturnValue({
      user: {
        id: 2,
        name: 'Test Specialist',
        role: 'specialist'
      }
    });

    const mockFetch = mockApi();

    render(<AssignedTasks />);

    await selectChild();

    expect(
      await screen.findByText('Practice drawing')
    ).toBeTruthy();

    expect(
      screen.queryByText('Read a book')
    ).toBeNull();

    expect(
      screen.queryByLabelText('Show Tasks')
    ).toBeNull();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/children/5/tasks?assignedBy=me',
      expect.any(Object)
    );

    expect(mockFetch).not.toHaveBeenCalledWith(
      '/api/children/5/tasks',
      expect.any(Object)
    );
  });

  it('FR-M4-06: displays pending task status', async () => {
    mockApi([pendingTask]);

    render(<AssignedTasks />);

    await selectChild();

    expect(
      await screen.findByText('Pending')
    ).toBeTruthy();

    expect(
      screen.getByText('Read a book')
    ).toBeTruthy();
  });

  it('FR-M4-06: displays done status and completion time', async () => {
    mockApi([doneTask]);

    render(<AssignedTasks />);

    await selectChild();

    expect(
      await screen.findByText('Done')
    ).toBeTruthy();

    expect(
      screen.getByText(
        'Completed: 2026-12-04 10:30:00 UTC'
      )
    ).toBeTruthy();
  });

  it('shows a message when no children are accessible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(response([]))
    );

    render(<AssignedTasks />);

    expect(
      await screen.findByText(
        'No accessible children found.'
      )
    ).toBeTruthy();

    expect(
      screen.queryByLabelText('Select Child')
    ).toBeNull();
  });

  it('shows a message when the child has no tasks', async () => {
    mockApi([]);

    render(<AssignedTasks />);

    await selectChild();

    expect(
      await screen.findByText('No tasks found.')
    ).toBeTruthy();
  });

  it('shows an error when the children API fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response(
          { error: 'Could not load children.' },
          500
        )
      )
    );

    render(<AssignedTasks />);

    expect(
      await screen.findByRole('alert')
    ).toHaveProperty(
      'textContent',
      'Could not load children.'
    );
  });

  it('shows an error when the tasks API denies access', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce(response(children))
        .mockResolvedValueOnce(
          response(
            { error: 'Access denied.' },
            403
          )
        )
    );

    render(<AssignedTasks />);

    await selectChild();

    expect(
      await screen.findByRole('alert')
    ).toHaveProperty(
      'textContent',
      'Access denied.'
    );
  });

  it('does not allow a child account to view the page', () => {
    useAuth.mockReturnValue({
      user: {
        id: 3,
        name: 'Test Child',
        role: 'child'
      }
    });

    const mockFetch = vi.fn();

    vi.stubGlobal('fetch', mockFetch);

    render(<AssignedTasks />);

    expect(
      screen.getByRole('alert')
    ).toHaveProperty(
      'textContent',
      'Access denied.'
    );

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('ignores stale task responses after switching children', async () => {
    let resolveFirstRequest;

    const firstRequest = new Promise((resolve) => {
      resolveFirstRequest = resolve;
    });

    const mockFetch = vi.fn(async (endpoint) => {
      if (endpoint === '/api/children') {
        return response(children);
      }

      if (endpoint === '/api/children/5/tasks') {
        return firstRequest;
      }

      if (endpoint === '/api/children/8/tasks') {
        return response([
          {
            ...pendingTask,
            id: 20,
            childId: 8,
            title: 'Emma task'
          }
        ]);
      }

      throw new Error(
        `Unexpected endpoint: ${endpoint}`
      );
    });

    vi.stubGlobal('fetch', mockFetch);

    render(<AssignedTasks />);

    await selectChild('5');

    expect(
      screen.getByText('Loading tasks...')
    ).toBeTruthy();

    fireEvent.change(
      screen.getByLabelText('Select Child'),
      { target: { value: '8' } }
    );

    expect(
      await screen.findByText('Emma task')
    ).toBeTruthy();

    await act(async () => {
      resolveFirstRequest(
        response([pendingTask])
      );
    });

    expect(
      screen.queryByText('Read a book')
    ).toBeNull();

    expect(
      screen.getByText('Emma task')
    ).toBeTruthy();
  });
});
