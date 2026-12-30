import { useState, useCallback } from 'react';
import { amountToWords } from '../utils/amountInWords';
import { CURRENCIES, currencyName, round2 } from '../data/currencies';
import { authenticatedFetch } from '../lib/supabaseClient';
import { buildInitialInvoice, EMPTY_ITEM } from '../data/internationalInvoicePresets';
import { applyShippingAddressDefaults, setManualShippingField } from '../utils/invoiceShippingDefaults.mjs';
import {
  DEFAULT_VOL_DIVISOR,
  MAX_BOXES,
  boxTotalFields,
  emptyBox,
  removeBoxAt,
} from '../utils/shipmentBoxes';
import {
  MODES,
  COURIER_PURPOSES,
  getMode,
  isAutoNote,
  buildItemDetails,
} from '../data/invoiceModes';

const calculateTotal = (items) =>
  round2(items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0));

const EMPTY_TOTAL_FIELDS = {
  totalPackages: '',
  netWeight: '',
  grossWeight: '',
  dimensionalWeight: '',
};

/** Re-derives packages and weights from the boxes. No boxes = manual fields stay as typed. */
const withBoxTotals = (data) => {
  const fields = boxTotalFields(data.boxes, data.volDivisor || DEFAULT_VOL_DIVISOR);
  return fields ? { ...data, ...fields } : data;
};

/** Pure helper: switch an invoice object to a mode, keeping anything the user typed. */
const withMode = (data, modeId) => {
  const mode = getMode(modeId);
  const next = {
    ...data,
    mode: mode.id,
    modeDetails: { ...mode.detailDefaults, ...(data.modeDetails || {}) },
    items: (data.items || []).map((it) => ({
      ...it,
      details: buildItemDetails(it, mode.id),
    })),
  };

  if (isAutoNote(data.shipmentNotes)) {
    const purpose = next.modeDetails.purpose;
    next.shipmentNotes =
      mode.id === 'courier' && COURIER_PURPOSES[purpose]
        ? COURIER_PURPOSES[purpose].note
        : mode.defaults.shipmentNotes;
  }
  return next;
};

