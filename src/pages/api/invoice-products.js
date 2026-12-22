import { requireWorkspace } from '../../lib/apiAuth';
import { getSupabaseAdmin } from '../../lib/supabaseAdmin';
import { displayBarcode, normalizeBarcode } from '../../utils/retailBarcode.mjs';

const toProduct = (row) => ({ ...row.payload, id: row.id });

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
    try {
      const response = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${displayBarcode(barcode)}.json?fields=product_name,product_name_en,brands,quantity`,
        { headers: { 'User-Agent': 'easyOp/1.0' }, signal: AbortSignal.timeout(8000) }
      );
      if (response.status === 404) return res.status(200).json({ found: false });
      if (!response.ok) throw new Error('Lookup unavailable');
      const data = await response.json();
      const product = data.product;
      const name = product?.product_name_en || product?.product_name;
      return res.status(200).json(name ? {
        found: true,
        description: [product.brands, name, product.quantity].filter(Boolean).join(' '),
      } : { found: false });
    } catch {
      return res.status(502).json({ error: 'Food lookup is unavailable. Enter the product manually.' });
    }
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

    const barcode = normalizeBarcode(req.body?.barcode);
    const description = String(req.body?.description || '').trim();
    const hsnCode = String(req.body?.hsnCode || '').trim();
    if (!barcode || !description || description.length > 500 || !/^(\d{4}|\d{6}|\d{8})$/.test(hsnCode)) {
      return res.status(400).json({ error: 'Enter a valid barcode, description and 4, 6 or 8 digit HSN.' });
    }
    const payload = { barcode, description, hsnCode };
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
