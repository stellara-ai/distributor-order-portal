# Keep the products

## What it does

Adds a product or changes one: its item code, its names in English and Spanish, how it is packed, what the business says about it, its category, whether it is on the Food Traceability List, and whether customers can order it. Every product can also go out as a spreadsheet, be changed in Excel or Google Sheets, and come back in one import.

## Who may

Whoever keeps products (`products.manage`). By default, **Administrator**.

## Rules

- **Item code:** required on every product added or changed, and its own: no two products share one, whatever the case or the spaces. A product from before codes were required gets one the next time it is saved.
- **Names:** the English name is required. A Spanish name left empty is the English one.
- **Pack:** what it is sold by (case, box, flat, bag, sack, tray, bunch, dozen, each, gallon, pound), how many are inside, and the size of each with its unit (lb, oz, kg, g, gal, qt, L, mL, ct). "6/3 LB CASE" is a case of 6, each 3 lb. Any part may be left empty; a size needs its unit.
- **Unit:** where a product has a pack, its unit is written from it in both languages ("Case · 6 × 3 lb", "Caja · 6 × 3 lb"), and that is what every screen, order and invoice shows. Without a pack, the unit is typed as text.
- **Description:** up to 500 characters in each language. Customers see it under the name on a tablet or computer and on the picture cards; a phone keeps the list short and leaves it out. One left empty shows the other.
- **A pack read from a catalog:** a file without pack columns (a catalog from elsewhere) has each product's pack read from its name and unit. Where the pack was in the name, it is taken out ("BROCCOLI FLORETTES 6/3 LB" becomes "BROCCOLI FLORETTES"), and the name the catalog gave is kept for matching the next file. What is read is only a proposal: the product shows under **Pack to check** until someone opens it and saves. Nothing is guessed: a weight range ("35/40 LBS"), a size written "05", or a number just before the size leaves the pack unread.
- **A pack someone set is never replaced by a reading.** Saving a product, or importing a file with pack columns, counts its pack as checked; a later catalog's reading leaves it and its unit as they are.
- **Importing:** each row finds its product by the id the export wrote, else by its item code; a row with neither adds a product. A column left out keeps what the product has. Nothing is imported while any row has a problem, so a file is never half brought in. At most 5,000 rows.
- An inactive product stays on past orders and invoices. Past orders and invoices keep the unit they were sent with.

## What follows

- Customers see the new names, unit and description the next time their catalog loads. Prices are kept apart, under **Prices**.
- Each change is kept in the audit log.

## Steps on screen

### English

1. Open **Business** from your profile menu, then **Products**.
2. Tap a product, or **Add product**.
3. Fill in the item code and names. Under **Pack**, choose what it is **Sold by**, then **How many inside**, **Size of each** and its **Size unit**. The line below shows how it will read in both languages.
4. Add a description in each language if you like, choose the category, and tap **Save**.
5. To check packs read from a catalog, tap **Pack to check** above the list, open each one, correct it if needed, and save.
6. For many products at once: **Export**, change the file, then **Import** and choose it. The preview says what will be added and changed, and which rows need fixing first.

### Español

1. Abre **Negocio** desde el menú de tu perfil y luego **Productos**.
2. Toca un producto, o **Agregar producto**.
3. Escribe el código y los nombres. En **Empaque**, elige **Se vende por**, luego **Cuántos trae**, **Tamaño de cada uno** y su **Unidad**. La línea de abajo muestra cómo se verá en los dos idiomas.
4. Agrega una descripción en cada idioma si quieres, elige la categoría y toca **Guardar**.
5. Para revisar los empaques leídos de un catálogo, toca **Revisar empaque** arriba de la lista, abre cada uno, corrígelo si hace falta y guarda.
6. Para muchos productos a la vez: **Exportar**, cambia el archivo, luego **Importar** y elígelo. La vista previa dice qué se agrega y qué cambia, y qué filas hay que corregir antes.

## Tool for agents

### `save_product` (write)

- **Told to the model:** "Adds a product or changes one. The item code is required and must be the product's own. Give the pack as fields and the unit is written from it in both languages; without a pack, give the unit as text. A pack given here counts as checked. A description is the business's own words; leave it out to keep the one it has."
- **Input:** `{ id?, itemCode, name: { en, es? }, unit: { en?, es? }, pack?: { sellUnit, count, size, sizeUnit }, description?: { en?, es? }, category: { id } | { name }, traceability, active }`. Each part of `pack` may be null; `sellUnit` is one of case, box, flat, bag, sack, tray, bunch, dozen, each, gallon, pound; `sizeUnit` one of lb, oz, kg, g, gal, qt, l, ml, ct.
- **Permission:** `products.manage`.
- **Confirmation:** none; it can be changed back.
- **Use case:** `saveProduct` (function `settings`), checked again in `public.save_product`.

### `import_products` (write)

- **Told to the model:** "Brings a products spreadsheet back, all or nothing. Rows find their product by id, else by item code. With pack columns (sell_unit, pack_count, pack_size, pack_unit) the pack is taken as checked; without them it is read from the name and unit as a proposal, never replacing a checked pack. Show the person the preview first."
- **Input:** `{ table }`, the rows as text cells, the header first.
- **Permission:** `products.manage`.
- **Confirmation:** the person confirms after seeing what will be added and changed.
- **Use case:** `importProducts` (function `settings`), checked again in `public.import_products`.

### `list_products` (read)

- **Told to the model:** "Lists the business's products and categories: each product's item code, names, unit, pack (and whether someone checked it), description, category, traceability and whether customers can order it."
- **Input:** `{}`.
- **Permission:** anyone in the business's office; read with their own access.
- **Confirmation:** none.
- **Use case:** `listProducts` (function `settings`).
