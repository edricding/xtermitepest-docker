<p align="center">
  <img src="frontend/public/assets/images/icons/favicon.svg" alt="X Termite &amp; Pest Control" width="88" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/images/intro-van.gif" alt="X Termite service van" height="88">
  &nbsp;&nbsp;
  <img src="frontend/public/dashboard/images/bug-loop-04b500a.gif" alt="X Termite" width="88" height="88">
</p>

# X Termite & Pest Control

**English** · [简体中文](README.zh-CN.md)

X Termite & Pest Control serves homes and businesses in Adelaide. The bilingual site explains pest treatments, shows morning and afternoon availability and lets visitors request a quote. The dashboard tracks customers, service visits and follow-ups.

Authentication, accounts and customer profiles use MySQL. Use sample data for other modules. Start Docker Desktop and run `pwsh -File dev.ps1 up` from the repository root. Open [local login](http://localhost:8080/login.html).

## Dashboard workflow

1. **Book a visit.** Create a customer with a name, phone number and address. Choose the customer, technician, pest type and appointment time. The service address defaults to the customer’s address. For a follow-up, select the previous service to keep the full history together.
2. **Inspect and quote.** Open the booking in Assigned tasks. Record findings, before photos, proposed treatment, payment method and quote items. The customer can sign on a phone. Signing locks the report and enables invoicing and final review.
3. **Issue an invoice.** Review the quoted items, adjust quantities or charges and check the total before issuing. The invoice keeps the company details used at issue. Bank details appear only for bank transfers.
4. **Finish the visit.** Add the results and after photos. Close the job or record the next steps and book a separate follow-up. The professional final report is still planned.

### Invoices and stock

- Each service can have one active invoice. New numbers such as `INV-20261215-0001` use the Adelaide issue date and a daily sequence. Issued items are locked. Use **Change status** to confirm payment or void an invoice. Reissuing creates a new number and preserves the voided invoice.
- Issuing deducts consumables immediately, including on pending invoices. Confirming payment does not deduct stock again. Voiding restores stock but does not refund payments. Inventory statistics show purchases, weighted average unit cost, stock movements and product gross profit.
- **Documents** opens inspection reports and invoices as single-page PDFs. Long documents use a taller page. The browser generates PDFs on demand. QR codes are placeholders. Server archives, automatic 24-hour expiry and administrator alerts are planned. The current app flags unpaid invoices after their due date without voiding them.

### Dashboard and settings

- Recent services, follow-ups and invoices have independent pagination with 10 rows per page. The dashboard initially shows pending and overdue invoices. The full invoice, service and task lists start with all statuses selected.
- **Availability** uses Adelaide time. Visits before noon occupy the morning and later visits occupy the afternoon. Staff can browse from the earliest service month through 12 months ahead. The website shows only this month and next.
- **Settings** controls homepage sections, company details, payment terms and bank details. The default payment term is seven days. Accounts let you manage staff profiles and active status.

## Data and files

Service records, settings, inventory and invoices still use browser storage. Photos use IndexedDB.

[architecture](docs/architecture.md) · [operations](docs/operations.md) · [database](docs/database.md) · [api](docs/api.md) · [permissions](docs/permissions.md) · [business-rules](docs/business-rules.md) · [development-progress](docs/development-progress.md) · [TODO](docs/TODO.md)
