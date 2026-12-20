import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import RequireRole from '../components/RequireRole';
import Login from './Login';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function renderWithAuth(initialPath = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/parent-dashboard"
            element={
              <RequireRole allowedRoles={['parent']}>
                <div>Veli Paneli</div>
              </RequireRole>
            }
          />
          <Route
            path="/child-dashboard"
            element={
              <RequireRole allowedRoles={['child']}>
                <div>Çocuk Paneli</div>
              </RequireRole>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('M1 Auth & Role Routing', () => {
  it('logs in parent and redirects to /parent-dashboard', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        token: 'fake-token',
        user: { id: 1, name: 'Veli', role: 'parent' },
      }),
    });

    renderWithAuth('/login');

    fireEvent.change(screen.getByLabelText('Email:'), { target: { value: 'veli@test.com' } });
    fireEvent.change(screen.getByLabelText('Şifre:'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Giriş Yap' }));

    expect(await screen.findByText('Veli Paneli')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe('fake-token');
  });

  it('shows fallback error alert when login fails with non-JSON response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: async () => {
        throw new Error('Not JSON');
      },
    });

    renderWithAuth('/login');

    fireEvent.change(screen.getByLabelText('Email:'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Şifre:'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Giriş Yap' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Giriş başarısız');
  });

  it('redirects unauthorized role to their own home dashboard (FR-M1-05)', async () => {
    localStorage.setItem('token', 'child-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ id: 2, name: 'Çocuk', role: 'child' }),
    });

    renderWithAuth('/parent-dashboard');

    expect(await screen.findByText('Çocuk Paneli')).toBeInTheDocument();
  });

  it('redirects already logged-in user away from /login', async () => {
    localStorage.setItem('token', 'parent-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ id: 1, name: 'Veli', role: 'parent' }),
    });

    renderWithAuth('/login');

    expect(await screen.findByText('Veli Paneli')).toBeInTheDocument();
  });
});
