import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, FileText, Lock, RefreshCw, ShieldCheck } from 'lucide-react';

const LegalDocumentShell: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, icon, children }) => {
  const { pathname } = useLocation();
  const navLinks = [
    { to: '/privacy', label: 'Privacy Policy' },
    { to: '/terms', label: 'Terms & Conditions' },
    { to: '/refund-policy', label: 'Refund Policy' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100/80 via-slate-50 to-indigo-100/80 py-6 px-4 sm:py-10">
      <div className="max-w-3xl mx-auto bg-white border border-sky-200/80 rounded-2xl shadow-lg overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#0f2942] via-sky-500 to-emerald-500" />

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0f2942] to-[#0284c7] flex items-center justify-center text-white shrink-0 shadow-xs">
                {icon}
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">{title}</h1>
                <p className="text-xs text-slate-500">{subtitle}</p>
              </div>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0f2942] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {navLinks.map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    active
                      ? 'bg-[#0f2942] text-white border-[#0f2942]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">{children}</div>
        </div>
      </div>
    </div>
  );
};

export const PrivacyPolicyPage: React.FC = () => (
  <LegalDocumentShell
    title="Privacy Policy"
    subtitle="EasyInvoice / SmartGST ERP · Effective Date: December 2026"
    icon={<ShieldCheck className="w-6 h-6" />}
  >
    <p className="text-xs sm:text-sm text-slate-600">
      This Privacy Policy explains how <strong>EasyInvoice (SmartGST ERP)</strong> collects, uses,
      stores, and protects information when shop owners, businesses, and staff members use our
      billing, inventory, GST reporting, and accounting platform.
    </p>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">1. Information We Collect</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>
          <strong>Account &amp; Profile Details:</strong> Full name, username, email address,
          mobile number, and encrypted login credentials.
        </li>
        <li>
          <strong>Business &amp; Tax Information:</strong> Business name, business category,
          GSTIN, billing address, state/state code, bank details, company logo, and UPI ID
          used for invoice payment QR codes.
        </li>
        <li>
          <strong>Invoices &amp; Ledger Records:</strong> Customer and supplier details,
          products, sales/purchase invoices, quotations, estimates, expenses, receipts, and
          payment records entered by you.
        </li>
      </ul>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">2. How We Use Your Data</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>To generate GST and Non-GST invoices, consolidated PDFs, ledgers, and tax summaries.</li>
        <li>To create dynamic UPI payment QR codes and optional WhatsApp share links triggered by you.</li>
        <li>To manage workspace access, subscription plans, audit logs, and database backups.</li>
        <li>We <strong>never sell, rent, or trade</strong> your business or customer data to third parties.</li>
      </ul>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942] inline-flex items-center gap-1.5">
        <Lock className="w-4 h-4 text-sky-600" /> 3. Security &amp; Tenant Isolation
      </h2>
      <p className="text-xs sm:text-sm text-slate-600">
        Each registered business operates in an isolated workspace scoped by its company ID.
        Passwords are stored using strong one-way hashing (bcrypt), sessions are secured via
        signed JWT tokens, and production traffic is protected over HTTPS/TLS encryption.
      </p>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">4. Browser Storage &amp; PWA Caching</h2>
      <p className="text-xs sm:text-sm text-slate-600">
        We use browser <code className="px-1 py-0.5 bg-slate-100 rounded text-xs">localStorage</code> solely
        to keep you signed in, remember your active company/financial year, and retain invoice
        print preferences. If installed as a PWA, static interface assets are cached locally for
        faster loading.
      </p>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">5. Data Export, Retention &amp; Deletion</h2>
      <p className="text-xs sm:text-sm text-slate-600">
        You retain full ownership of your business records. Company administrators can export
        masters, reports, PDFs, and backups directly from the platform at any time, or permanently
        delete their user account or entire business workspace from <strong>My Profile → Delete Account</strong>.
      </p>
    </section>

    <section className="p-3.5 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-600">
      <strong className="text-[#0f2942]">Questions or Privacy Requests?</strong> Contact your
      EasyInvoice / Fourise platform administrator via the support channel provided with your account.
    </section>
  </LegalDocumentShell>
);

