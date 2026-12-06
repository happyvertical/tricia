# Use cases

Status: draft. Every example uses the made-up Birch Lane Bakery from `tools/screenshots/seed.json` and the screenshots in `docs/screenshots`. The data is invented; this is not a customer. Screenshots are from smrt 0.62.0, show the assistant off, and predate workbook import. Tricia is not released.

## 1. Keep orders in one list instead of a tab

Situation: orders and customers live in separate sheets.
What the app shell does today: an Orders list linked to a Customers list, with forms for entering each order (`02-orders-list.png`, `03-order-form.png`).
Caption: "Orders as a list with a form per order."

## 2. A total that works itself out

Situation: Total = Quantity x Unit price is copied down a column and sometimes gets overwritten.
What happens: Total is a calculated field. The form marks it calculated, shows the formula and does not let it be edited by hand (`03-order-form.png`, docs #calculated).
Caption: "The total is calculated, and says so."

## 3. A report by customer, with export

Situation: someone asks which customers bring in the most.
What happens: a Sales by customer report shows order totals per customer as a chart or a table, with a CSV download (`04-report.png`, docs #reports).
Caption: "Sales by customer, as a chart or a table, with CSV download."

## 4. Change the app without breaking it

Situation: you want to add two fields to Orders.
What happens: the change is made in a draft, a test copy of the app, and a review page lists what it would add. Publishing is a risky change, so it waits for Approve or Deny (`05-draft-review.png`, `06-approval.png`). Add the assistant here only with a screenshot taken with an AI account connected; the current ones have it off.
Caption: "Review the draft, then approve. Nothing goes live until you do."

## 5. Changed your mind

Situation: a change was a mistake.
What happens: the History page lists changes newest first and the latest can usually be undone with one button (`07-history.png`, docs #approvals).
Caption: "History, with undo on the latest change."

## Not yet shown (needs fresh capture)

Importing a bakery workbook into a draft and the proof against the sheet. Docs describe it; there is no screenshot. See [asset-specs.md](asset-specs.md).
