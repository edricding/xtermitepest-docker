<p align="center">
  <img src="frontend/public/assets/images/brand/logo-dark.svg" alt="X Termite &amp; Pest Control" width="88" height="88">
  &nbsp;&nbsp;
  <img src="frontend/public/assets/images/animations/intro-pickup.svg" alt="X Termite service pickup" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/images/pwa-liquid-large.webp" alt="XTERMITE PWA loader" width="88" height="88">
</p>

The dashboard and PWA show the orange and black X on white. Reduced motion uses a static mark.

# X Termite & Pest Control

**English** · [简体中文](README.zh-CN.md)

X Termite & Pest Control serves homes and businesses in Adelaide. The bilingual site explains pest treatments, shows morning and afternoon availability and lets visitors request a quote. The dashboard tracks customers, service visits and follow-ups.

Application records use MySQL, including accounts, customers, bookings, inspection and invoice snapshots, inventory, finance and settings. Uploaded files use a private archive. Start Docker Desktop and run `pwsh -File dev.ps1 up` from the repository root to use the local stack with synthetic test data. Open [local login](http://localhost:8080/login.html).

## XTERMITE for iPhone · v2.0.10

Staff can reschedule, hold or cancel assigned services from the … menu. Each change requires a reason and confirmation. Only admins can resume a held service.

Filter Service records by On hold or Cancelled. Neither status appears under Awaiting quote. On mobile, tap Confirm to apply your selection.

Service records highlight cancelled bookings in pale red and held bookings in pale yellow. On mobile, tap the card body for details or the three dots to manage the booking.

Book the service and get the Service Quote signed. After treatment, open Final review. Enter pest issues, areas treated, results and outcome. Activity level and before/after photos are optional. After review, issue the invoice and final pest report. Earlier inspection PDFs remain in Documents.

Cancelled follow-ups and return visits can be booked again. If an invoice number changes, review the new number and total before confirming. After an interrupted final report upload, the app checks for a saved copy before retrying.

[v2.0.10 release notes](docs/releases/v2.0.10.md) · [Report plugin integration](docs/api.md#claude-code-report-change-log)

Open **Service records → …** as an administrator to reschedule, hold, resume or cancel an eligible booking. In **Final report**, use **Void report** to retain the original and issue a replacement. Old links stop working.

After Final review, use the document shortcuts to open the Service Quote, invoice or final report. In Documents, tap View PDF to read, zoom or download the original. New final reports place photos in a separate appendix.

Open [XTERMITE](https://db.xtermitepest.com.au/field/) in Safari and choose Share → Add to Home Screen. The app runs in English. Staff see their own tasks, calendar, service records and invoices. Administrators can use the arrows at the top to switch to Admin for customers, bookings, stock, reports and invoices.

Switching keeps the page open. The liquid glass X fades in immediately, holds for one second between loops and fades out when the workspace is ready. After Final review, open General pest report from Service details to reuse job information and photos. Verify actual products and work before signing. Find the issued PDF in Documents. Print or save the original, share a seven-day link or email the PDF as an attachment.

## Dashboard workflow

1. **Book a visit.** Create a customer with a name, phone number and address. Choose the customer, technician, pest type and appointment time. The service address defaults to the customer’s address. For a follow-up, select the previous service to keep the full history together.
   New and edited customer profiles automatically check for the same normalized Australian phone or email. A possible duplicate stays inside the form for review; a family member or colleague can still be created after a short reason and an explicit second confirmation. Customer enquiries can instead be linked to an existing matched customer by an administrator.
2. **Inspect and quote.** Open the booking in Assigned tasks. Record findings, before photos, proposed treatment, payment method and quote items. The customer can sign on a phone. Signing locks the report and enables invoicing and final review.
3. **Issue an invoice.** Review the quoted items, adjust quantities or charges and check the total before issuing. The invoice keeps the company details used at issue. Bank details appear only for bank transfers.
4. **Finish the visit.** Add the results and after photos. Close the job or record the next steps and book a separate follow-up. The professional final report is still planned.

### Invoices and stock

- Each service can have one active invoice. New numbers such as `INV-20261215-0001` use the Adelaide issue date and a daily sequence. Issued items are locked. Use **Change status** to confirm payment or void an invoice. Reissuing creates a new number and preserves the voided invoice.
- Issuing deducts consumables immediately, including on pending invoices. Confirming payment does not deduct stock again. Voiding restores stock but does not refund payments. Inventory statistics show purchases, weighted average unit cost, stock movements and product gross profit.
- **Documents** opens the archived signed inspection report and issued invoice PDFs. Long documents use a taller page. The browser captures a PDF at signing or issuing, and the private archive stores the original. Invoice and report QR links resolve through server-issued tokens; voiding an invoice revokes its scan access. Unpaid invoices are flagged after their due date and are never voided automatically.

### Dashboard and settings

- Recent services, follow-ups and invoices have independent pagination with 10 rows per page. The dashboard initially shows pending and overdue invoices. The full invoice, service and task lists start with all statuses selected.
- **Availability** uses Adelaide time. Visits before noon occupy the morning and later visits occupy the afternoon. Staff can browse from the earliest service month through 12 months ahead. The website shows only this month and next.
- **Settings** controls homepage sections, company details, payment terms and bank details. The default payment term is seven days. Accounts let you manage staff profiles and active status.
- **Finance** is available to administrators: daily operating expenses, payroll, customer receipts and refunds, and the read-only Financial overview and Financial reports pages. Payroll, expenses, customer collections and stock movements remain separate ledgers with their own source records.

## Data and files

All application records use MySQL. Photos, signed reports, invoice PDFs and private payment or expense vouchers use a private archive: local development can use a directory, while production uses private object storage. Do not put customer files or environment configuration in the repository.

[architecture](docs/architecture.md) · [operations](docs/operations.md) · [database](docs/database.md) · [api](docs/api.md) · [permissions](docs/permissions.md) · [business-rules](docs/business-rules.md) · [customer duplicates](docs/customer-duplicates.md) · [development-progress](docs/development-progress.md) · [TODO](docs/TODO.md) · [V1.0 frontend acceptance](docs/v1.0-frontend-acceptance.md)

Customer phone numbers are optional. Add a number in the customer profile to enable Call in service details.