export const TermsConditionsPage: React.FC = () => (
  <LegalDocumentShell
    title="Terms & Conditions"
    subtitle="EasyInvoice / SmartGST ERP · Effective Date: December 2026"
    icon={<FileText className="w-6 h-6" />}
  >
    <p className="text-xs sm:text-sm text-slate-600">
      By accessing or creating an account on <strong>EasyInvoice (SmartGST ERP)</strong>, you agree to
      be bound by these Terms &amp; Conditions on behalf of yourself and the business you represent.
    </p>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">1. Authorized Business Use</h2>
      <p className="text-xs sm:text-sm text-slate-600">
        EasyInvoice provides billing, inventory management, ledger accounting, and GST preparation tools
        for lawful commercial operations. You agree not to misuse the platform, attempt unauthorized
        cross-tenant access, or disrupt platform infrastructure.
      </p>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">2. Accounts &amp; Staff Access</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>You are responsible for maintaining the confidentiality of your username and password.</li>
        <li>Company administrators are responsible for all staff users, permissions, and entries recorded under their workspace.</li>
      </ul>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">3. Subscriptions, Trials &amp; Plan Limits</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>New businesses may receive a 14-day free trial before selecting a Monthly or Yearly subscription plan.</li>
        <li>Plan quotas (such as monthly invoice counts, staff user limits, or advanced import/export tools) apply according to the active subscription tier.</li>
        <li>Accounts with expired or suspended subscriptions may have write access paused until renewed.</li>
      </ul>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">4. GST &amp; Tax Compliance Responsibility</h2>
      <p className="text-xs sm:text-sm text-slate-600">
        EasyInvoice assists with GST calculations (CGST/SGST slabs, HSN summaries, and GSTR-3B
        preparation reports), but is not a government portal or chartered tax advisor. You remain
        solely responsible for verifying your GSTIN, HSN codes, tax rates, invoice numbering, and
        official statutory filings.
      </p>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">5. Service Availability &amp; Liability</h2>
      <p className="text-xs sm:text-sm text-slate-600">
        We strive for reliable uptime and regular backups; however, the software is provided on an
        &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo; basis. To the maximum extent permitted by law, EasyInvoice / Fourise
        shall not be liable for indirect, incidental, or consequential business losses.
      </p>
    </section>

    <section className="p-3.5 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-600">
      <strong className="text-[#0f2942]">Governing Law:</strong> These terms are governed by the laws
      of India, and any disputes shall be subject to competent courts in India.
    </section>
  </LegalDocumentShell>
);

export const RefundPolicyPage: React.FC = () => (
  <LegalDocumentShell
    title="Refund & Cancellation Policy"
    subtitle="EasyInvoice / SmartGST ERP · Effective Date: December 2026"
    icon={<RefreshCw className="w-6 h-6" />}
  >
    <p className="text-xs sm:text-sm text-slate-600">
      This Refund &amp; Cancellation Policy outlines how subscription cancellations and refund
      requests are handled for <strong>EasyInvoice (SmartGST ERP)</strong> plans.
    </p>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">1. 14-Day Free Trial</h2>
      <p className="text-xs sm:text-sm text-slate-600">
        Every newly registered business starts with a <strong>14-day free trial</strong> so you can
        evaluate billing, PDF templates, UPI QR codes, ledgers, and inventory workflows before making
        any paid commitment.
      </p>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">2. Plan Cancellation</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>You may choose not to renew your Monthly or Yearly subscription at any time before the next billing cycle.</li>
        <li>Your workspace remains active with access to your bills and exports until the end of the already paid period.</li>
      </ul>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">3. Eligible Refund Cases</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>
          <strong>Duplicate or Accidental Double Payment:</strong> Verified duplicate charges for the
          same billing cycle are 100% refundable.
        </li>
        <li>
          <strong>7-Day Technical Failure Guarantee:</strong> If a verified critical platform defect
          prevents core billing usage within 7 days of purchase and our support team cannot resolve it
          within a reasonable timeframe, a full refund will be issued.
        </li>
      </ul>
    </section>

    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-[#0f2942]">4. Non-Refundable Cases</h2>
      <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-600">
        <li>Partial or unused days after the initial 7-day window on active Monthly or Yearly plans.</li>
        <li>Promotional, discounted-100%, or coupon-activated free subscriptions.</li>
        <li>Accounts suspended or terminated due to violation of our Terms &amp; Conditions.</li>
      </ul>
    </section>

    <section className="p-3.5 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-600">
      <strong className="text-[#0f2942]">Processing Time:</strong> Approved refunds are credited back
      to your original payment method (UPI / Bank Transfer / Card) within <strong>5–7 business days</strong>.
      To request a refund, share your business name, payment reference ID, and date with EasyInvoice / Fourise support.
    </section>
  </LegalDocumentShell>
);
