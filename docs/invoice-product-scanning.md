# International invoice product scanning

Open **International invoice → Goods and line items → Scan / catalogue**.
Allow camera access and hold a retail barcode horizontally in good light.
You can also type a barcode or use a keyboard-style scanner in the barcode field.
Camera access requires HTTPS or localhost.

The workspace catalogue remembers the barcode, description and confirmed HSN.
For an unfamiliar barcode, enter the description and HSN or use the HSN search.
The optional product lookup sends the barcode to Open Food Facts, Open Beauty
Facts, Open Products Facts and UPCitemdb (free trial: 100 requests a day). From
the name, a category and HSN code are suggested using the keyword rules in
`src/utils/productCategory.mjs`. Suggestions can be wrong, so confirm the
classification before adding the item.
Use **Browse catalogue** to reuse, edit or remove saved products.

Apply `supabase/migrations/202612220001_invoice_product_catalog.sql` to the
project database before saving catalogue entries. The migration adds the
invoice product record type and a per-workspace barcode index.

The built-in fallback reads clear, horizontal EAN-8, EAN-13 and UPC-A codes.
Camera performance depends on lighting, focus and browser support. Manual entry
remains available for unreadable or unsupported codes.

Run the decoder tests with `node --test scripts/retail-barcode.test.mjs`.
