import { useState, useCallback, useRef } from 'react';
import { convertAmountToWords } from '../utils/amountInWords';
import { authenticatedFetch } from '../lib/supabaseClient';

const serializeChallan = (data) => {
  const { id, createdAt, updatedAt, ...editableData } = data || {};
  return JSON.stringify(editableData);
};

export const useChallan = (initialData = null) => {
  const [challanData, setChallanData] = useState(
    initialData || {
      challanNo: '',
      date: new Date().toISOString().split('T')[0],
      senderId: null,
      senderDetails: {
        company: '',
        careOf: '',
        address: '',
        area: '',
        city: '',
        pin: '',
        state: '',
        contactNo: '',
        email: '',
      },
      receiverDetails: {
        clientId: null,
        name: '',
        contactPerson: '',
        address: '',
        city: '',
        state: '',
        pin: '',
        contactNo: '',
        email: '',
      },
      items: [
        {
          sNo: 1,
          description: '',
          quantity: 1,
          price: 0,
        },
      ],
    }
  );

  const [savedChallans, setSavedChallans] = useState([]);
  // Once a challan has been saved, every later save must UPDATE it instead of creating a copy.
  const [savedId, setSavedId] = useState(initialData?.id ?? null);
  const savedIdRef = useRef(initialData?.id ?? null);
  const savedSnapshotRef = useRef(
    initialData?.id ? serializeChallan(initialData) : null
  );
  const savingRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const calculateTotal = useCallback((items) => {
    return items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  }, []);

  const saveChallan = useCallback(async () => {
    // Ignore a second click while a save is still running (prevents double-create).
    if (savingRef.current) return null;
    savingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const existingId = savedIdRef.current;
      const response = await authenticatedFetch(
        existingId ? `/api/challans/${existingId}` : '/api/challans',
        {
          method: existingId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(challanData),
        }
      );

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to save challan');

      savedIdRef.current = result.id;
      setSavedId(result.id);
      const numberedData = { ...challanData, challanNo: result.challanNo };
      setChallanData((previous) => ({ ...previous, challanNo: result.challanNo }));
      savedSnapshotRef.current = serializeChallan(numberedData);
      setSavedChallans((prev) => [result, ...prev.filter((item) => item.id !== result.id)]);
      return { ...result, wasUpdate: Boolean(existingId) };
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  }, [challanData]);

  const updateChallanData = useCallback((updates) => {
    setChallanData((prev) => ({
      ...prev,
      ...updates,
    }));
  }, []);

  const updateSenderDetails = useCallback((updates) => {
    setChallanData((prev) => ({
      ...prev,
      senderDetails: {
        ...prev.senderDetails,
        ...updates,
      },
    }));
  }, []);

  const updateReceiverDetails = useCallback((updates) => {
    setChallanData((prev) => ({
      ...prev,
      receiverDetails: {
        ...prev.receiverDetails,
        ...updates,
      },
    }));
  }, []);

  const addItem = useCallback(() => {
    setChallanData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          sNo: prev.items.length + 1,
          description: '',
          quantity: 1,
          price: 0,
        },
      ],
    }));
  }, []);

  const removeItem = useCallback((index) => {
    setChallanData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  }, []);

  const updateItem = useCallback((index, updates) => {
    setChallanData((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === index ? { ...item, ...updates } : item
      ),
    }));
  }, []);

  const blankChallan = () => ({
    challanNo: '',
    date: new Date().toISOString().split('T')[0],
    senderId: null,
    senderDetails: {
      company: '', careOf: '', address: '', area: '', city: '', pin: '',
      state: '', contactNo: '', email: '',
    },
    receiverDetails: {
      clientId: null, name: '', contactPerson: '', address: '', city: '',
      state: '', pin: '', contactNo: '', email: '',
    },
    items: [{ sNo: 1, description: '', quantity: 1, price: 0 }],
  });

  // Editing: Reset goes back to the challan as loaded. Creating: start a brand-new challan.
  const resetForm = useCallback(() => {
    if (initialData?.id) {
      setChallanData(initialData);
      return;
    }
    savedIdRef.current = null;
    savedSnapshotRef.current = null;
    setSavedId(null);
    setChallanData(blankChallan());
  }, [initialData]);

  const getAmountInWords = useCallback(() => {
    const total = calculateTotal(challanData.items);
    return convertAmountToWords(Math.round(total));
  }, [challanData.items, calculateTotal]);

  const getTotalAmount = useCallback(() => {
    return calculateTotal(challanData.items);
  }, [challanData.items, calculateTotal]);
  const hasUnsavedChanges = Boolean(
    savedId && savedSnapshotRef.current !== serializeChallan(challanData)
  );

  return {
    challanData,
    savedId,
    hasUnsavedChanges,
    savedChallans,
    loading,
    error,
    setChallanData,
    updateChallanData,
    updateSenderDetails,
    updateReceiverDetails,
    addItem,
    removeItem,
    updateItem,
    saveChallan,
    resetForm,
    calculateTotal,
    getAmountInWords,
    getTotalAmount,
  };
};
