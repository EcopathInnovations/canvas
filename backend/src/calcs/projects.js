// Ongoing major projects for the Overview (asked for by the founders on 2026-12-01).
// - Ongoing: billed at least once in the last 4 months (draft and void invoices never count).
// - Major: ranked by what was billed in those 4 months; the top 5 are kept.
// - Project tagging in Zoho is sparse, so an invoice counts toward:
//   1. the Zoho project it is tagged to, else
//   2. its client's project when the client has exactly one project in Zoho, else
//   3. the client itself, shown as "no project in Zoho" with no project value.
// - Completed and fully paid projects are left out (agreed 2026-12-01): nothing left to bill
//   (billed up to the project value, and no open sales order / PO for the client still to
//   invoice) and nothing left to collect. "Left to collect" is the unpaid invoice balance less
//   any advance the client paid that Zoho has not set against a bill yet (whole-client units
//   only), and a remainder up to 2% of billing is treated as TDS the client deducted.
// - "Done" is billed as a share of project value. Work progress needs Powerplay, which is not
//   connected yet, so this is a billing measure, not a site measure.
// - Received: when the project is its client's only one (or the client has none), every payment
//   from that client, advances included. Otherwise only what has been applied to the project's
//   invoices, as payments cannot be split between a client's projects.
// - Overdue is the unpaid balance on sent invoices past their due date. Invoices still awaiting
//   approval or not yet sent are billed but not overdue. Unapplied client credit is shown
//   alongside, as Zoho may not have set it against the overdue bills yet.
import { istToday } from '../lib/dates.js';

const lc = (s) => String(s || '').trim().toLowerCase();
const counted = (i) => !['void', 'draft'].includes(lc(i.status));
const NOT_SENT = ['approved', 'pending_approval'];
const todayOf = (p) => (p && /^\d{4}-\d{2}-\d{2}$/.test(p.today || '') ? p.today : istToday());

// Same day n months earlier, clamped to the month's end ('2026-12-31', -4 → '2026-08-31').
export const monthsBefore = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 - n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10);
};

export const RECENT_MONTHS = 4;
export const TOP_PROJECTS = 5;
export const TDS_SLACK = 0.02;

export const projectCalcs = {
  ongoing_projects: {
    title: 'Ongoing major projects',
    description: `Projects billed in the last ${RECENT_MONTHS} months, top ${TOP_PROJECTS} by billing in that time, leaving out any that are fully billed (to the project value and any open sales order) and fully paid. Value is the project value in Zoho; billed and overdue are from all its invoices (drafts and void left out); received is every payment from the client when it has only this project. Untagged invoices count toward the client's project when the client has only one. Done is billed as a share of value, not site progress.`,
    inputs: ['projects', 'invoices_all', 'cpayments', 'customers', 'sorders'],
    params: ['today'],
    fn: (projects, invoices, payments, customers, sorders, p) => {
      const today = todayOf(p);
      const since = monthsBefore(today, RECENT_MONTHS);
      const units = new Map();
      const unit = (key, o) => {
        if (!units.has(key)) units.set(key, { key, ...o, billed: 0, received: 0, unpaid: 0, overdue: 0, overdue_n: 0, recent: 0, invoices: 0, untagged_n: 0, last_invoice: '' });
        return units.get(key);
      };
      const byName = new Map(projects.map((x) => [lc(x.project), x]));
      const byClient = new Map();
      for (const x of projects) byClient.set(x.customer_id, (byClient.get(x.customer_id) || []).concat([x]));
      const ofProject = (x) => unit(`p:${x.project_id}`, { project_id: x.project_id, project: x.project, customer_id: x.customer_id, customer: x.customer, value: x.contract_value || null, has_project: true });

      for (const i of invoices.filter(counted)) {
        const tagged = byName.get(lc(i.project));
        const only = (byClient.get(i.customer_id) || []).length === 1 ? byClient.get(i.customer_id)[0] : null;
        const u = tagged
          ? ofProject(tagged)
          : only
            ? ofProject(only)
            : unit(`c:${i.customer_id}`, { project_id: '', project: i.customer, customer_id: i.customer_id, customer: i.customer, value: null, has_project: false });
        if (!tagged && only) u.untagged_n += 1; // counted to the project through its client
        u.billed += i.total;
        u.received += i.total - i.balance;
        u.unpaid += i.balance;
        u.invoices += 1;
        if (String(i.date) >= since) u.recent += i.total;
        if (String(i.date) > u.last_invoice) u.last_invoice = String(i.date);
        if (i.balance > 0 && i.due_date && String(i.due_date) < today && !NOT_SENT.includes(lc(i.status))) {
          u.overdue += i.balance;
          u.overdue_n += 1;
        }
      }
      // A unit that is the whole client: take received from the client's payments.
      const paid = new Map();
      for (const x of payments) paid.set(x.customer_id, (paid.get(x.customer_id) || 0) + x.amount);
      const credit = new Map(customers.map((c) => [c.id, c.credits || 0]));
      for (const u of units.values()) {
        const whole = !u.has_project || (byClient.get(u.customer_id) || []).length === 1;
        if (whole) u.received = paid.get(u.customer_id) || 0;
        u.received_from = whole ? 'payments' : 'invoices';
        u.client_credit = credit.get(u.customer_id) || 0;
      }
      // Sales orders (the client's PO) still to invoice, per client.
      const toInvoice = new Map();
      for (const o of sorders.filter((o) => !['void', 'draft', 'closed'].includes(lc(o.status)))) {
        const left = o.total - o.invoiced;
        if (left > 0) toInvoice.set(o.customer_id, (toInvoice.get(o.customer_id) || 0) + left);
      }
      const toCollect = (u) => u.unpaid - (u.received_from === 'payments' ? u.client_credit : 0);
      const finished = (u) => !(u.value && u.value > u.billed) && !toInvoice.get(u.customer_id) && toCollect(u) <= u.billed * TDS_SLACK;
      const recent = [...units.values()].filter((u) => u.recent > 0);
      const left_out = recent.filter(finished).map((u) => u.project);
      return recent
        .filter((u) => !finished(u))
        .sort((a, b) => b.recent - a.recent)
        .slice(0, TOP_PROJECTS)
        .map((u) => ({ ...u, done: u.value ? u.billed / u.value : null, since, to_invoice: toInvoice.get(u.customer_id) || 0, left_out: left_out.join(', ') }));
    },
  },
};
