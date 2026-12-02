import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';

import MainLayout from '../components/Layout/MainLayout';
import { authenticatedFetch } from '../lib/supabaseClient';
import {
  calculateCashBookingPrice,
  DOCUMENT_FIRST_SLAB_KG,
  DOCUMENT_LATER_SLAB_KG,
  getCargoWeightBands,
  getDocumentWeightBands,
} from '../lib/cashBookingRateCard.mjs';
import styles from '../styles/cashRateCard.module.css';

const ZONES = [
  { key: 'local', label: 'Local' },
  { key: 'regional', label: 'Regional' },
  { key: 'zonal', label: 'Zonal' },
  { key: 'metro', label: 'Metro' },
  { key: 'roi', label: 'Rest of India' },
];

const SERVICES = [
  {
    key: 'standard',
    label: 'Standard document',
    kind: 'slab',
  },
  {
    key: 'express',
    label: 'Express document',
    kind: 'slab',
  },
  {
    key: 'surface',
    label: 'Surface cargo',
    kind: 'perKg',
    stepField: 'surfaceMinKg',
    stepLabel: 'Minimum chargeable weight (kg)',
  },
  {
    key: 'air',
    label: 'Air cargo',
    kind: 'perKg',
    stepField: 'airMinKg',
    stepLabel: 'Minimum chargeable weight (kg)',
  },
];

function createEmptyCard() {
  const rates = {};

  SERVICES.forEach((service) => {
    rates[service.key] = {};
    ZONES.forEach((zone) => {
      rates[service.key][zone.key] = {
        first: '',
        second: '',
        extra: '',
      };
    });
  });

  return {
    schemaVersion: 3,
    title: 'Cash Booking Rate Card',
    zoneLabels: Object.fromEntries(
      ZONES.map((zone) => [zone.key, zone.label])
    ),
    businessName: '',
    phone: '',
    origin: '',
    effectiveDate: '',
    documentTableMaxKg: '3',
    cargoTableMaxKg: '25',
    fuelSurchargePct: '0',
    minCharge: '',
    taxNote: 'Taxes and other applicable charges: confirm at booking.',
    standardSlabKg: String(DOCUMENT_FIRST_SLAB_KG),
    expressSlabKg: String(DOCUMENT_FIRST_SLAB_KG),
    surfaceMinKg: '',
    airMinKg: '',
    rates,
  };
}

function normalizeCard(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The saved rate card has an invalid format.');
  }

  const defaults = createEmptyCard();
  const card = { ...defaults };

  [
    'title',
    'businessName',
    'phone',
    'origin',
    'effectiveDate',
    'documentTableMaxKg',
    'cargoTableMaxKg',
    'fuelSurchargePct',
    'minCharge',
    'taxNote',
    'standardSlabKg',
    'expressSlabKg',
    'surfaceMinKg',
    'airMinKg',
  ].forEach((field) => {
    if (value[field] !== undefined && value[field] !== null) {
      card[field] = String(value[field]);
    }
  });
  card.standardSlabKg = String(DOCUMENT_FIRST_SLAB_KG);
  card.expressSlabKg = String(DOCUMENT_FIRST_SLAB_KG);
  if (value.documentTableMaxKg !== undefined && value.documentTableMaxKg !== null) {
    card.documentTableMaxKg = String(value.documentTableMaxKg);
  }
  if (value.cargoTableMaxKg !== undefined && value.cargoTableMaxKg !== null) {
    card.cargoTableMaxKg = String(value.cargoTableMaxKg);
  } else if (value.rateTableMaxKg !== undefined && value.rateTableMaxKg !== null) {
    card.cargoTableMaxKg = String(value.rateTableMaxKg);
  }

  ZONES.forEach((zone) => {
    const savedLabel = value.zoneLabels?.[zone.key];
    card.zoneLabels[zone.key] =
      typeof savedLabel === 'string' && savedLabel.trim()
        ? savedLabel.trim().slice(0, 50)
        : zone.label;
  });

  SERVICES.forEach((service) => {
    ZONES.forEach((zone) => {
      const savedRate = value.rates?.[service.key]?.[zone.key] || {};
      const first =
        savedRate.first === undefined ? '' : String(savedRate.first);
      const extra =
        savedRate.extra === undefined ? '' : String(savedRate.extra);
      let second = '';

      if (Number(value.schemaVersion) >= 2) {
        second =
          savedRate.second === undefined ? '' : String(savedRate.second);
      } else if (
        first !== '' &&
        Number.isFinite(Number(first)) &&
        extra !== '' &&
        Number.isFinite(Number(extra))
      ) {
        second = String(
          Math.round((Number(first) + Number(extra)) * 100) / 100
        );
      }

      card.rates[service.key][zone.key] = {
        first,
        second,
        extra,
      };
    });
  });

  return card;
}

