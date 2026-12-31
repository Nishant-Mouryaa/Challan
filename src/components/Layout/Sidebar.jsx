import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';

import styles from '../../styles/layout.module.css';
import Icon from './Icons';

const navGroups = [
  {
    label: null,
    items: [
      {
        label: 'Dashboard',
        icon: 'dashboard',
        href: '/',
      },
    ],
  },
  {
    label: 'Delivery challans',
    items: [
      {
        label: 'Create challan',
        icon: 'file-plus',
        href: '/create-challan',
      },
      {
        label: 'All challans',
        icon: 'files',
        href: '/view-challans',
      },
    ],
  },

  {
    label: 'International invoices',
    items: [
      {
        label: 'Create invoice',
        icon: 'globe',
        href: '/international-invoice',
      },
      {
        label: 'All invoices',
        icon: 'receipt',
        href: '/view-international-invoices',
        match: [
          '/view-international-invoices',
          '/edit-international-invoice',
        ],
      },
    ],
  },
  {
  label: 'Courier reporting',
  items: [
    {
      label: 'DTDC MIS',
      icon: 'files',
      href: '/dtdc-mis',
    },
    {
      label: 'Scan India Post',
      icon: 'files',
      href: '/post-scan',
    },
    {
      label: 'Scan Blue Dart',
      icon: 'files',
      href: '/blue-dart-scan',
    },
    {
      label: 'MIS billing',
      icon: 'receipt',
      href: '/mis-billing',
    },
  ],
},
  {
    label: 'Quotations',
    items: [
      {
        label: 'New quotation',
        icon: 'file-plus',
        href: '/quotation',
      },
      {
        label: 'Saved quotations',
        icon: 'files',
        href: '/view-quotations',
        match: ['/view-quotations', '/edit-quotation'],
      },
    ],
  },
  {
    label: 'Shipment tools',
    items: [
      {
        label: 'Address labels',
        icon: 'receipt',
        href: '/address-labels',
      },
      {
        label: 'Weight & dimensions',
        icon: 'package',
        href: '/weight-sheet',
      },
      {
        label: 'Saved sheets',
        icon: 'files',
        href: '/view-weight-sheets',
        match: ['/view-weight-sheets', '/edit-weight-sheet'],
      },
      {
        label: 'Insurance declaration',
        icon: 'shield',
        href: '/insurance-declaration',
      },
      {
        label: 'Saved declarations',
        icon: 'files',
        href: '/view-insurance-declarations',
        match: ['/view-insurance-declarations', '/edit-insurance-declaration'],
      },
    ],
  },
  
  {
    label: 'Weight reporting',
    items: [
      {
        label: 'Weight MIS',
        icon: 'files',
        href: '/weight-mis',
      },
    ],
  },
  {
    label: 'MIS accounts',
    items: [
      {
        label: 'Ledgers & transactions',
        icon: 'users',
        href: '/mis-accounts',
      },
    ],
  },
    {
    label: 'Cash booking',
    items: [
      {
        label: 'Cash rate card',
        icon: 'receipt',
        href: '/cash-rate-card',
      },
    ],
  },
  {
    label: 'Workspace',
    items: [
      {
        label: 'Business setup',
        icon: 'settings',
        href: '/settings',
      },
      {
        label: 'Plans and billing',
        icon: 'receipt',
        href: '/billing',
      },
    ],
  },
];

const matchesRoute = (pathname, route) => {
  if (route === '/') return pathname === '/';

  return (
    pathname === route ||
    pathname.startsWith(`${route}/`)
  );
};

