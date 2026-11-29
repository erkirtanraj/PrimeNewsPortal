import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { PortalProvider } from './context/PortalContext';
import { HomePage } from './pages/HomePage';
import { ArticlePage } from './pages/ArticlePage';
import { CategoryPage } from './pages/CategoryPage';
import { LivePage } from './pages/LivePage';
import { VideoPage } from './pages/VideoPage';
import { PhotosPage } from './pages/PhotosPage';
import { SearchPage } from './pages/SearchPage';
import { AccountPage } from './pages/AccountPage';
import { InstitutionalPage } from './pages/InstitutionalPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdvertisePage } from './pages/AdvertisePage';
import { AuthorProfilePage } from './pages/AuthorProfilePage';

export default function App() {
  return (
    <ErrorBoundary>
      <PortalProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/news/:category/:slug" element={<ArticlePage />} />
              <Route path="/author/:slug" element={<AuthorProfilePage />} />
              <Route path="/category/:slug" element={<CategoryPage />} />
              <Route path="/live" element={<LivePage />} />
              <Route path="/live/:slug" element={<LivePage />} />
              <Route path="/video" element={<VideoPage />} />
              <Route path="/video/:slug" element={<VideoPage />} />
              <Route path="/live-tv" element={<VideoPage isLiveTv />} />
              <Route path="/photos" element={<PhotosPage />} />
              <Route path="/photos/:slug" element={<PhotosPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/page/:slug" element={<InstitutionalPage />} />
              <Route path="/advertise" element={<AdvertisePage />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </PortalProvider>
    </ErrorBoundary>
  );
}
