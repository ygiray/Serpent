import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Entries, { formatDay, validateEntry } from './Entries';

// The logged-in user; each test can change it.
let currentUser = { id: 3, name: 'Mehmet Teacher', role: 'specialist' };
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: currentUser }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  currentUser = { id: 3, name: 'Mehmet Teacher', role: 'specialist' };
});

const ENTRIES = [
  {
    id: 2, childId: 7, specialistId: 3, authorName: 'Mehmet Teacher', specialistType: 'teacher',
    entryDate: '2026-12-10', text: 'Bugün harfleri tanıdı.', developmentArea: 'language',
    isEdited: true, createdAt: '2026-12-10 09:00:00', updatedAt: '2026-12-11 10:30:00',
  },
  {
    id: 1, childId: 7, specialistId: 4, authorName: 'Zeynep Therapist', specialistType: 'therapist',
    entryDate: '2026-12-01', text: 'Denge çalışması yaptık.', developmentArea: null,
    isEdited: false, createdAt: '2026-12-01 09:00:00', updatedAt: '2026-12-01 09:00:00',
  },
];

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

function renderPage(childId = 7) {
  render(
    <MemoryRouter initialEntries={[`/children/${childId}/entries`]}>
      <Routes>
        <Route path="/children/:childId/entries" element={<Entries />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('validateEntry', () => {
  it('needs a date and a text of at most 5000 characters', () => {
    expect(validateEntry({ entryDate: '2026-12-12', text: 'ok' })).toBe('');
    expect(validateEntry({ entryDate: '', text: 'ok' })).toMatch(/tarih/);
    expect(validateEntry({ entryDate: '2026-12-12', text: '   ' })).toMatch(/metnini/);
    expect(validateEntry({ entryDate: '2026-12-12', text: 'a'.repeat(5001) })).toMatch(/5000/);
  });
});

describe('formatDay', () => {
  it('keeps the same calendar day', () => {
    expect(formatDay('2026-12-10')).toMatch(/10/);
    expect(formatDay('2026-12-10')).toMatch(/2026/);
  });
});

describe('Entries page', () => {
  it('lists entries newest first with date, author, type and the edited label (FR-M5-02, FR-M5-04)', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse(ENTRIES));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(7);

    const items = await screen.findAllByTestId('entry');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Bugün harfleri tanıdı.')).toBeTruthy();
    expect(within(items[0]).getByText('Mehmet Teacher (teacher)')).toBeTruthy();
    expect(within(items[0]).getByText('Alan: Dil')).toBeTruthy();
    expect(within(items[0]).getByText(/Düzenlendi:/)).toBeTruthy();
    expect(within(items[1]).getByText('Zeynep Therapist (therapist)')).toBeTruthy();
    expect(within(items[1]).queryByText(/Düzenlendi:/)).toBeNull();
    expect(mockFetch).toHaveBeenCalledWith('/api/children/7/entries', expect.anything());
  });

  it('shows the edit button only on the author\'s own entries (FR-M5-03)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(ENTRIES)));
    renderPage();
    const items = await screen.findAllByTestId('entry');
    expect(within(items[0]).getByRole('button', { name: 'Düzenle' })).toBeTruthy();
    expect(within(items[1]).queryByRole('button', { name: 'Düzenle' })).toBeNull();
  });

  it('parents see the list but no form and no edit buttons', async () => {
    currentUser = { id: 1, name: 'Ayşe Demo', role: 'parent' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(ENTRIES)));
    renderPage();
    await screen.findAllByTestId('entry');
    expect(screen.queryByRole('button', { name: 'Notu ekle' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Düzenle' })).toBeNull();
  });

  it('shows a message when there are no entries', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])));
    renderPage();
    expect(await screen.findByText('Henüz not yok.')).toBeTruthy();
  });

  it('shows the server error when the list cannot be loaded (FR-M5-05)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'Forbidden' }, 403)));
    renderPage();
    expect(await screen.findByText('Forbidden')).toBeTruthy();
  });

  it('a specialist adds an entry and the list reloads (FR-M5-01)', async () => {
    const created = { ...ENTRIES[1], id: 3, specialistId: 3, authorName: 'Mehmet Teacher', text: 'Yeni not' };
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(jsonResponse([created]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(7);
    await screen.findByText('Henüz not yok.');

    fireEvent.change(screen.getByLabelText('Tarih'), { target: { value: '2026-12-12' } });
    fireEvent.change(screen.getByLabelText(/Gelişim alanı/), { target: { value: 'motor' } });
    fireEvent.change(screen.getByLabelText('Not'), { target: { value: 'Yeni not' } });
    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }));

    expect(await screen.findByText('Not eklendi.')).toBeTruthy();
    expect(await screen.findByText('Yeni not')).toBeTruthy();
    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/7/entries');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ entryDate: '2026-12-12', text: 'Yeni not', developmentArea: 'motor' });
  });

  it('does not send an empty entry', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Henüz not yok.');

    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }));

    expect(screen.getByRole('alert').textContent).toMatch(/metnini/);
    expect(mockFetch).toHaveBeenCalledTimes(1); // only the list request
  });

  it('the author edits an entry with PATCH (FR-M5-03)', async () => {
    const edited = { ...ENTRIES[0], text: 'Düzeltilmiş not' };
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse(ENTRIES))
      .mockResolvedValueOnce(jsonResponse(edited))
      .mockResolvedValueOnce(jsonResponse([edited, ENTRIES[1]]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(7);

    const items = await screen.findAllByTestId('entry');
    fireEvent.click(within(items[0]).getByRole('button', { name: 'Düzenle' }));
    const box = within(screen.getAllByTestId('entry')[0]);
    fireEvent.change(box.getByLabelText('Not'), { target: { value: 'Düzeltilmiş not' } });
    fireEvent.click(box.getByRole('button', { name: 'Kaydet' }));

    expect(await screen.findByText('Not güncellendi.')).toBeTruthy();
    expect(await screen.findByText('Düzeltilmiş not')).toBeTruthy();
    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/7/entries/2');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body).text).toBe('Düzeltilmiş not');
  });

  it('shows the server error when saving fails', async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ error: 'No access to this child' }, 403));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Henüz not yok.');

    fireEvent.change(screen.getByLabelText('Not'), { target: { value: 'Deneme' } });
    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }));

    expect(await screen.findByText('No access to this child')).toBeTruthy();
  });
});
