import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RequireRole({ allowedRoles, children }) {
  const { user } = useAuth();

  // Giriş yapılmamışsa login sayfasına at
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Kullanıcının rolü izin verilenler listesinde yoksa 403 / yetkisiz sayfasına at
  if (!allowedRoles.includes(user.role)) {
    return <div>Yetkiniz yok (403)</div>;
  }

  // Her şey tamamsa istenen sayfayı (children) göster
  return children;
}