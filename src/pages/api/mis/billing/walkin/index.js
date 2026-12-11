import {
  apiError,
  optionalDate,
  positiveInteger,
  queryString,
  requireObject,
  withMisWorkspace,
} from '../../../../../lib/misApi';
import { loadSettings } from '../../../../../lib/misBillingApi';
import {
  DOC_TYPES,
  WALKIN_SUMMARY_COLUMNS,
  parseWalkinBody,
  toWalkinSummary,
} from '../../../../../lib/misWalkinApi';

const todayInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );

const GUARDS = {
  BILL_DATE_IN_FUTURE: 'The bill date cannot be in the future.',
  TOTAL_MISMATCH: 'The bill figures do not add up. Please try again.',
  TAX_DOES_NOT_MATCH_SUPPLY_TYPE:
    'The tax heads do not match the supply type. Please try again.',
};

export default withMisWorkspace(
  ['GET', 'POST'],
  async (req, res, { workspaceId, supabase }) => {
    if (req.method === 'GET') {
      // Recent customers, to refill the party block for repeat walk-ins.
      if (req.query.parties !== undefined) {
        const search = queryString(req.query.q, 'Search');

        if (search.length > 100) throw apiError(400, 'Search is too long.');

        // Filtered in code, not in the query string, so nothing the person
        // types can alter the database filter.
        const { data, error } = await supabase
          .from('mis_walkin_bills')
          .select('party, created_at')
          .eq('workspace_id', workspaceId)
          .order('created_at', { ascending: false })
          .limit(300);

        if (error) throw error;

        const needle = search.toLowerCase();

        const seen = new Set();
        const parties = [];

        for (const row of data || []) {
          const party = row.party || {};
          const key = `${String(party.name || '').toUpperCase()}|${party.phone || ''}`;

          if (!party.name || seen.has(key)) continue;

          if (
            needle &&
            !`${party.name} ${party.phone || ''}`.toLowerCase().includes(needle)
          ) {
            continue;
          }

          seen.add(key);
          parties.push(party);

          if (parties.length >= 20) break;
        }

        return res.status(200).json({ parties });
      }

      const page = positiveInteger(req.query.page, 'Page', 1, 100000);
      const pageSize = positiveInteger(req.query.pageSize, 'Page size', 50, 200);
      const offset = (page - 1) * pageSize;

      const { data, count, error } = await supabase
        .from('mis_walkin_bills')
        .select(WALKIN_SUMMARY_COLUMNS, { count: 'exact' })
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      return res.status(200).json({
        bills: (data || []).map(toWalkinSummary),
        pagination: {
          page,
          pageSize,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / pageSize),
        },
      });
    }

    const body = requireObject(req.body);
    const settings = await loadSettings(supabase, workspaceId);
    const { docType, header, lines } = parseWalkinBody(body, settings);

    const today = todayInIndia();
    const billDate = optionalDate(body.billDate, 'Bill date') || today;

    if (billDate > today) {
      throw apiError(400, 'The bill date cannot be in the future.');
    }

    const { data, error } = await supabase.rpc('create_mis_walkin_bill', {
      p_workspace_id: workspaceId,
      p_doc_type: docType,
      p_bill_date: billDate,
      p_prefix: DOC_TYPES[docType].prefix,
      p_header: header,
      p_lines: lines,
    });

    const guardKey = Object.keys(GUARDS).find((key) =>
      String(error?.message || '').includes(key)
    );

    if (guardKey) throw apiError(400, GUARDS[guardKey]);

    if (error) throw error;

    return res.status(201).json({ bill: { id: data.id, billNo: data.billNo } });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '256kb' } } };
