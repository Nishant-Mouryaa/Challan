import React, {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import s from '../styles/quotationDocument.module.css';
import {
  QUOTATION_LOGO,
  formatQuotationDate,
  formatRate,
  renderTemplate,
} from '../data/quotationDefaults';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const clean = (value) => String(value ?? '').trim();

/* ------------------------------------------------------------------ */
/* Content, as a flat list of blocks. A block is never split across    */
/* pages; the paginator below decides which page each one lands on.    */
/* ------------------------------------------------------------------ */

function buildBlocks(data) {
  const params = data.params || {};
  const fill = (text) => renderTemplate(text, params);
  const blocks = [];
  const add = (key, node, options = {}) => blocks.push({ key, node, ...options });

  /* -- cover letter -- */
  add(
    'to',
    <div className={s.toRow}>
      <div>
        <div className={s.toLabel}>To</div>
        {clean(data.toName) && <div>{clean(data.toName)}</div>}
        {clean(data.toCompany) && <div>{clean(data.toCompany)}</div>}
        {clean(data.toAddress) && <div className={s.toLines}>{clean(data.toAddress)}</div>}
      </div>
      <div className={s.dateBlock}>
        <div>{formatQuotationDate(data.date)}</div>
        {clean(data.quotationNo) && <div className={s.ref}>Ref: {clean(data.quotationNo)}</div>}
      </div>
    </div>
  );

  if (clean(data.introText)) {
    add('intro', <p className={s.paragraph}>{fill(data.introText)}</p>);
  }

  if (data.includeProfile) {
    (data.profileBlocks || []).forEach((block, index) => {
      if (!clean(block.title) && !clean(block.text)) return;
      add(
        `profile-${index}`,
        <p className={s.profile}>
          {clean(block.title) && <span className={s.profileTitle}>{clean(block.title)}:</span>}{' '}
          {clean(block.text)}
        </p>
      );
    });
  }

  const signature = (
    <div className={s.signature}>
      <div>Yours truly,</div>
      <div className={s.signatureGap} />
      <div>For</div>
      {clean(data.firmName) && <div>{clean(data.firmName)}</div>}
      {clean(data.signatoryName) && <div>{clean(data.signatoryName)}</div>}
      {clean(data.signatoryMobile) && <div>Mob:{clean(data.signatoryMobile)}</div>}
    </div>
  );

  if (clean(data.closingText)) {
    add('closing', <p className={s.paragraph}>{fill(data.closingText)}</p>, {
      keepWithNext: true,
    });
  }
  add('signature', signature);

  /* -- rate offer, always starts on a fresh page ("overleaf") -- */
  add(
    'offer-title',
    <div className={s.offerTitle}>
      <strong>Special Rate Offer</strong>
      <span>
        {[clean(data.toCompany), clean(data.quotationNo) && `Ref ${clean(data.quotationNo)}`]
          .filter(Boolean)
          .join('  ·  ')}
      </span>
    </div>,
    { breakBefore: true, keepWithNext: true }
  );

  (data.rateSections || []).forEach((section) => {
    if (section.type === 'banner') {
      add(`rate-${section.id}`, <div className={s.banner}>{clean(section.text)}</div>, {
        keepWithNext: true,
      });
      return;
    }

    if (section.type === 'table') {
      add(
        `rate-${section.id}`,
        <table className={s.slabTable}>
          <thead>
            <tr>
              {(section.columns || []).map((column, index) => (
                <th key={index}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(section.rows || []).map((row, rowIndex) => (
              <tr key={rowIndex}>
                {(section.columns || []).map((_, cellIndex) => (
                  <td key={cellIndex}>
                    {cellIndex === 0 ? row[cellIndex] : formatRate(row[cellIndex])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
      return;
    }

    add(
      `rate-${section.id}`,
      <table className={s.rateTable}>
        <thead>
          <tr>
            <th>{section.heading}</th>
            <th>{section.note}</th>
          </tr>
        </thead>
        <tbody>
          {(section.rows || []).map((row, rowIndex) => (
            <tr key={rowIndex}>
              <td>{row.label}</td>
              <td>{formatRate(row.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  });

  /* -- notes -- */
  const notes = (data.notes || []).map(fill).filter((note) => clean(note));
  if (data.includeNotes && notes.length) {
    add('notes-heading', <h2 className={s.heading}>Please Note</h2>, { keepWithNext: true });
    add(
      'notes',
      <div className={s.notes}>
        {notes.map((note, index) => (
          <div className={s.noteRow} key={index}>
            <span className={s.num}>{index + 1})</span>
            <span className={s.noteText}>{note}</span>
          </div>
        ))}
      </div>
    );
  }

  /* -- terms & conditions -- */
  const terms = (data.terms || []).map(fill).filter((term) => clean(term));
  if (data.includeTerms && terms.length) {
    add('terms-heading', <h2 className={s.heading}>Annexure I – Terms &amp; Conditions</h2>, {
      keepWithNext: true,
    });
    terms.forEach((term, index) => {
      add(
        `term-${index}`,
        <div className={s.term}>
          <span className={s.num}>{index + 1})</span>
          <span className={s.termText}>{term}</span>
        </div>
      );
    });
    add(
      'thanks',
      <div className={s.thanks}>
        <div>Thanking You</div>
        <div className={s.signatureGap} />
        {clean(data.signatoryName) && <div>{clean(data.signatoryName)}</div>}
        {clean(data.signatoryMobile) && <div>(Mob:{clean(data.signatoryMobile)})</div>}
      </div>
    );
  }

  return blocks;
}

/** Greedy packing: fill each page, honour breakBefore and keepWithNext. */
function packPages(blocks, heights, available) {
  const pages = [[]];
  let used = 0;

  blocks.forEach((block, index) => {
    const height = heights[index] || 0;
    let needed = height;
    const next = blocks[index + 1];
    if (block.keepWithNext && next && !next.breakBefore) needed += heights[index + 1] || 0;

    const current = pages[pages.length - 1];
    const overflow = current.length > 0 && used + needed > available + 0.5;
    if ((block.breakBefore && current.length > 0) || overflow) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(index);
    used += height;
  });

  return pages;
}

const Header = () => (
  <header className={s.header}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className={s.logo} src={QUOTATION_LOGO} alt="DTDC" crossOrigin="anonymous" />
  </header>
);

const QuotationDocument = forwardRef(function QuotationDocument(
  { data, screen = false, forExport = false },
  ref
) {
  const blocks = useMemo(() => buildBlocks(data), [data]);
  const probeRef = useRef(null);
  const measureRef = useRef(null);
  const [pagination, setPagination] = useState({ blocks: null, pages: [] });
  const [fontTick, setFontTick] = useState(0);
  const pages = pagination.blocks === blocks ? pagination.pages : [];

  useEffect(() => {
    let active = true;
    document.fonts?.ready?.then(() => {
      if (active) setFontTick((tick) => tick + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  useIsoLayoutEffect(() => {
    const probe = probeRef.current;
    const measure = measureRef.current;
    if (!probe || !measure) return;

    // The preview may be scaled down with a CSS transform; undo that so the
    // numbers below are always in the page's own (unscaled) pixels.
    const page = probe.parentElement;
    const scale = page.offsetHeight
      ? page.getBoundingClientRect().height / page.offsetHeight
      : 1;
    const style = getComputedStyle(probe);
    const available =
      probe.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const heights = Array.from(measure.children).map(
      (element) => element.getBoundingClientRect().height / (scale || 1)
    );

    const next = packPages(blocks, heights, available);
    setPagination((previous) =>
      previous.blocks === blocks && JSON.stringify(previous.pages) === JSON.stringify(next)
        ? previous
        : { blocks, pages: next }
    );
  }, [blocks, fontTick]);

  const total = pages.length || 1;

  return (
    <div
      className={s.root}
      ref={ref}
      data-quotation-root
      data-quotation-export={forExport ? 'true' : undefined}
    >
      {pages.map((indexes, pageIndex) => (
        <section
          key={pageIndex}
          className={`${s.page} ${screen ? s.screenPage : ''}`}
          data-quotation-page
        >
          <Header />
          <div className={s.body}>
            {indexes.map((index) => (
              <div className={s.block} key={blocks[index].key}>
                {blocks[index].node}
              </div>
            ))}
          </div>
          <footer className={s.footer}>
            <span className={s.pageNo}>
              Page {pageIndex + 1} of {total}
            </span>
            <span className={s.footerText}>{String(data.footerText || '').trim()}</span>
          </footer>
        </section>
      ))}

      <div className={s.hidden} aria-hidden="true">
        <div className={s.page}>
          <Header />
          <div className={s.body} ref={probeRef} />
          <footer className={s.footer}>
            <span className={s.pageNo}>Page 1 of 1</span>
            <span className={s.footerText}>{String(data.footerText || '').trim()}</span>
          </footer>
        </div>
        <div className={s.measure} ref={measureRef}>
          {blocks.map((block) => (
            <div className={s.block} key={block.key}>
              {block.node}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

export default QuotationDocument;
