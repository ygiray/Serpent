// M2 – Linked specialists page (SCRUM-49)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LinkedSpecialists from './LinkedSpecialists';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LINKS = [
  { id: 1, specialistId: 2, name: 'Mehmet Teacher', email: 'teacher@serpent.test', specialistType: 'teacher', createdAt: '2026-11-30 10:00:00' },
];

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

function renderPage(childId = 1) {
  render(
    <MemoryRouter initialEntries={[`/children/${childId}/links`]}>
      <Routes>
        <Route path="/children/:childId/links" element={<LinkedSpecialists />} />
      </Routes>
    </MemoryRouter>
  );
}

const fillForm = (email, type = 'teacher') => {
  fireEvent.change(screen.getByLabelText('Uzmanın e-postası'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Uzman türü'), { target: { value: type } });
  fireEvent.click(screen.getByRole('button', { name: 'Bağla' }));
};

describe('Linked specialists page', () => {
  it('lists the linked specialists with name, email and type (FR-M2-03)', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse(LINKS));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(1);

    expect(await screen.findByText('Mehmet Teacher')).toBeInTheDocument();
    expect(screen.getByText('teacher@serpent.test')).toBeInTheDocument();
    expect(within(screen.getByRole('listitem')).getByText(/Öğretmen/)).toBeInTheDocument();
    expect(mockFetch.mock.calls[0][0]).toBe('/api/children/1/links');
  });

  it('shows a message when no specialist is linked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])));
    renderPage();
    expect(await screen.findByText('Henüz bağlı uzman yok.')).toBeInTheDocument();
  });

  it('links a specialist by email and type, then reloads the list (FR-M2-01)', async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ id: 1, specialistId: 2, name: 'Mehmet Teacher', email: 'teacher@serpent.test', specialistType: 'psychologist' }, 201))
      .mockResolvedValueOnce(jsonResponse([{ ...LINKS[0], specialistType: 'psychologist' }]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(1);
    await screen.findByText('Henüz bağlı uzman yok.');

    fillForm('teacher@serpent.test', 'psychologist');

    expect(await screen.findByRole('status')).toHaveTextContent('Mehmet Teacher bağlandı.');
    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/1/links');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ email: 'teacher@serpent.test', specialistType: 'psychologist' });
    expect(within(await screen.findByRole('listitem')).getByText(/Psikolog/)).toBeInTheDocument();
  });

  it('shows an error for an email that is not a registered specialist (FR-M2-02)', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ error: 'No registered specialist with this email' }, 404)));
    renderPage();
    await screen.findByText('Henüz bağlı uzman yok.');

    fillForm('nobody@serpent.test');

    expect(await screen.findByRole('alert')).toHaveTextContent('Bu e-posta ile kayıtlı bir uzman yok.');
  });

  it('shows an error when the specialist is already linked', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(LINKS))
      .mockResolvedValueOnce(jsonResponse({ error: 'This specialist is already linked to the child' }, 409)));
    renderPage();
    await screen.findByText('Mehmet Teacher');

    fillForm('teacher@serpent.test');

    expect(await screen.findByRole('alert')).toHaveTextContent('Bu uzman çocuğa zaten bağlı.');
  });

  it('does not send the form without an email', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Henüz bağlı uzman yok.');

    fireEvent.click(screen.getByRole('button', { name: 'Bağla' }));

    expect(screen.getByRole('alert')).toHaveTextContent('e-posta adresini yazın');
    expect(mockFetch).toHaveBeenCalledTimes(1); // only the list
  });

  it('unlinks only after the parent confirms (FR-M2-04)', async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse(LINKS))
      .mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}) })
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(1);
    await screen.findByText('Mehmet Teacher');

    // First click only asks
    fireEvent.click(screen.getByRole('button', { name: 'Bağlantıyı kaldır' }));
    expect(screen.getByText(/Emin misiniz/)).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Confirm
    fireEvent.click(screen.getByRole('button', { name: 'Evet, çıkar' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(3));
    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/1/links/1');
    expect(options.method).toBe('DELETE');
    expect(await screen.findByText('Henüz bağlı uzman yok.')).toBeInTheDocument();
  });

  it('keeps the specialist when the parent cancels', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse(LINKS));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Mehmet Teacher');

    fireEvent.click(screen.getByRole('button', { name: 'Bağlantıyı kaldır' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));

    expect(screen.queryByText(/Emin misiniz/)).not.toBeInTheDocument();
    expect(screen.getByText('Mehmet Teacher')).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
