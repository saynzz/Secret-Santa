import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useAuth } from './lib/auth';
import { AuthPage } from './pages/AuthPage';
import { ChatPage } from './pages/ChatPage';
import { CourierPage } from './pages/CourierPage';
import { CreateGroupPage } from './pages/CreateGroupPage';
import { DeliveryPage } from './pages/DeliveryPage';
import { GroupPage } from './pages/GroupPage';
import { GroupsPage } from './pages/GroupsPage';
import { JoinPage } from './pages/JoinPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecipientPage } from './pages/RecipientPage';
import { RevealPage } from './pages/RevealPage';
import { WelcomePage } from './pages/WelcomePage';
import { HelpPage } from './pages/HelpPage';
import { WishlistPage } from './pages/WishlistPage';

function RequireAuth() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="p-8 text-center text-slate-500">…</div>;
  if (!user) {
    if (loc.pathname === '/') return <Navigate to="/welcome" replace />;
    return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  }
  return <Outlet />;
}

export const router = createBrowserRouter([
  { path: '/welcome', element: <WelcomePage /> },
  { path: '/help', element: <HelpPage /> },
  { path: '/login', element: <AuthPage mode="login" /> },
  { path: '/register', element: <AuthPage mode="register" /> },
  { path: '/courier', element: <CourierPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <GroupsPage /> },
          { path: '/groups/new', element: <CreateGroupPage /> },
          { path: '/join/:code', element: <JoinPage /> },
          { path: '/groups/:id', element: <GroupPage /> },
          { path: '/groups/:id/wishlist', element: <WishlistPage /> },
          { path: '/groups/:id/recipient', element: <RecipientPage /> },
          { path: '/groups/:id/chat/:side', element: <ChatPage /> },
          { path: '/groups/:id/reveal', element: <RevealPage /> },
          { path: '/groups/:id/delivery', element: <DeliveryPage /> },
          { path: '/notifications', element: <NotificationsPage /> },
          { path: '/profile', element: <ProfilePage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
