// M2 – Specialist dashboard (SCRUM-100)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const logout = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Mehmet Teacher', role: 'specialist' }, logout }),
}));

import SpecialistDashboard from './SpecialistDashboard';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  logout.mockClear();
});

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

function renderPage() {
  render(
    <MemoryRouter>
      <SpecialistDashboard />
    </MemoryRouter>
  );
}

describe('Specialist dashboard', () => {
  it('lists the linked children with links to their pages', async () => {
    const mockFetch = vi.fn((url) => Promise.resolve(url === '/api/children'
      ? jsonResponse([
        { id: 1, name: 'Ali', specialistType: 'teacher' },
        { id: 2, name: 'Ayşe', specialistType: 'psychologist' },
      ])
      : jsonResponse({ weekStart: '2026-12-14', total: { tasks: 2, done: 1, rate: 50 }, byArea: [] })));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();

    const ali = (await screen.findByRole('heading', { name: /Ali/ })).closest('section');
    expect(ali).toHaveTextContent('Öğretmen');
    expect(within(ali).getByRole('link', { name: 'Notlar' })).toHaveAttribute('href', '/children/1/entries');
    expect(within(ali).getByRole('link', { name: 'Belgeler' })).toHaveAttribute('href', '/children/1/documents');
    expect(within(ali).getByRole('link', { name: 'Yapay zekâ özeti' })).toHaveAttribute('href', '/children/1/summary');
    expect(screen.getByRole('heading', { name: /Ayşe/ })).toHaveTextContent('Psikolog');
    expect(screen.getByRole('link', { name: 'Haftalık takvim' })).toHaveAttribute('href', '/events');
    expect(screen.getByRole('link', { name: 'Görev durumu' })).toHaveAttribute('href', '/tasks/assigned');
    expect(mockFetch.mock.calls[0][0]).toBe('/api/children');
    // Weekly statistics for each linked child (FR-M7-01)
    expect(await within(ali).findByText('%50')).toBeInTheDocument();
    expect(mockFetch.mock.calls.map((c) => c[0])).toContain('/api/children/1/stats');
  });

  it('shows a message when no child is linked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])));
    renderPage();
    expect(await screen.findByText('Henüz bağlı olduğunuz bir çocuk yok.')).toBeInTheDocument();
  });

  it('shows an error when the list cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'x' }, 500)));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Çocuklar yüklenemedi.');
  });

  it('logs out with the logout button', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Çıkış yap' }));
    expect(logout).toHaveBeenCalled();
  });
});
