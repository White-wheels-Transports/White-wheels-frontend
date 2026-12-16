import { apiClient } from './client';

/** `refund`: a refund receipt (money sent back to the customer). */
export type ReceiptStatus = 'part_payment' | 'paid_in_full' | 'refund';
export type InvoiceStatus = 'unpaid' | 'part_paid' | 'paid' | 'cancelled';
export type EmailStatus = 'pending' | 'sent' | 'no_email' | 'failed';

export interface DocumentCustomer {
  name: string;
  email: string | null;
  phone: string | null;
  userId: string | null;
}

export interface Receipt {
  id: string;
  number: string;
  bookingId: string;
  bookingReference: string;
  paymentReference: string;
  customer: DocumentCustomer;
  totalKobo: number;
  amountKobo: number;
  paidToDateKobo: number;
  balanceKobo: number;
  balanceDueAt: string | null;
  method: string;
  paidAt: string;
  status: ReceiptStatus;
  /** Refund receipts only: everything refunded on the booking so far. */
  refundedToDateKobo: number;
  /** The PDF has been drawn (a fresh receipt takes a few seconds). */
  ready: boolean;
  email: { status: EmailStatus; to: string | null; sentAt: string | null; lastError: string | null; sends: number };
  createdAt: string;
}

export interface Invoice {
  id: string;
  number: string;
  bookingId: string;
  bookingReference: string;
  customer: DocumentCustomer;
  totalKobo: number;
  paidKobo: number;
  balanceKobo: number;
  balanceDueAt: string | null;
  status: InvoiceStatus;
  ready: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BookingDocuments {
  invoice: Invoice | null;
  receipts: Receipt[];
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type JobStatus = 'pending' | 'running' | 'done' | 'failed' | 'cancelled';
export interface Job {
  id: string;
  type: string;
  key: string;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  runAt: string;
  lastError: string | null;
  bookingId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
export interface JobOverview {
  items: Job[];
  counts: Record<JobStatus, number>;
  mail: { day: string; sent: number; limit: number };
}

export const documentKeys = {
  booking: (id: string) => ['documents', 'booking', id] as const,
  adminBooking: (id: string) => ['documents', 'admin-booking', id] as const,
  receipts: (q: Record<string, unknown>) => ['documents', 'receipts', q] as const,
  invoices: (q: Record<string, unknown>) => ['documents', 'invoices', q] as const,
  jobs: (status: string) => ['documents', 'jobs', status] as const,
};

/** True while any receipt or the invoice is still being drawn (poll until ready). */
export const documentsPending = (d: BookingDocuments | undefined) =>
  !!d && (d.receipts.some((r) => !r.ready) || (d.invoice !== null && !d.invoice.ready));

// ------------------------------------------------------------------ customer

export async function getBookingDocuments(bookingId: string): Promise<BookingDocuments> {
  const { data } = await apiClient.get<{ data: BookingDocuments }>(`/api/v1/bookings/${bookingId}/documents`);
  return data.data;
}

/** Downloads a PDF through the API (it needs the signed-in session, so a plain link won't do). */
async function savePdf(path: string, fileName: string): Promise<void> {
  const res = await apiClient.get<Blob>(path, { responseType: 'blob' });
  const header = String(res.headers['content-disposition'] ?? '');
  const name = /filename="?([^";]+)"?/i.exec(header)?.[1] ?? fileName;
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const downloadReceipt = (r: Pick<Receipt, 'id' | 'number'>, asStaff = false) =>
  savePdf(`/api/v1/${asStaff ? 'admin' : 'documents'}/receipts/${r.id}/pdf`, `White-Wheels-Receipt-${r.number}.pdf`);

export const downloadInvoice = (i: Pick<Invoice, 'id' | 'number'>, asStaff = false) =>
  savePdf(`/api/v1/${asStaff ? 'admin' : 'documents'}/invoices/${i.id}/pdf`, `White-Wheels-Invoice-${i.number}.pdf`);

// ------------------------------------------------------------------ staff

export async function getAdminBookingDocuments(bookingId: string): Promise<BookingDocuments> {
  const { data } = await apiClient.get<{ data: BookingDocuments }>(`/api/v1/admin/bookings/${bookingId}/documents`);
  return data.data;
}

export interface ReceiptQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: ReceiptStatus | '';
  emailStatus?: EmailStatus | '';
}
export async function searchReceipts(q: ReceiptQuery): Promise<Paginated<Receipt>> {
  const { data } = await apiClient.get<{ data: Paginated<Receipt> }>('/api/v1/admin/receipts', { params: clean(q) });
  return data.data;
}

export interface InvoiceQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: InvoiceStatus | '';
}
export async function searchInvoices(q: InvoiceQuery): Promise<Paginated<Invoice>> {
  const { data } = await apiClient.get<{ data: Paginated<Invoice> }>('/api/v1/admin/invoices', { params: clean(q) });
  return data.data;
}

export async function resendReceipt(id: string): Promise<Receipt> {
  const { data } = await apiClient.post<{ data: Receipt }>(`/api/v1/admin/receipts/${id}/resend`);
  return data.data;
}

export async function listJobs(status: JobStatus | 'all' = 'failed'): Promise<JobOverview> {
  const { data } = await apiClient.get<{ data: JobOverview }>('/api/v1/admin/jobs', {
    params: status === 'all' ? {} : { status },
  });
  return data.data;
}

export async function retryJob(id: string): Promise<Job> {
  const { data } = await apiClient.post<{ data: Job }>(`/api/v1/admin/jobs/${id}/retry`);
  return data.data;
}

const clean = (q: object) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined));

// ------------------------------------------------------------------ labels

export const RECEIPT_STATUS_LABEL: Record<ReceiptStatus, string> = {
  part_payment: 'Part payment',
  paid_in_full: 'Paid in full',
  refund: 'Refund',
};
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  unpaid: 'Unpaid',
  part_paid: 'Part paid',
  paid: 'Paid',
  cancelled: 'Cancelled',
};
export const EMAIL_STATUS_LABEL: Record<EmailStatus, string> = {
  pending: 'Sending',
  sent: 'Emailed',
  no_email: 'No email address',
  failed: 'Email failed',
};
export const JOB_LABEL: Record<string, string> = {
  'receipt.render': 'Draw receipt PDF',
  'receipt.email': 'Email receipt',
  'invoice.sync': 'Update invoice',
  'balance.reminder': 'Balance reminder email',
  'refund.processed': 'Refund notice and receipt',
  'assignment.notify': 'Driver details to customer',
  'assignments.release': 'Free drivers and vehicles',
  'chat.handover': 'Hand paid customer to staff chat',
  'chat.note': 'Note in the customer chat',
  'chat.queue-alert': 'Customer waiting alert',
  'notification.deliver': 'Notification bell update',
};
