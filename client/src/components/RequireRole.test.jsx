import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RequireRole from './RequireRole';

let currentUser = null;
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: currentUser }) }));

afterEach(cleanup);

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/parent-dashboard" element={<p>Parent home</p>} />
        <Route path="/specialist-dashboard" element={<p>Specialist home</p>} />
        <Route path="/child-dashboard" element={<p>Child home</p>} />
        <Route
          path="/secret"
          element={<RequireRole allowedRoles={['parent', 'specialist']}><p>Secret page</p></RequireRole>}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('RequireRole', () => {
  it('sends a user who is not logged in to the login page', () => {
    currentUser = null;
    renderAt('/secret');
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('shows the page to an allowed role', () => {
    currentUser = { id: 1, role: 'parent' };
    renderAt('/secret');
    expect(screen.getByText('Secret page')).toBeInTheDocument();
  });

  it("sends another role to its own home screen (FR-M1-05)", () => {
    currentUser = { id: 4, role: 'child' };
    renderAt('/secret');
    expect(screen.getByText('Child home')).toBeInTheDocument();
    expect(screen.queryByText('Secret page')).toBeNull();
  });
});
