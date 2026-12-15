<p align="center">
  <img src="frontend/public/assets/icons/favicon.svg" alt="X Termite &amp; Pest Control" width="88" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/intro-van.gif" alt="X Termite service van" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/bug-logo/bug-loop-04b500a.gif" alt="X Termite" width="88" height="88">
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

## Try the dashboard

- **Accounts** lets you create and edit profiles, assign roles and change account status. Employee IDs look like `XT001`.
- **Customers** lists contact details. Select the eye icon to open a profile, read notes or add a service record.
- **Service records** includes the technician, time, location, pest issue, solution, outcome, follow-up and separate before and after photos. A code such as `XT00120261214001` combines XT, employee 001, the service date and the day's sequence number. Unassigned visits use 000. Editing a record keeps its original code.
- **Assigned tasks** lists bookings by technician. Open a job to record inspection findings, a treatment plan, the quote, payment method and before photos. Finish with the results, after photos and any follow-up date. Service report export is pending.
- **Invoices** supports one invoice per service. Invoice IDs use the service code with an INV- prefix. Save the initial inspection and select Create invoice in service details, then open the invoice and choose Print / Save PDF. Manage the issuer and bank account in Settings → Company & invoicing and Settings → Bank payments. Each invoice retains the details used when issued. Only bank transfer invoices use those details. Other invoices show the payment method from the inspection. No GST is charged. Filter by customer, payment status or issue date to see matching totals in AUD. Outstanding amounts include overdue invoices and exclude cancelled ones.
- **Availability** groups services by Adelaide time. Visits before noon reserve the morning, and visits from noon reserve the afternoon. Select a date to open a service record. Rescheduling frees the old slot when no other visits remain. The dashboard shows up to 12 months ahead, while the website shows this month and next.
- **Settings → Homepage** controls six sections on both sites. Hiding the calendar keeps existing appointments. Company & invoicing sets the default payment term (7 days).

## Data and files

Open the site and dashboard in the same browser profile at the same origin (protocol, host and port). Changes sync across tabs. Other devices and browser profiles have separate data. Clearing site data removes records and photos.

| Location | Contents |
| --- | --- |
| `frontend/public/` | Website, login pages and shared assets |
| `frontend/public/dashboard/` | Boron and Bootstrap 5 interface, Select2, Flatpickr and Dropzone |
| `frontend/public/data/schedule.js` | Availability derived from service records |
| `localStorage` | Accounts, customers and visits in `xt.office.v1`, calendar settings in `xt.availability.v1` |
| `IndexedDB` | Photos in `xt.servicePhotos` |
| `design/` | Brand assets and exports outside the web root |
| `server/nginx/default.conf` | Static server configuration |
| `backend/` | Notes for future API work |

The Docker image serves only the static frontend. Before using real customer information, add server-side authentication, access controls and shared storage.

[Database mapping and migration checklist (Chinese)](docs/database.md)
