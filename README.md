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

**Local prototype. Use sample data only.** Anyone who opens the dashboard can access every feature. The login screen skips authentication, and roles are labels only.

## Run locally

From the project root, start a static server with Python 3.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory frontend/public
```

Alternatively, use Docker with Nginx on the same port.

```sh
docker build -t xtermitepest-docker .
docker run --rm -p 127.0.0.1:8080:80 xtermitepest-docker
```

| Page | English | 简体中文 |
| --- | --- | --- |
| Website | [Home](http://127.0.0.1:8080/) | [首页](http://127.0.0.1:8080/zh.html) |
| Sign in | [Log in](http://127.0.0.1:8080/login.html) | [登录](http://127.0.0.1:8080/login-zh.html) |
| Dashboard | [Dashboard](http://127.0.0.1:8080/dashboard/) | [工作台](http://127.0.0.1:8080/dashboard/?lang=zh) |

Leave the login fields blank and select **Log in**. Press Ctrl+C in the terminal to stop the server.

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

Open the site and dashboard in the same browser profile at the same origin (protocol, host and port). Changes sync across tabs. Other devices and browser profiles have separate data. Clearing site data removes records and photos.

| Location | Contents |
| --- | --- |
| `frontend/public/` | Website, login pages and shared assets |
| `frontend/public/assets/` | Site assets grouped by `css/`, `js/`, `images/` and `fonts/` |
| `frontend/public/dashboard/` | `index.html` · `css/` · `js/` · `images/` · `fonts/` · Boron and Bootstrap 5 interface, Select2, Flatpickr and Dropzone |
| `frontend/public/assets/js/schedule.js` | Availability derived from service records |
| `localStorage` | Accounts, customers, visits, invoices and inventory in `xt.office.v1`, calendar settings in `xt.availability.v1` |
| `IndexedDB` | Photos in `xt.servicePhotos` |
| [`template/email/`](template/email/README.md) | Standalone email template, preview and sample booking data |
| `design/` | Brand assets and exports outside the web root |
| `server/nginx/default.conf` | Static server configuration |
| `backend/` | Notes for future API work |

The Docker image serves only the static frontend. Before using real customer information, add server-side authentication, access controls and shared storage.

[Database mapping and migration checklist (Chinese)](docs/database.md)
