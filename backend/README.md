# Backend

The prototype runs entirely in the browser. The login button opens the dashboard without checking credentials. See the [project README](../README.md) for local storage and preview instructions.

Before launch, implement authentication, enforce permissions on the server and move records, photo storage and schedule updates to shared services. Allocate unique service codes on the server. Keep credentials and private records outside the web root.

- [ ] Before implementing invoices, scheduled jobs or notifications, remind the user to review the [24-hour invoice expiry plan](../docs/database.md#发票逾期后端开发前提醒用户尚未实现). Expired invoices must retain their Overdue status, allow reissue and trigger an admin notification.
