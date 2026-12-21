import React from 'react';


export const PRINT_CSS = `
  @media print {
    @page {
      size: A4;
      margin: 0;
    }

    html,
    body {
      margin: 0 !important;
      padding: 0 !important;
      height: auto !important;
      overflow: visible !important;
      background: #fff !important;
    }

    body > *:not(#docs-print-root) {
      display: none !important;
    }

    #docs-print-root {
      display: block !important;
    }
  }
`;

export const LETTERHEAD_MARGINS = {
  top: 50,
  bottom: 25,
};

export const PLAIN_MARGINS = {
  top: 20,
  bottom: 15,
};

/* =========================================================
   ICONS — NO ADDITIONAL ICON LIBRARY REQUIRED
   ========================================================= */

const ICON_PATHS = {
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m-5-5 5 5 5-5" />
      <path d="M5 16v4h14v-4" />
    </>
  ),
  print: (
    <>
      <path d="M7 8V3h10v5" />
      <path d="M7 17H4V9h16v8h-3" />
      <path d="M7 14h10v7H7z" />
      <path d="M17 11h.01" />
    </>
  ),
  edit: (
    <>
      <path d="m16 3 5 5-12 12-6 1 1-6Z" />
      <path d="m14 5 5 5" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  reset: (
    <>
      <path d="M3 10a9 9 0 1 1 2.5 8" />
      <path d="M3 4v6h6" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m9 5 7 7-7 7" />,
};

export const Icon = ({ name, size = 18, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    {ICON_PATHS[name] || ICON_PATHS.file}
  </svg>
);

/* =========================================================
   EXISTING CERTIFICATE TEMPLATE
   ========================================================= */
