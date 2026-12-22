import React, { useEffect, useRef } from 'react';
import styles from '../styles/invoiceWorkspace.module.css';

export function DocumentWizardSteps({ steps, activeStep, onStepChange, label, disabled = false }) {
  const navRef = useRef(null);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || !window.matchMedia('(max-width: 767px)').matches) return;
    const current = nav.children[activeStep];
    if (!current) return;
    const offset = current.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollTo({ left: nav.scrollLeft + offset - 8, behavior: 'auto' });
  }, [activeStep]);

  return (
    <nav ref={navRef} className={styles.wizardNav} aria-label={label} style={{ '--step-count': steps.length }}>
      {steps.map((item, index) => (
        <button
          key={item.key}
          type="button"
          className={index === activeStep ? styles.wizardCurrent : styles.wizardStep}
          aria-current={index === activeStep ? 'step' : undefined}
          disabled={disabled || item.disabled}
          onClick={() => onStepChange(index)}
        >
          <span>{String(index + 1).padStart(2, '0')}</span>
          {item.label}
        </button>
      ))}
    </nav>
  );
}

export function DocumentSectionHeader({ number, title, description }) {
  return (
    <div className={styles.cardHeader}>
      <span className={styles.sectionNumber} aria-hidden="true">{number}</span>
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}