const Sidebar = ({
  isOpen,
  setIsOpen,
  isCollapsed,
  setIsCollapsed,
  onContactSupport,
}) => {
  const router = useRouter();
  const mobileCloseRef = useRef(null);
  const searchRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState(0);

  const searchItems = useMemo(
    () => navGroups.flatMap((group) =>
      group.items.map((item) => ({ ...item, group: group.label || 'Main' }))
    ),
    []
  );
  const searchResults = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return [];
    return searchItems.filter((item) =>
      `${item.label} ${item.group} ${item.href}`.toLowerCase().includes(query)
    );
  }, [searchItems, searchQuery]);

  const isActive = (item) =>
    (item.match || [item.href]).some((route) =>
      matchesRoute(router.pathname, route)
    );

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    const closeButton = mobileCloseRef.current;

    if (closeButton?.getClientRects().length) {
      closeButton.focus();
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, [isOpen, setIsOpen]);

  useEffect(() => {
    setSelectedResult(0);
  }, [searchQuery]);

  useEffect(() => {
    if (searchOpen && !isCollapsed) {
      searchRef.current?.focus();
      setSearchOpen(false);
    }
  }, [searchOpen, isCollapsed]);

  return (
    <>
      {isOpen && (
        <div
          className={styles.sidebarOverlay}
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="application-sidebar"
        className={[
          styles.sidebar,
          styles.sidebarPolished,
          isOpen ? styles.sidebarOpen : '',
          isCollapsed ? styles.sidebarCollapsed : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label="Application navigation"
      >
        <div className={styles.sidebarHeader}>
          <Link
            href="/"
            className={styles.brand}
            aria-label="easyOp dashboard"
            onClick={() => setIsOpen(false)}
          >
            <span className={styles.brandMark}>
              <Icon name="package" size={20} />
            </span>

            <span className={styles.brandText}>
              <span className={styles.brandName}>
                easyOp
              </span>

              <span className={styles.brandSub}>
                Operations, Simplified
              </span>
            </span>
          </Link>

          <button
            className={styles.collapseSidebarBtn}
            onClick={() =>
              setIsCollapsed((collapsed) => !collapsed)
            }
            type="button"
            aria-label={
              isCollapsed
                ? 'Expand sidebar'
                : 'Collapse sidebar'
            }
            aria-expanded={!isCollapsed}
            title={
              isCollapsed
                ? 'Expand sidebar'
                : 'Collapse sidebar'
            }
          >
            <Icon
              name="chevron"
              size={17}
              className={
                isCollapsed
                  ? ''
                  : styles.collapseIconExpanded
              }
            />
          </button>

          <button
            ref={mobileCloseRef}
            className={styles.closeMobileBtn}
            onClick={() => setIsOpen(false)}
            type="button"
            aria-label="Close menu"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        {isCollapsed && (
          <button
            type="button"
            className={styles.collapsedSearchBtn}
            aria-label="Search navigation"
            title="Search navigation"
            onClick={() => {
              setIsCollapsed(false);
              setSearchOpen(true);
            }}
          >
            <Icon name="search" size={18} />
          </button>
        )}

        <div className={styles.searchWrap}>
          <div className={styles.searchField}>
            <Icon name="search" size={16} />
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' && searchResults.length) {
                  event.preventDefault();
                  setSelectedResult((current) => (current + 1) % searchResults.length);
                } else if (event.key === 'ArrowUp' && searchResults.length) {
                  event.preventDefault();
                  setSelectedResult((current) => (current - 1 + searchResults.length) % searchResults.length);
                } else if (event.key === 'Enter' && searchResults[selectedResult]) {
                  event.preventDefault();
                  router.push(searchResults[selectedResult].href);
                  setSearchQuery('');
                  setIsOpen(false);
                } else if (event.key === 'Escape') {
                  setSearchQuery('');
                  event.currentTarget.blur();
                }
              }}
              placeholder="Search sections..."
              aria-label="Search sections"
              aria-controls="sidebar-search-results"
              aria-expanded={Boolean(searchQuery)}
            />
            {searchQuery && (
              <button type="button" aria-label="Clear search" onClick={() => setSearchQuery('')}>
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
          {searchQuery && (
            <div id="sidebar-search-results" className={styles.searchPanel} role="listbox">
              {searchResults.length ? searchResults.map((item, index) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="option"
                  aria-selected={selectedResult === index}
                  className={`${styles.searchResult} ${selectedResult === index ? styles.searchResultSelected : ''}`}
                  onMouseEnter={() => setSelectedResult(index)}
                  onClick={() => {
                    setSearchQuery('');
                    setIsOpen(false);
                  }}
                >
                  <Icon name={item.icon} size={16} />
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.group}</small>
                  </span>
                </Link>
              )) : <p className={styles.searchEmpty}>No sections found.</p>}
            </div>
          )}
        </div>

        <nav
          className={styles.sidebarNav}
          aria-label="Main navigation"
        >
          {navGroups.map((group, index) => (
            <div
              className={styles.navGroup}
              key={group.label || `group-${index}`}
            >
              {group.label && (
                <div className={styles.navLabel}>
                  {group.label}
                </div>
              )}

              {group.items.map((item) => {
                const active = isActive(item);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={[
                      styles.navItem,
                      active ? styles.navItemActive : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={item.label}
                    aria-current={
                      active ? 'page' : undefined
                    }
                    title={isCollapsed ? item.label : undefined}
                    onClick={() => setIsOpen(false)}
                  >
                    <Icon
                      name={item.icon}
                      size={18}
                      className={styles.navIcon}
                    />

                    <span className={styles.navLabelText}>
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {onContactSupport && (
            <button
              className={styles.footerLink}
              type="button"
              onClick={onContactSupport}
              aria-label="Contact support"
              title={
                isCollapsed ? 'Contact support' : undefined
              }
            >
              <Icon name="phone" size={16} />
              <span>Contact support</span>
            </button>
          )}

          <span className={styles.version}>v1.0.0</span>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
