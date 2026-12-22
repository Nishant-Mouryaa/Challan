import React, { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import MobileNavigation from './MobileNavigation';
import styles from '../../styles/layout.module.css';

const MainLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarPreferenceLoaded, setSidebarPreferenceLoaded] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setSidebarOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem('sidebarCollapsed') === 'true');
    } catch (error) {
      console.error('Unable to load sidebar preference:', error);
    } finally {
      setSidebarPreferenceLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!sidebarPreferenceLoaded) return;

    try {
      window.localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed));
    } catch (error) {
      console.error('Unable to save sidebar preference:', error);
    }
  }, [sidebarCollapsed, sidebarPreferenceLoaded]);

  return (
    <div
      className={`${styles.mainLayout} ${
        sidebarCollapsed ? styles.mainLayoutCollapsed : ''
      }`}
    >
      <a href="#main-content" className={styles.skipLink}>
        Skip to content
      </a>

      <Sidebar
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
        isCollapsed={sidebarCollapsed}
        setIsCollapsed={setSidebarCollapsed}
      />

      <div className={styles.mainContent}>
        <Header isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
        <main id="main-content" className={styles.contentArea}>
          <div className={styles.contentInner}>{children}</div>
        </main>
      </div>
      <MobileNavigation menuOpen={sidebarOpen} onMenuToggle={() => setSidebarOpen((open) => !open)} />
    </div>
  );
};

export default MainLayout;
