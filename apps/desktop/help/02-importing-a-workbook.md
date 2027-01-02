# Importing a workbook

Use an `.xlsx` workbook to create new lists or fill existing product and inventory records. You review the result before saving it.

## Before you start

- You can import opening stock without AI. For other layouts, connect your assistant under Settings.
- Apply or discard any changes that are already waiting.
- Use a workbook of up to 25 MB. By default it can hold up to 250,000 cells. You can change the cell limit between 1,000 and 2,000,000 in Settings, under Import. A larger or very complex workbook is better split into smaller ones.

## Fill existing products and inventory

If you chose Products and inventory or Sales and stock, use **Fill existing lists** on
the import page. For a local import, name the sheet **Stock** and use **Code**,
**Item** and **Quantity** in the first row. Use one row per product. The app
records opening quantities at the location **Shop**. Choose **Review stock offline**. Keep unrelated lists and
past sales in separate files.

For a different layout, ask the assistant to suggest a mapping. It uses sheet
names, possible headings, column types, row counts, available operations and
your note. A text row after a blank line can look like headings. Check for
sensitive text before agreeing to send this information to a provider.

Check the proposed fields, quantities, locations and any rows left out.
Choose **Save to the app** only when these match the workbook. Save writes the
records together. If a row fails, nothing from this import is saved. There is
no automatic undo for these records. If the save is interrupted, retry the
same review as the same owner to avoid duplicate receipts.

## Use the opening stock for sales

With **Sales and stock**, open **Actions** after importing the workbook. Choose the location and check the unit for each product before approving the settings. For example, use **Shop** and **each** when the quantities count individual items.

Drafting an order leaves stock unchanged. Posting a sale reduces the available quantity at the approved location. Reversing the sale puts the units back.

## Create new lists from a workbook

1. Choose Import workbook in the account menu.
2. Drop your `.xlsx` file on the page, or choose it with the file picker.
3. Watch the progress: Reading, Planning, Checking, Loading and Proving. The assistant plans the tables and fields from the workbook's structure, formulas and a few sample rows. Tricia then loads the rows into a held copy and checks them against the workbook, including row counts and totals.

You can stop an import and come back to it. Cancel ends it and removes the saved file.

## Review the result

The page shows each table with the rows read and loaded, its fields, links between tables, calculations and reports, and any findings with examples of the sheet and cell. Formulas that could not be translated are listed under Formulas not translated. Their values are kept as saved, and those fields do not recalculate.

Choose Review and apply to open the changes waiting. The import is live only after you press Apply. Choose Discard import to remove the held copy and the saved workbook. If the proof fails, the held copy is removed and your live app is untouched.

## If an import does not start or fails

- If the assistant could not plan the import, the page names it and links to Assistant settings. Choose Try again to reuse the saved file.
- If the workbook is refused as too large, raise the cell limit in Settings or split the workbook.