export const useInternationalInvoice = (initialData = null) => {
  const [invoiceData, setInvoiceData] = useState(() =>
    initialData
      ? { mode: 'courier', modeDetails: {}, ...initialData }
      : withMode(buildInitialInvoice(), 'courier')
  );
  const [savedInvoices, setSavedInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const saveInvoice = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/international-invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invoiceData),
      });
      const savedData = await response.json();
      if (!response.ok) {
        throw new Error(savedData.error || 'Failed to save invoice');
      }
      setSavedInvoices((prev) => [savedData, ...prev]);
      return savedData;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [invoiceData]);

  const updateInvoiceData = useCallback((updates) => {
    setInvoiceData((prev) => ({ ...prev, ...updates }));
  }, []);

  const updateConsignorDetails = useCallback((updates) => {
    setInvoiceData((prev) => applyShippingAddressDefaults({
      ...prev,
      consignorDetails: { ...prev.consignorDetails, ...updates },
    }));
  }, []);

  const updateConsigneeDetails = useCallback((updates) => {
    setInvoiceData((prev) => applyShippingAddressDefaults({
      ...prev,
      consigneeDetails: { ...prev.consigneeDetails, ...updates },
    }));
  }, []);

  const updateShippingField = useCallback((key, value) => {
    setInvoiceData((prev) => setManualShippingField(prev, key, value));
  }, []);

  /** Pick a mode: fills sensible defaults without overwriting what was typed. */
  const applyMode = useCallback((modeId) => {
    if (!MODES[modeId]) return;
    setInvoiceData((prev) => withMode(prev, modeId));
  }, []);

  /** Edit mode-specific fields (purpose, patient name, battery, incoterms...). */
  const updateModeDetails = useCallback((updates) => {
    setInvoiceData((prev) => {
      const next = {
        ...prev,
        modeDetails: { ...(prev.modeDetails || {}), ...updates },
      };
      // courier purpose drives the invoice note, unless the user edited it
      if (
        prev.mode === 'courier' &&
        updates.purpose &&
        COURIER_PURPOSES[updates.purpose] &&
        isAutoNote(prev.shipmentNotes)
      ) {
        next.shipmentNotes = COURIER_PURPOSES[updates.purpose].note;
      }
      return next;
    });
  }, []);

  /** Boxes: the single source for package count, weights and dimensions. */
  const addBox = useCallback((template = null) => {
    setInvoiceData((prev) => {
      const boxes = prev.boxes || [];
      if (boxes.length >= MAX_BOXES) return prev;
      const box = { ...emptyBox(boxes.length + 1), ...(template || {}) };
      box.no = String(boxes.length + 1);
      return withBoxTotals({ ...prev, boxes: [...boxes, box] });
    });
  }, []);

  const updateBox = useCallback((index, updates) => {
    setInvoiceData((prev) => {
      const boxes = [...(prev.boxes || [])];
      if (!boxes[index]) return prev;
      boxes[index] = { ...boxes[index], ...updates, no: boxes[index].no };
      return withBoxTotals({ ...prev, boxes });
    });
  }, []);

  const removeBox = useCallback((index) => {
    setInvoiceData((prev) => {
      const current = prev.boxes || [];
      if (!current[index]) return prev;
      const { boxes, items } = removeBoxAt(current, prev.items || [], index);
      // last box gone: clear the derived figures instead of leaving stale numbers behind
      return boxes.length
        ? withBoxTotals({ ...prev, boxes, items })
        : { ...prev, boxes, items, ...EMPTY_TOTAL_FIELDS };
    });
  }, []);

  const setVolDivisor = useCallback((divisor) => {
    setInvoiceData((prev) => withBoxTotals({ ...prev, volDivisor: Number(divisor) || DEFAULT_VOL_DIVISOR }));
  }, []);

  const addItem = useCallback((product = null) => {
    setInvoiceData((prev) => {
      const template = product && typeof product === 'object' ? product : {};
      const item = { ...EMPTY_ITEM, ...template };
      item.details = buildItemDetails(item, prev.mode);
      const items = [...prev.items];
      // Use the initial untouched row when adding a catalogue product.
      const first = items[0];
      const blank = items.length === 1 && first && Object.entries(first).every(([key, value]) =>
        key === 'details' || value === '' || value == null || value === EMPTY_ITEM[key]
      );
      if (product && blank) items[0] = item;
      else items.push(item);
      return { ...prev, items, totalAmount: calculateTotal(items) };
    });
  }, []);

  const removeItem = useCallback((index) => {
    setInvoiceData((prev) => {
      const items = prev.items.filter((_, i) => i !== index);
      return { ...prev, items, totalAmount: calculateTotal(items) };
    });
  }, []);

  const updateItem = useCallback((index, updates) => {
    setInvoiceData((prev) => {
      const items = [...prev.items];
      items[index] = { ...items[index], ...updates };

      if (updates.quantity !== undefined || updates.ratePerPiece !== undefined) {
        items[index].amount = round2(
          (Number(items[index].quantity) || 0) * (Number(items[index].ratePerPiece) || 0)
        );
      }

      items[index].details = buildItemDetails(items[index], prev.mode);

      return { ...prev, items, totalAmount: calculateTotal(items) };
    });
  }, []);

  // keeps the current mode after a reset
  const resetForm = useCallback(() => {
    setInvoiceData((prev) => withMode(buildInitialInvoice(), prev.mode || 'courier'));
  }, []);

  const getTotalAmount = useCallback(
    () => calculateTotal(invoiceData.items),
    [invoiceData.items]
  );

  const getAmountInWords = useCallback(
    (amount) => {
      const code = invoiceData.currencyCode || '';
      return amountToWords(amount, {
        code,
        name: invoiceData.currencyName || currencyName(code),
        minor: CURRENCIES[code]?.minor || '',
      });
    },
    [invoiceData.currencyCode, invoiceData.currencyName]
  );

  return {
    invoiceData,
    savedInvoices,
    loading,
    error,
    updateInvoiceData,
    updateConsignorDetails,
    updateConsigneeDetails,
    updateShippingField,
    applyMode,
    updateModeDetails,
    addBox,
    updateBox,
    removeBox,
    setVolDivisor,
    addItem,
    removeItem,
    updateItem,
    saveInvoice,
    resetForm,
    getTotalAmount,
    getAmountInWords,
  };
};
