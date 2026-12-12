import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import RequireRole from './components/RequireRole';
import Login from './pages/Login';
import Documents from './pages/Documents';
import ChildTasks from './pages/ChildTasks';
import AssignedTasks from './pages/AssignedTasks';
import TaskAssignment from './pages/TaskAssignment';
import WeeklySchedule from './pages/WeeklySchedule';
import ParentDashboard from './pages/ParentDashboard';
import SpecialistDashboard from './pages/SpecialistDashboard';
import LinkedSpecialists from './pages/LinkedSpecialists';
import AiSummary from './pages/AiSummary';
import Entries from './pages/Entries';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Herkesin erişebileceği sayfalar */}
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Navigate to="/login" replace />} />

                   {/* Sadece Veli (Parent) erişebilir */}
          <Route
            path="/parent-dashboard"
            element={
              <RequireRole allowedRoles={['parent']}>
                <ParentDashboard />
              </RequireRole>
            }
          />

          {/* Bağlı uzmanlar (M2 – SCRUM-49): sadece Veli */}
          <Route
            path="/children/:childId/links"
            element={
              <RequireRole allowedRoles={['parent']}>
                <LinkedSpecialists />
              </RequireRole>
            }
          />

          {/* Sadece Uzman (Specialist) erişebilir */}
          <Route
            path="/specialist-dashboard"
            element={
              <RequireRole allowedRoles={['specialist']}>
                <SpecialistDashboard />
              </RequireRole>
            }
          />

          {/* Sadece Çocuk (Child) erişebilir */}
          <Route
            path="/child-dashboard"
            element={
              <RequireRole allowedRoles={['child']}>
                <ChildTasks />
              </RequireRole>
            }
          />

          {/* Veli ve Uzman ortak erişebilir */}
          <Route
            path="/events"                
            element={
              <RequireRole allowedRoles={['parent', 'specialist', 'child']}>
            <WeeklySchedule />
              </RequireRole>
            }
          />

          {/* Görev atama (M4 – SCRUM-69) */}
          <Route
            path="/tasks/assign"
            element={
              <RequireRole allowedRoles={['parent', 'specialist']}>
                <TaskAssignment />
              </RequireRole>
            }
          />
           {/* Yapay zekâ özeti (M8 – SCRUM-91): Veli ve bağlı Uzman, çocuk göremez */}
          <Route
            path="/children/:childId/summary"
            element={
              <RequireRole allowedRoles={['parent', 'specialist']}>
                <AiSummary />
              </RequireRole>
            }
          />

          {/* Belgeler (M6): sadece Veli ve Uzman, çocuk göremez */}
          <Route
            path="/children/:childId/documents"
            element={
              <RequireRole allowedRoles={['parent', 'specialist']}>
                <Documents />
              </RequireRole>
            }
          />

          <Route path="/children/:childId/entries" element={<RequireRole allowedRoles={['parent', 'specialist']}><Entries /></RequireRole>} />{/* M5 – Uzman notları (SCRUM-75) */}

          {/* M4 – Assigned task status list (SCRUM-71) */}
          <Route
            path="/tasks/assigned"
            element={
              <RequireRole allowedRoles={['parent', 'specialist']}>
                <AssignedTasks />
              </RequireRole>
            }
          />
          
         {/* Bilinmeyen adresler ana sayfaya döner */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
