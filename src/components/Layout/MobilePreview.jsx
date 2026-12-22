import React, { useId, useState } from 'react';
import styles from '../../styles/mobilePreview.module.css';

export default function MobilePreview({ children }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <div>
      <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((value) => !value)}>
        {expanded ? 'Hide preview' : 'Show preview'}
      </button>
      <div id={id} className={expanded ? styles.expanded : styles.collapsed}>{children}</div>
    </div>
  );
}