const hasNumber = (value) =>
  value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;

const formatMoney = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

function getWeightBandLabel(bands, index) {
  const upper = formatWeight(bands[index]);
  if (index === 0) return `Up to ${upper} kg`;
  return `>${formatWeight(bands[index - 1])} to ${upper} kg`;
}

function validateCard(card) {
  const fuelPct = Number(card.fuelSurchargePct);
  if (!hasNumber(card.fuelSurchargePct) || fuelPct > 100) {
    return 'Fuel surcharge must be between 0 and 100%.';
  }

  if (card.minCharge !== '' && !hasNumber(card.minCharge)) {
    return 'Minimum consignment charge must be zero or more.';
  }

  const documentTableMax = Number(card.documentTableMaxKg);
  const cargoTableMax = Number(card.cargoTableMaxKg);
  if (
    !hasNumber(card.documentTableMaxKg) ||
    documentTableMax < DOCUMENT_FIRST_SLAB_KG ||
    documentTableMax > 20
  ) {
    return `Document table limit must be at least ${DOCUMENT_FIRST_SLAB_KG} kg and no more than 20 kg.`;
  }

  if (
    !hasNumber(card.cargoTableMaxKg) ||
    cargoTableMax < 1 ||
    cargoTableMax > 100
  ) {
    return 'Cargo table limit must be at least 1 kg and no more than 100 kg.';
  }

  for (const service of SERVICES) {
    const hasServiceRate = ZONES.some((zone) => {
      const rate = card.rates[service.key][zone.key];
      return (
        rate.first !== '' ||
        rate.second !== '' ||
        rate.extra !== ''
      );
    });

    if (!hasServiceRate) continue;

    if (service.kind === 'perKg') {
      const minimumKg = Number(card[service.stepField]);

      if (
        !Number.isFinite(minimumKg) ||
        minimumKg < 0 ||
        minimumKg > 10000
      ) {
        return `${service.label}: enter a valid ${service.stepLabel.toLowerCase()}.`;
      }
    }

    for (const zone of ZONES) {
      const rate = card.rates[service.key][zone.key];
      const values =
        service.kind === 'slab'
          ? [rate.first, rate.second, rate.extra]
          : [rate.extra];

      if (
        values.some(
          (value) =>
            value !== '' &&
            (!hasNumber(value) || Number(value) > 1000000)
        )
      ) {
        return `${service.label}, ${zone.label}: rates must be between 0 and 1,000,000.`;
      }

      if (service.kind === 'slab' && rate.second !== '' && rate.first === '') {
        return `${service.label}, ${zone.label}: enter the first-band rate before the second-band rate.`;
      }

      if (service.kind === 'slab' && rate.extra !== '' && rate.second === '') {
        return `${service.label}, ${zone.label}: enter the second-band rate before the later-slab rate.`;
      }
    }
  }

  return '';
}

function formatWeight(value) {
  const weight = Number(value);
  return Number.isFinite(weight) ? String(Number(weight.toFixed(3))) : '—';
}

function showDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function RateInput({ value, label, onChange }) {
  return (
    <input
      type="number"
      min="0"
      step="0.01"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      placeholder="0.00"
    />
  );
}

