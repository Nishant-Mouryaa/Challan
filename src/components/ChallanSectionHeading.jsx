import React from 'react';
import styles from '../styles/challanSections.module.css';
import { DocumentSectionHeader } from './DocumentFormUI';

export default function ChallanSectionHeading({ number, title, description }) {
  return (
    <>
      <legend className={styles.legend}>{title}</legend>
      <DocumentSectionHeader number={number} title={title} description={description} />
    </>
  );
}
