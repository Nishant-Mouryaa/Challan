import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import WalkinBills from "../../components/WalkinBills";
import s from "../../styles/misBilling.module.css";
import { requestJson, EMPTY_PROFILE, ICONS, TABS } from "./shared";
import { ProfileTab } from "./ProfileTab";
import { isRated, RateCardsTab } from "./RateCardsTab";
import { NewInvoiceTab } from "./NewInvoiceTab";
import { InvoicesTab } from "./InvoicesTab";

export default function MisBillingPage() {
  const [tab, setTab] = useState('invoices');
  const [openInvoiceId, setOpenInvoiceId] = useState('');
  const [billingSidebarCollapsed, setBillingSidebarCollapsed] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [clients, setClients] = useState([]); // with card
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  const reportError = useCallback((e) => {
    setNotice('');
    setError(e.message || 'Something went wrong.');
  }, []);

  const loadSetup = useCallback(async () => {
    const [cards, settings] = await Promise.all([
      requestJson('/api/mis/billing/rate-cards'),
      requestJson('/api/mis/billing/settings'),
    ]);

    setClients(cards.clients);
    setProfile({ ...EMPTY_PROFILE, ...settings.settings });
    setProfileLoaded(true);
  }, []);

  useEffect(() => {
    loadSetup()
      .catch(reportError)
      .finally(() => setLoading(false));
  }, [loadSetup, reportError]);

  useEffect(() => {
    try {
      setBillingSidebarCollapsed(
        window.localStorage.getItem('misBillingSidebarCollapsed') === 'true'
      );
    } catch (error) {
      console.error('Unable to load MIS billing sidebar preference:', error);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'misBillingSidebarCollapsed',
        String(billingSidebarCollapsed)
      );
    } catch (error) {
      console.error('Unable to save MIS billing sidebar preference:', error);
    }
  }, [billingSidebarCollapsed]);

  const switchTab = (next) => {
    setTab(next);
    setError('');
    setNotice('');

    if (next !== 'invoices') setOpenInvoiceId('');
  };

  const openInvoice = (id) => {
    setTab('invoices');
    setOpenInvoiceId(id);
    setError('');
  };

  const profileReady = Boolean(profile.businessName && profile.state);
  const ratedCount = clients.filter((c) => isRated(c.card)).length;
  const activeTab = TABS.find((item) => item.key === tab) || TABS[0];

  return (
    <>
      <Head>
        <title>MIS billing — easyOp</title>
      </Head>

      <div className={s.standalone}>
        <header className={s.topbar}>
          <Link href="/" className={s.brand}>
            <span className={s.brandMark}>eO</span>
            <span className={s.brandText}>
              easyOp<i aria-hidden="true" /><span>MIS billing</span>
            </span>
          </Link>
          <Link href="/" className={s.backLink}>
            <span aria-hidden="true">←</span>
            Dashboard
          </Link>
        </header>

        <main
          className={`${s.workspace} ${billingSidebarCollapsed ? s.workspaceCollapsed : ''}`}
        >
          <aside
            className={`${s.sidebar} ${billingSidebarCollapsed ? s.sidebarCollapsed : ''}`}
            aria-label="MIS billing navigation"
          >
            <div className={s.sidebarHeader}>
              <div className={s.sidebarLabel}>BILLING WORKSPACE</div>
              <button
                type="button"
                className={s.sidebarCollapse}
                onClick={() => setBillingSidebarCollapsed((collapsed) => !collapsed)}
                aria-label={billingSidebarCollapsed ? 'Expand billing sidebar' : 'Collapse billing sidebar'}
                title={billingSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <span aria-hidden="true">{billingSidebarCollapsed ? '›' : '‹'}</span>
              </button>
            </div>
            <nav className={s.sidebarNav}>
              {TABS.map((item, index) => (
                <React.Fragment key={item.key}>
                  {item.group !== TABS[index - 1]?.group && (
                    <div className={s.sidebarGroup}>{item.group.toUpperCase()}</div>
                  )}
                  <button
                    type="button"
                    className={`${s.sidebarItem} ${tab === item.key ? s.sidebarItemActive : ''}`}
                    onClick={() => switchTab(item.key)}
                    aria-current={tab === item.key ? 'page' : undefined}
                    title={item.label}
                  >
                    <span className={s.sidebarIcon} aria-hidden="true">
                      {ICONS[item.key]}
                    </span>
                    <span className={s.sidebarItemText}>{item.label}</span>
                  </button>
                </React.Fragment>
              ))}
            </nav>

            <div className={s.sidebarFoot}>
              <strong>
                {ratedCount} of {clients.length} clients rated
              </strong>
              Clients need a rate card before they can be invoiced.
            </div>
          </aside>

          <div className={s.page}>
            <header className={s.header}>
              <div className={s.eyebrow}>COURIER BILLING</div>
              <h1>{activeTab.title}</h1>
              <p>{activeTab.desc}</p>
            </header>

            {error && <div className={s.error} role="alert">{error}</div>}
            {notice && <div className={s.notice} role="status">{notice}</div>}

            {loading ? (
              <p className={s.hint}>Loading…</p>
            ) : (
              <>
                {tab !== 'profile' && profileLoaded && !profileReady && (
                  <div className={s.warn}>
                    Fill in your <strong>Billing profile</strong> (business name, state, origin
                    city) before creating invoices.
                  </div>
                )}

                {tab === 'invoices' && (
                  <InvoicesTab
                    openInvoiceId={openInvoiceId}
                    onOpen={openInvoice}
                    onClose={() => setOpenInvoiceId('')}
                    onError={reportError}
                    onNotice={setNotice}
                  />
                )}

                {tab === 'new' && (
                  <NewInvoiceTab
                    clients={clients}
                    ratedCount={ratedCount}
                    onCreated={(invoice) => {
                      setNotice(`Invoice ${invoice.invoiceNo} created.`);
                      openInvoice(invoice.id);
                    }}
                    onError={reportError}
                    onGoRates={() => switchTab('rates')}
                  />
                )}

                {tab === 'walkin' && (
                  <WalkinBills
                    profile={profile}
                    onError={reportError}
                    onNotice={setNotice}
                  />
                )}

                {tab === 'rates' && (
                  <RateCardsTab
                    clients={clients}
                    onSaved={(clientId, card) => {
                      setClients((list) =>
                        list.map((c) => (c.id === clientId ? { ...c, card } : c))
                      );
                      setNotice('Rate card saved.');
                      setError('');
                    }}
                    onError={reportError}
                  />
                )}

                {tab === 'profile' && (
                  <ProfileTab
                    profile={profile}
                    onSaved={(next) => {
                      setProfile({ ...EMPTY_PROFILE, ...next });
                      setNotice('Billing profile saved.');
                      setError('');
                    }}
                    onError={reportError}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </>
  );
}

/* =========================================================
   BILLING PROFILE
   ========================================================= */