export default function CashRateCardPage() {
  const [card, setCard] = useState(createEmptyCard);
  const [saved, setSaved] = useState(false);
  const [loadComplete, setLoadComplete] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [example, setExample] = useState({
    service: 'standard',
    zone: 'local',
    weight: '1.2',
  });

  useEffect(() => {
    let active = true;

    authenticatedFetch('/api/cash/rate-card')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || 'Unable to load the saved rate card.');
        }
        return result;
      })
      .then((result) => {
        if (!active) return;
        if (result.card) {
          setCard(normalizeCard(result.card));
          setSaved(true);
        }
      })
      .catch((loadError) => {
        if (!active) return;
        console.error('Unable to load the cash booking rate card:', loadError);
        setError(
          'The saved rate card could not be loaded. Your current edits are not affected.'
        );
      })
      .finally(() => {
        if (active) setLoadComplete(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const updateField = (field, value) => {
    setCard((current) => ({ ...current, [field]: value }));
    setSaved(false);
    setNotice('');
  };

  const updateZoneLabel = (zoneKey, value) => {
    setCard((current) => ({
      ...current,
      zoneLabels: { ...current.zoneLabels, [zoneKey]: value },
    }));
    setSaved(false);
    setNotice('');
  };

  const updateRate = (serviceKey, zoneKey, field, value) => {
    setCard((current) => ({
      ...current,
      rates: {
        ...current.rates,
        [serviceKey]: {
          ...current.rates[serviceKey],
          [zoneKey]: {
            ...current.rates[serviceKey][zoneKey],
            [field]: value,
          },
        },
      },
    }));
    setSaved(false);
    setNotice('');
  };

  const exampleService = SERVICES.find(
    (service) => service.key === example.service
  );
  const displayZones = ZONES.map((zone) => ({
    ...zone,
    label: card.zoneLabels[zone.key] || zone.label,
  }));
  const calculation = useMemo(
    () =>
      calculateCashBookingPrice(card, exampleService, example.zone, example.weight),
    [card, exampleService, example.zone, example.weight]
  );

  const saveCard = async () => {
    setError('');
    setNotice('');

    const validationError = validateCard(card);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      const response = await authenticatedFetch('/api/cash/rate-card', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Unable to save the rate card.');
      }

      setCard(normalizeCard(result.card));
      setSaved(true);
      setNotice('Rate card saved to Supabase.');
    } catch (saveError) {
      console.error('Unable to save the cash booking rate card:', saveError);
      setError(saveError.message || 'Unable to save this rate card to Supabase.');
    }
  };

  const printCard = () => {
    setError('');
    const validationError = validateCard(card);
    if (validationError) {
      setError(validationError);
      return;
    }
    window.print();
  };

  return (
    <MainLayout>
      <Head>
        <title>Cash booking rate card — easyOp</title>
        <meta
          name="description"
          content="Set, save and print your cash booking rate card."
        />
      </Head>

      <div className={styles.page}>
        <header className={`${styles.header} ${styles.noPrint}`}>
          <div className={styles.eyebrow}>CASH BOOKINGS</div>
          <h1>Cash booking rate card</h1>
          <p>
            Set your walk-in customer rates, save them on this browser, and
            print a customer-ready rate card. Staff can use the examples below
            as a calculation guide.
          </p>
        </header>

        {error && (
          <div className={`${styles.message} ${styles.error} ${styles.noPrint}`} role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className={`${styles.message} ${styles.success} ${styles.noPrint}`} role="status">
            {notice}
          </div>
        )}

        <section className={`${styles.editor} ${styles.noPrint}`} aria-labelledby="card-details-heading">
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.step}>01</span>
              <h2 id="card-details-heading">Card details</h2>
            </div>
            <p>These details appear on the printed card.</p>
          </div>

          <div className={styles.fields}>
            <label className={styles.field}>
              Card heading
              <input
                type="text"
                maxLength="100"
                value={card.title}
                onChange={(event) => updateField('title', event.target.value)}
                placeholder="Cash Booking Rate Card"
              />
            </label>
            <label className={styles.field}>
              Business / branch name
              <input
                type="text"
                maxLength="120"
                value={card.businessName}
                onChange={(event) => updateField('businessName', event.target.value)}
                placeholder="Your business name"
              />
            </label>
            <label className={styles.field}>
              Phone
              <input
                type="tel"
                maxLength="30"
                value={card.phone}
                onChange={(event) => updateField('phone', event.target.value)}
                placeholder="Contact number"
              />
            </label>
            <label className={styles.field}>
              Booking origin / branch
              <input
                type="text"
                maxLength="100"
                value={card.origin}
                onChange={(event) => updateField('origin', event.target.value)}
                placeholder="City or branch"
              />
            </label>
            <label className={styles.field}>
              Effective from
              <input
                type="date"
                value={card.effectiveDate}
                onChange={(event) => updateField('effectiveDate', event.target.value)}
              />
            </label>
            <label className={styles.field}>
              Print document prices through (kg)
              <input
                type="number"
                min={DOCUMENT_FIRST_SLAB_KG}
                max="20"
                step={DOCUMENT_LATER_SLAB_KG}
                value={card.documentTableMaxKg}
                onChange={(event) =>
                  updateField('documentTableMaxKg', event.target.value)
                }
              />
            </label>
            <label className={styles.field}>
              Print cargo prices through (kg)
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={card.cargoTableMaxKg}
                onChange={(event) =>
                  updateField('cargoTableMaxKg', event.target.value)
                }
              />
            </label>
          </div>
        </section>

        <section className={`${styles.editor} ${styles.noPrint}`} aria-labelledby="pricing-heading">
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.step}>02</span>
              <h2 id="pricing-heading">Enter your rates</h2>
            </div>
            <p>
              Amounts are in INR. For documents, each band is the full price up
              to that weight—not an amount added to the previous band. Leave a
              location blank if you need to quote it separately.
            </p>
          </div>

          <div className={styles.locationSetup}>
            <h3>Destination / location columns</h3>
            <p>
              Rename a column to a destination such as Hyderabad. The prices
              entered for that column will appear under this name on the printout.
            </p>
            <div className={styles.fields}>
              {displayZones.map((zone) => (
                <label className={styles.field} key={zone.key}>
                  {zone.label === ZONES.find((item) => item.key === zone.key)?.label
                    ? `${zone.label} column`
                    : `Column name (${ZONES.find((item) => item.key === zone.key)?.label})`}
                  <input
                    type="text"
                    maxLength="50"
                    value={card.zoneLabels[zone.key]}
                    onChange={(event) =>
                      updateZoneLabel(zone.key, event.target.value)
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          {SERVICES.map((service) => (
            <div className={styles.serviceEditor} key={service.key}>
              <div className={styles.serviceHeading}>
                <h3>{service.label}</h3>
                {service.kind === 'slab' ? (
                  <span className={styles.compactField}>
                    First band: {formatWeight(DOCUMENT_FIRST_SLAB_KG)} kg;
                    second: {formatWeight(DOCUMENT_FIRST_SLAB_KG * 2)} kg;
                    then {formatWeight(DOCUMENT_LATER_SLAB_KG)} kg increments
                  </span>
                ) : (
                  <label className={styles.compactField}>
                    {service.stepLabel}
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={card[service.stepField]}
                      onChange={(event) =>
                        updateField(service.stepField, event.target.value)
                      }
                      aria-label={`${service.label} ${service.stepLabel.toLowerCase()}`}
                    />
                  </label>
                )}
              </div>
              <div className={styles.tableScroll}>
                <table className={styles.editTable}>
                  <thead>
                    <tr>
                      <th scope="col">Destination zone</th>
                      {service.kind === 'slab' ? (
                        <>
                          <th scope="col">
                            Up to {formatWeight(DOCUMENT_FIRST_SLAB_KG)} kg (₹)
                          </th>
                          <th scope="col">
                            Up to {formatWeight(DOCUMENT_FIRST_SLAB_KG * 2)} kg (₹)
                          </th>
                          <th scope="col">
                            Each later {formatWeight(DOCUMENT_LATER_SLAB_KG)} kg (₹)
                          </th>
                        </>
                      ) : (
                        <th scope="col">Rate per kg (₹)</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {displayZones.map((zone) => {
                      const rate = card.rates[service.key][zone.key];

                      return (
                        <tr key={zone.key}>
                          <th scope="row">{zone.label}</th>
                          {service.kind === 'slab' && (
                            <td>
                              <RateInput
                                value={rate.first}
                                label={`${service.label}, ${zone.label}, rate up to ${formatWeight(
                                  DOCUMENT_FIRST_SLAB_KG
                                )} kilograms`}
                                onChange={(value) =>
                                  updateRate(service.key, zone.key, 'first', value)
                                }
                              />
                            </td>
                          )}
                          {service.kind === 'slab' && (
                            <td>
                              <RateInput
                                value={rate.second}
                                label={`${service.label}, ${zone.label}, rate up to ${formatWeight(
                                  DOCUMENT_FIRST_SLAB_KG * 2
                                )} kilograms`}
                                onChange={(value) =>
                                  updateRate(service.key, zone.key, 'second', value)
                                }
                              />
                            </td>
                          )}
                          <td>
                            <RateInput
                              value={rate.extra}
                              label={`${service.label}, ${zone.label}, ${
                                service.kind === 'slab'
                                  ? 'each later slab rate'
                                  : 'rate per kg'
                              }`}
                              onChange={(value) =>
                                updateRate(service.key, zone.key, 'extra', value)
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>

        <section className={`${styles.editor} ${styles.noPrint}`} aria-labelledby="charges-heading">
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.step}>03</span>
              <h2 id="charges-heading">Additional charges and notes</h2>
            </div>
            <p>These are shown on the card and used in the example calculator.</p>
          </div>
          <div className={styles.fields}>
            <label className={styles.field}>
              Fuel surcharge (% of freight)
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={card.fuelSurchargePct}
                onChange={(event) =>
                  updateField('fuelSurchargePct', event.target.value)
                }
              />
            </label>
            <label className={styles.field}>
              Minimum consignment charge (₹, optional)
              <input
                type="number"
                min="0"
                step="0.01"
                value={card.minCharge}
                onChange={(event) => updateField('minCharge', event.target.value)}
                placeholder="No minimum"
              />
            </label>
            <label className={`${styles.field} ${styles.fullWidth}`}>
              Tax and other charges note
              <textarea
                rows="2"
                maxLength="300"
                value={card.taxNote}
                onChange={(event) => updateField('taxNote', event.target.value)}
                placeholder="Explain whether taxes or other charges are additional."
              />
            </label>
          </div>
        </section>

        <section className={`${styles.editor} ${styles.noPrint}`} aria-labelledby="calculator-heading">
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.step}>04</span>
              <h2 id="calculator-heading">Staff: try a booking</h2>
            </div>
            <p>Uses the rates entered above. This is a working estimate before tax.</p>
          </div>
          <div className={styles.calculator}>
            <label className={styles.field}>
              Service
              <select
                value={example.service}
                onChange={(event) =>
                  setExample((current) => ({
                    ...current,
                    service: event.target.value,
                  }))
                }
              >
                {SERVICES.map((service) => (
                  <option value={service.key} key={service.key}>
                    {service.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Destination zone
              <select
                value={example.zone}
                onChange={(event) =>
                  setExample((current) => ({ ...current, zone: event.target.value }))
                }
              >
                {displayZones.map((zone) => (
                  <option value={zone.key} key={zone.key}>
                    {zone.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Actual weight (kg)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={example.weight}
                onChange={(event) =>
                  setExample((current) => ({ ...current, weight: event.target.value }))
                }
              />
            </label>
            <div className={styles.calculation} aria-live="polite">
              {calculation ? (
                <>
                  <span>
                    Chargeable weight: <strong>{calculation.chargeableWeight} kg</strong>
                  </span>
                  <span>
                    Freight: <strong>{formatMoney(calculation.freight)}</strong>
                  </span>
                  <span>
                    Fuel surcharge: <strong>{formatMoney(calculation.fuel)}</strong>
                  </span>
                  <span className={styles.calculationTotal}>
                    Total before tax: <strong>{formatMoney(calculation.beforeTax)}</strong>
                  </span>
                </>
              ) : (
                <p>Enter a rate and valid weight to see the calculation.</p>
              )}
            </div>
          </div>

          <div className={styles.examples}>
            <h3>Worked examples</h3>
            <p className={styles.exampleNotice}>
              Illustration only — these example amounts are not your saved tariff.
            </p>
            <article>
              <h4>Document: use the price for the highest weight band reached</h4>
              <p>
                Example local rates: up to 0.25 kg ₹60; above 0.25 kg and up to
                0.5 kg ₹80; each later 0.5 kg ₹25. A 0.62 kg parcel rounds up
                to 1 kg, so freight = ₹80 + ₹25 = <strong>₹105</strong>. At
                10% fuel surcharge, add ₹10.50; total is ₹115.50 before tax.
                A 1.1 kg parcel rounds up to 1.5 kg.
              </p>
            </article>
            <article>
              <h4>Cargo: round weight up, then apply minimum</h4>
              <p>
                Example rate: ₹30/kg with a 10 kg minimum. A 10.1 kg parcel rounds
                up to 11 kg. Chargeable weight = max(11, 10) = 11 kg. Freight =
                11 × ₹30 = <strong>₹330</strong>, before any applicable extras
                and tax.
              </p>
            </article>
          </div>
        </section>

        <section className={styles.printCard} aria-labelledby="print-card-title">
          <div className={styles.printHeader}>
            <div className={styles.printBrand}>
              <span className={styles.printEyebrow}>CUSTOMER RATE GUIDE</span>
              <h2 id="print-card-title">{card.title || 'Cash Booking Rate Card'}</h2>
              {card.businessName && <p className={styles.businessName}>{card.businessName}</p>}
              <div className={styles.contactLine}>
                {card.origin && <span>Branch: {card.origin}</span>}
                {card.phone && <span>Phone: {card.phone}</span>}
                {card.effectiveDate && (
                  <span>Effective from: {showDate(card.effectiveDate)}</span>
                )}
              </div>
            </div>
            <div className={styles.printStamp}>CASH BOOKINGS</div>
          </div>

          <div className={styles.printIntro}>
            Document and cargo tables show the freight price for each
            chargeable weight and destination. The configured fuel surcharge
            and applicable taxes are shown separately below.
          </div>

          <div className={styles.printTables}>
            {SERVICES.filter((service) => service.kind === 'slab').map(
              (service) => {
                const weightBands = getDocumentWeightBands(card, service);

                return (
                  <section
                    className={styles.printRateSection}
                    key={service.key}
                    aria-label={`${service.label} weight rates`}
                  >
                    <h3>{service.label}</h3>
                    <div className={styles.tableScroll}>
                      <table className={styles.printTable}>
                        <thead>
                          <tr>
                            <th scope="col">Weight band</th>
                            {displayZones.map((zone) => (
                              <th scope="col" key={zone.key}>
                                {zone.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {weightBands.map((weight, index) => (
                            <tr key={weight}>
                              <th scope="row">
                                {getWeightBandLabel(weightBands, index)}
                              </th>
                              {displayZones.map((zone) => {
                                const price = calculateCashBookingPrice(
                                  card,
                                  service,
                                  zone.key,
                                  weight
                                );

                                return (
                                  <td key={zone.key}>
                                    {price
                                      ? formatMoney(price.freight)
                                      : 'Quote on request'}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                          {weightBands.length === 0 && (
                            <tr>
                              <td colSpan={displayZones.length + 1}>
                                Set a document table limit of at least 0.25 kg
                                to show weight rows.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              }
            )}

            {SERVICES.filter((service) => service.kind === 'perKg').map(
              (service) => {
                const weightBands = getCargoWeightBands(card, service);

                return (
                  <section
                    className={styles.printRateSection}
                    key={service.key}
                    aria-label={`${service.label} weight rates`}
                  >
                    <h3>{service.label}</h3>
                    <div className={styles.tableScroll}>
                      <table className={styles.printTable}>
                        <thead>
                          <tr>
                            <th scope="col">Actual weight</th>
                            {displayZones.map((zone) => (
                              <th scope="col" key={zone.key}>
                                {zone.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {weightBands.map((weight) => (
                            <tr key={weight}>
                              <th scope="row">
                                Up to {formatWeight(weight)} kg
                              </th>
                              {displayZones.map((zone) => {
                                const price = calculateCashBookingPrice(
                                  card,
                                  service,
                                  zone.key,
                                  weight
                                );

                                return (
                                  <td key={zone.key}>
                                    {price
                                      ? formatMoney(price.freight)
                                      : 'Quote on request'}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                          {weightBands.length === 0 && (
                            <tr>
                              <td colSpan={displayZones.length + 1}>
                                Set a valid weight table limit to show rows.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              }
            )}
          </div>

          <div className={styles.printTerms}>
            <div>
              <strong>Additional charges</strong>
              <span>
                Fuel surcharge: {Number(card.fuelSurchargePct) || 0}% of freight
                (additional)
                {hasNumber(card.minCharge) && Number(card.minCharge) > 0
                  ? ` · Minimum consignment charge: ${formatMoney(card.minCharge)}`
                  : ''}
              </span>
            </div>
            <div>
              <strong>Important</strong>
              <span>
                {card.taxNote || 'Taxes and other applicable charges: confirm at booking.'}
              </span>
            </div>
            <p>
              Final charges may depend on the verified weight, dimensions,
              destination zone and service availability.
            </p>
          </div>
        </section>

        <div className={`${styles.actions} ${styles.noPrint}`}>
          <button type="button" className={styles.primary} onClick={saveCard}>
            {saved ? 'Save changes' : 'Save rate card'}
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={printCard}
            disabled={!loadComplete}
          >
            Print / Save as PDF
          </button>
          <span className={styles.saveHint}>
            {saved
              ? 'Saved on this browser. Use Print / Save as PDF to keep or share a copy.'
              : 'Save stores this card on this browser only.'}
          </span>
        </div>
      </div>
    </MainLayout>
  );
}
