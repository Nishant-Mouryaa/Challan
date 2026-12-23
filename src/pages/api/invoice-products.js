import { requireWorkspace } from '../../lib/apiAuth';
import { getSupabaseAdmin } from '../../lib/supabaseAdmin';
import { displayBarcode, normalizeBarcode } from '../../utils/retailBarcode.mjs';

const toProduct = (row) => ({ ...row.payload, id: row.id });

async function getJson(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'easyOp/1.0' }, signal: AbortSignal.timeout(8000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Lookup unavailable (${response.status})`);
  return response.json();
}

// Open Food / Beauty / Products Facts share the same API.
async function openFacts(host, code, fallbackCategory) {
  const data = await getJson(`https://${host}/api/v2/product/${code}.json?fields=product_name,product_name_en,brands,quantity,categories`);
  const product = data?.product;
  const name = product?.product_name_en || product?.product_name;
  return name ? {
    description: [product.brands, name, product.quantity].filter(Boolean).join(' '),
    sourceCategory: [product.categories, fallbackCategory].filter(Boolean).join(', '),
  } : null;
}

// General retail goods. The free trial endpoint is limited to 100 requests a day.
async function upcItemDb(code) {
  const data = await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`);
  const item = data?.items?.[0];
  return item?.title ? { description: item.title.slice(0, 500), sourceCategory: item.category || '' } : null;
}

export default async function handler(req, res) {
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const access = await requireWorkspace(req, res);
  if (!access) return;

  if (req.method === 'GET' && req.query.lookup !== undefined) {
    const barcode = normalizeBarcode(req.query.lookup);
    if (!barcode) return res.status(400).json({ error: 'Enter a valid GTIN barcode.' });
    const code = displayBarcode(barcode);
    const sources = ['Open Food Facts', 'Open Beauty Facts', 'Open Products Facts', 'UPCitemdb'];
    const results = await Promise.allSettled([
      openFacts('world.openfoodfacts.org', code, 'Food'),
      openFacts('world.openbeautyfacts.org', code, 'Beauty cosmetic'),
      openFacts('world.openproductsfacts.org', code, ''),
      upcItemDb(code),
    ]);
    const matches = [];
    results.forEach((result, index) => {
      if (result.status !== 'fulfilled' || !result.value) return;
      const key = result.value.description.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!matches.some((match) => match.key === key)) {
        matches.push({ ...result.value, source: sources[index], key });
      }
    });
    if (matches.length) return res.status(200).json({
      found: true,
      matches: matches.map(({ key, ...match }) => match),
      partial: results.some((result) => result.status === 'rejected'),
    });
    if (results.some((r) => r.status === 'rejected')) {
      return res.status(502).json({ error: 'Not found. Some databases were unavailable or over their limit, so try again later or enter it manually.' });
    }
    return res.status(200).json({ found: false });
  }

  try {
    const db = getSupabaseAdmin();
    const scope = (query) => query.eq('workspace_id', access.workspace.id).eq('kind', 'invoice_product');
    if (req.method === 'GET') {
      const products = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await scope(db.from('business_records').select('id, payload'))
          .order('id').range(offset, offset + 999);
        if (error) throw error;
        products.push(...data.map(toProduct));
        if (data.length < 1000) break;
      }
      return res.status(200).json(products);
    }

    const id = String(req.query.id || '');
    if (req.method !== 'POST' && !/^\d+$/.test(id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    if (req.method === 'DELETE') {
      const { error } = await scope(db.from('business_records').delete()).eq('id', id);
      if (error) throw error;
      return res.status(200).json({ success: true });
    }

    const rawBarcode = String(req.body?.barcode || '').trim();
    const barcode = rawBarcode ? normalizeBarcode(rawBarcode) : null;
    const description = String(req.body?.description || '').trim();
    const hsnCode = String(req.body?.hsnCode || '').trim();
    if ((rawBarcode && !barcode) || !description || description.length > 500 || !/^(\d{4}|\d{6}|\d{8})$/.test(hsnCode)) {
      return res.status(400).json({ error: 'Enter a description, a 4, 6 or 8 digit HSN, and a valid barcode if provided.' });
    }
    const category = String(req.body?.category || '').trim().slice(0, 50);
    const payload = { barcode, description, hsnCode, category };
    const query = req.method === 'POST'
      ? db.from('business_records').insert({ workspace_id: access.workspace.id, kind: 'invoice_product', payload })
      : scope(db.from('business_records').update({ payload })).eq('id', id);
    const { data, error } = await query.select('id, payload').single();
    if (error?.code === '23505') return res.status(409).json({ error: 'This barcode is already in the catalogue.' });
    if (error) throw error;
    return res.status(req.method === 'POST' ? 201 : 200).json(toProduct(data));
  } catch (error) {
    console.error('Invoice catalogue:', error);
    return res.status(500).json({ error: 'Unable to access the product catalogue. Check the database migration.' });
  }
}
