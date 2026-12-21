import React from 'react';
import s from "../../styles/invoiceWorkspace.module.css";
import { DocumentSectionHeader } from "../DocumentFormUI";

export const InputField = ({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder,
  wide = false,
  multiline = false,
  hint,
  ...inputProps
}) => {
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className={`${s.field} ${wide ? s.fullWidth : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span className={s.required}> *</span>}
      </label>

      {multiline ? (
        <textarea
          {...inputProps}
          id={id}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
          aria-describedby={hintId}
          rows={inputProps.rows || 3}
        />
      ) : (
        <input
          {...inputProps}
          id={id}
          type={type}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
          aria-describedby={hintId}
        />
      )}

      {hint && (
        <span id={hintId} className={s.fieldHint}>
          {hint}
        </span>
      )}
    </div>
  );
};

/* =========================================================
   NUMBERED SECTION
   ========================================================= */

export const FormSection = ({
  id,
  number,
  activeStep,
  title,
  description,
  children,
}) => (
  <section
    id={id}
    className={`${s.card} ${id === 'invoice-details' ? s.invoiceDetailsCard : ''}`}
    data-invoice-step={Number(number) - 1}
    hidden={activeStep !== Number(number) - 1}
  >
    <DocumentSectionHeader number={number} title={title} description={description} />

    <div className={s.cardBody}>{children}</div>
  </section>
);
