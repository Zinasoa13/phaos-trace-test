import { useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import Sidebar, { type SectionId } from './Sidebar';
import TopBar from './TopBar';
import Footer from './Footer';
import ActiveSubscriptionHeaderBanner from '../subscription/ActiveSubscriptionHeaderBanner';

interface WorkspaceLayoutProps {
  children: ReactNode;
  basePath?: string;
  active?: SectionId;
  tag?: string;
  onChangeView?: () => void;
  contentClassName?: string;
}

/** Shared application chrome for all authenticated pages and workspace sections. */
export default function WorkspaceLayout({
  children,
  basePath = '/admin',
  active,
  tag = '· COOKTRACE — Espace de travail',
  onChangeView,
  contentClassName = 'container',
}: WorkspaceLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <div className="workspace-layout">
      <a href="#main-content" className="skip-link">Aller au contenu</a>
      <TopBar tag={tag} onChangeView={onChangeView ?? (() => navigate('/'))} />
      <ActiveSubscriptionHeaderBanner />
      <div className="shell workspace-shell">
        <button
          className="mobile-nav-toggle"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="workspace-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={17} /> : <Menu size={17} />}
          {menuOpen ? 'Fermer le menu' : 'Navigation'}
        </button>
        {menuOpen && <button className="mobile-nav-backdrop" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />}
        <div id="workspace-navigation" className={`workspace-sidebar${menuOpen ? ' mobile-open' : ''}`}>
          <Sidebar
            basePath={basePath}
            active={active}
            onNavigate={() => setMenuOpen(false)}
          />
        </div>
        <main id="main-content" className="main workspace-main" tabIndex={-1}>
          <div key={pathname} className={`${contentClassName} page-enter`}>{children}</div>
        </main>
      </div>
      <Footer />
    </div>
  );
}
