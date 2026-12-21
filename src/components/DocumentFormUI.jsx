import React from 'react';
import styles from '../styles/invoiceWorkspace.module.css';

export function DocumentWizardSteps({ steps, activeStep, onStepChange, label, disabled = false }) {
  return (
    <nav className={styles.wizardNav} aria-label={label} style={{ '--step-count': steps.length }}>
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
