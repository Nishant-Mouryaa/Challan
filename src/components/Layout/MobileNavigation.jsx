import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Icon from './Icons';
import styles from '../../styles/layout.module.css';

const tabs = [
  { label: 'Home', icon: 'dashboard', href: '/', routes: ['/'] },
  { label: 'Challans', icon: 'files', href: '/view-challans', routes: ['/view-challans', '/create-challan', '/edit-challan'] },
  { label: 'Invoices', icon: 'globe', href: '/view-international-invoices', routes: ['/view-international-invoices', '/international-invoice', '/edit-international-invoice'] },
];

export default function MobileNavigation({ menuOpen, onMenuToggle }) {
  const { pathname } = useRouter();
  const moreActive = menuOpen || !tabs.some((tab) => tab.routes.includes(pathname));

  return (
    <nav className={styles.mobileNavigation} aria-label="Quick navigation">
      {tabs.map(({ label, icon, href, routes }) => {
        const active = routes.includes(pathname);
        return (
          <Link key={href} href={href} className={`${styles.mobileTab} ${active ? styles.mobileTabActive : ''}`} aria-current={active ? 'page' : undefined}>
            <Icon name={icon} size={21} />
            <span>{label}</span>
          </Link>
        );
      })}
      <button type="button" className={`${styles.mobileTab} ${moreActive ? styles.mobileTabActive : ''}`} onClick={onMenuToggle} aria-expanded={menuOpen} aria-controls="application-sidebar">
        <Icon name="menu" size={21} />
        <span>More</span>
      </button>
    </nav>
  );
}
