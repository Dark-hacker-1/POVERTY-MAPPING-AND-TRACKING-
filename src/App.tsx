import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './contexts/AuthContext';
import { RealtimeProvider } from './contexts/RealtimeContext';
import { Auth } from './pages/Auth';
import { Home } from './pages/Home';
import { Feed, IssueDetail, ProblemMap } from './pages/Issues';
import { Dashboard, Report, Verified, Volunteers } from './pages/Actions';
import { LegalPage, NotFound, ResetPassword } from './pages/StaticPages';

function App() {
  return (
    <AuthProvider>
      <RealtimeProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/issues" element={<Feed />} />
            <Route path="/issues/:id" element={<IssueDetail />} />
            <Route path="/map" element={<ProblemMap />} />
            <Route path="/report" element={<Report />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/volunteers" element={<Volunteers />} />
            <Route path="/verified" element={<Verified />} />
            <Route path="/privacy" element={<LegalPage page="privacy" />} />
            <Route path="/terms" element={<LegalPage page="terms" />} />
          </Route>

          <Route path="/login" element={<Auth mode="login" />} />
          <Route path="/register" element={<Auth mode="register" />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/auth" element={<Navigate to="/login" replace />} />
          <Route path="/actions" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
      </RealtimeProvider>
    </AuthProvider>
  );
}

export default App;
