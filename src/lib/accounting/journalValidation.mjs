/**
 * Pure journal validation.
 *
 * Monetary input: decimal strings, e.g. "123.45".
 * Internal arithmetic: BigInt minor units (paise).
 * Output: JSON-safe decimal strings.
 *
 * No database access, numbering, authorization, or posting occurs here.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_MINOR_UNITS = 999999999999999999n;

function requireUuid(value, label) {
  if (
    typeof value !== 'string' ||
    !UUID_PATTERN.test(value)
  ) {
    throw new Error(`${label} must be a valid UUID.`);
  }

  return value.toLowerCase();
}

function optionalUuid(value, label) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  return requireUuid(value, label);
}

function boundedText(value, label, maximum) {
  if (value === undefined || value === null) return '';

  if (typeof value !== 'string') {
    throw new Error(`${label} must be text.`);
  }

  const result = value.normalize('NFKC').trim();

  if (result.length > maximum) {
    throw new Error(
      `${label} must not exceed ${maximum} characters.`
    );
  }

  return result;
}

export function parseMoneyToMinor(value) {
  if (typeof value !== 'string') {
    throw new Error('Money must be supplied as a decimal string.');
  }

  const input = value.trim();

  if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(input)) {
    throw new Error(
      'Money must be a non-negative decimal with at most two decimal places.'
    );
  }

  const [whole, fraction = ''] = input.split('.');
  const minor =
    BigInt(whole) * 100n +
    BigInt(fraction.padEnd(2, '0'));

  if (minor > MAX_MINOR_UNITS) {
    throw new Error('Money exceeds the supported journal amount.');
  }

  return minor;
}

export function formatMinorAsMoney(value) {
  if (
    typeof value !== 'bigint' ||
    value < 0n ||
    value > MAX_MINOR_UNITS
  ) {
    throw new Error('Invalid monetary minor-unit amount.');
  }

  const whole = value / 100n;
  const fraction = String(value % 100n).padStart(2, '0');

  return `${whole}.${fraction}`;
}

export function validateJournalLines(lines, workspaceId) {
  const tenantId = requireUuid(workspaceId, 'Workspace');

  if (
    !Array.isArray(lines) ||
    lines.length < 2 ||
    lines.length > 2000
  ) {
    throw new Error('A journal requires between 2 and 2,000 lines.');
  }

  let totalDebitMinor = 0n;
  let totalCreditMinor = 0n;

  const normalizedLines = lines.map((line, index) => {
    const label = `Journal line ${index + 1}`;

    if (
      !line ||
      typeof line !== 'object' ||
      Array.isArray(line)
    ) {
      throw new Error(`${label} must be an object.`);
    }

    if (
      line.workspaceId !== undefined &&
      requireUuid(line.workspaceId, `${label} workspace`) !== tenantId
    ) {
      throw new Error(`${label} belongs to another workspace.`);
    }

    const accountId = requireUuid(
      line.accountId,
      `${label} account`
    );
    const clientId = optionalUuid(
      line.clientId,
      `${label} customer`
    );
    const vendorId = optionalUuid(
      line.vendorId,
      `${label} vendor`
    );

    if (clientId && vendorId) {
      throw new Error(
        `${label} cannot reference both a customer and a vendor.`
      );
    }

    const debitMinor = parseMoneyToMinor(line.debit);
    const creditMinor = parseMoneyToMinor(line.credit);

    if (
      (debitMinor === 0n && creditMinor === 0n) ||
      (debitMinor > 0n && creditMinor > 0n)
    ) {
      throw new Error(
        `${label} must have exactly one positive debit or credit.`
      );
    }

    totalDebitMinor += debitMinor;
    totalCreditMinor += creditMinor;

    return {
      lineNo: index + 1,
      workspaceId: tenantId,
      accountId,
      clientId,
      vendorId,
      debit: formatMinorAsMoney(debitMinor),
      credit: formatMinorAsMoney(creditMinor),
      narration: boundedText(
        line.narration,
        `${label} narration`,
        1000
      ),
    };
  });

  if (totalDebitMinor !== totalCreditMinor) {
    throw new Error('Journal debits and credits do not balance.');
  }

  if (
    totalDebitMinor === 0n ||
    totalDebitMinor > MAX_MINOR_UNITS
  ) {
    throw new Error('Journal total is outside the supported range.');
  }

  return {
    lines: normalizedLines,
    totalDebit: formatMinorAsMoney(totalDebitMinor),
    totalCredit: formatMinorAsMoney(totalCreditMinor),
  };
}

export function buildReversalLines(lines, workspaceId) {
  const original = validateJournalLines(lines, workspaceId);

  return original.lines.map((line) => ({
    ...line,
    debit: line.credit,
    credit: line.debit,
  }));
}
