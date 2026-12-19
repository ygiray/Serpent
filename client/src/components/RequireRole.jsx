import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Home screen of each role (FR-M1-04).
export const HOME_BY_ROLE = {
  parent: '/parent-dashboard',
  specialist: '/specialist-dashboard',
  child: '/child-dashboard',
};

export default function RequireRole({ allowedRoles, children }) {
  const { user } = useAuth();

  // Giriş yapılmamışsa login sayfasına at
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Başka bir rolün sayfası açılırsa kullanıcıyı kendi ana sayfasına gönder (FR-M1-05)
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={HOME_BY_ROLE[user.role] || '/login'} replace />;
  }

  // Her şey tamamsa istenen sayfayı (children) göster
  return children;
}
