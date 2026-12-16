import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatINR } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Button, InputField, Modal } from './UI';

export interface PaymentReminderTarget {
  customerId?: string;
  customerName: string;
  phone?: string;
  amount: number;
  invoiceNumber?: string;
  billCount?: number;
}

function buildReminderDraft(
  target: PaymentReminderTarget,
  companyName: string,
  upiId: string,
  upiName: string,
  tone: 'polite' | 'urgent',
): string {
  const amt = Number(target.amount || 0).toFixed(2);
  const ref = target.invoiceNumber
    ? ` against Invoice ${target.invoiceNumber}`
    : target.billCount && target.billCount > 1
      ? ` across ${target.billCount} pending bills`
      : '';
  const upiBlock = upiId
    ? `\n\nPay directly via UPI: ${upiId}${upiName ? ` (${upiName})` : ''}`
    : '';

  if (tone === 'urgent') {
    return `Namaste ${target.customerName},\n\nPayment of INR ${amt} is overdue${ref} with ${companyName}. Kindly clear the pending balance today so we can keep your account updated.${upiBlock}\n\nPlease share payment confirmation once done.`;
  }
  return `Hello ${target.customerName},\n\nThis is a friendly payment reminder from ${companyName}. An amount of INR ${amt} is pending${ref}.\n\nKindly arrange payment at your earliest convenience.${upiBlock}\n\nThank you!`;
}

export const PaymentReminderModal: React.FC<{
  target: PaymentReminderTarget | null;
  onClose: () => void;
}> = ({ target, onClose }) => {
  const qc = useQueryClient();
  const { activeCompany } = useAuth();
  const [phone, setPhone] = useState('');
  const [tone, setTone] = useState<'polite' | 'urgent'>('polite');
  const [message, setMessage] = useState('');
  const [savePhone, setSavePhone] = useState(true);
  const [errMsg, setErrMsg] = useState('');
  const [sentUrl, setSentUrl] = useState('');

  const companyName = activeCompany?.name || 'our business';
  const upiId = (activeCompany?.upiId || '').trim();
  const upiName = (activeCompany?.upiName || '').trim();

  useEffect(() => {
    if (!target) return;
    setPhone(target.phone || '');
    setTone('polite');
    setMessage(buildReminderDraft(target, companyName, upiId, upiName, 'polite'));
    setSavePhone(!target.phone);
    setErrMsg('');
    setSentUrl('');
  }, [target, companyName, upiId, upiName]);

  const handleToneChange = (nextTone: 'polite' | 'urgent') => {
    setTone(nextTone);
    if (target) {
      setMessage(buildReminderDraft(target, companyName, upiId, upiName, nextTone));
    }
  };

  const sendMut = useMutation({
    mutationFn: async () => {
      if (!target) throw new Error('No customer selected');
      setErrMsg('');
      const cleanPhone = phone.trim();
      if (savePhone && target.customerId && cleanPhone && cleanPhone !== (target.phone || '').trim()) {
        try {
          await api.put(`/customers/${target.customerId}`, { whatsappNo: cleanPhone });
          qc.invalidateQueries({ queryKey: ['customers'] });
          qc.invalidateQueries({ queryKey: ['customers-dropdown'] });
          qc.invalidateQueries({ queryKey: ['outstanding-bills'] });
        } catch {
          // non-fatal if customer phone update fails
        }
      }
      const { data } = await api.post('/accounts/whatsapp-reminder', {
        customerId: target.customerId || undefined,
        customerName: target.customerName,
        phone: cleanPhone,
        amount: target.amount,
        invoiceNumber: target.invoiceNumber || '',
        billCount: target.billCount,
        customMessage: message,
      });
      return data;
    },
    onSuccess: (res) => {
      if (res.whatsappUrl) {
        setSentUrl(res.whatsappUrl);
        window.open(res.whatsappUrl, '_blank');
      }
    },
    onError: (err: any) => {
      setErrMsg(err?.response?.data?.message || err?.message || 'Failed to prepare WhatsApp reminder');
    },
  });

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`WhatsApp Payment Reminder · ${target?.customerName || ''}`}
      maxWidth="max-w-md"
    >
      {target && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200 flex items-center justify-between text-xs">
            <div>
              <div className="text-rose-700 font-semibold">Pending Udhaar / Balance Due</div>
              <div className="text-slate-600">
                {target.invoiceNumber
                  ? `Invoice ${target.invoiceNumber}`
                  : target.billCount && target.billCount > 1
                    ? `${target.billCount} unpaid bills`
                    : 'Total Ledger Balance'}
              </div>
            </div>
            <div className="text-base font-bold text-rose-700">{formatINR(target.amount)}</div>
          </div>

          <InputField
            label="Customer WhatsApp / Mobile Number *"
            placeholder="e.g. 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          {target.customerId && phone.trim() && phone.trim() !== (target.phone || '').trim() && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={savePhone}
                onChange={(e) => setSavePhone(e.target.checked)}
              />
              Save this WhatsApp number to customer profile
            </label>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">Message Template</span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleToneChange('polite')}
                  className={`px-2.5 py-0.5 rounded-md font-medium cursor-pointer transition ${
                    tone === 'polite' ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  Polite
                </button>
                <button
                  type="button"
                  onClick={() => handleToneChange('urgent')}
                  className={`px-2.5 py-0.5 rounded-md font-medium cursor-pointer transition ${
                    tone === 'urgent' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  Urgent
                </button>
              </div>
            </div>
            <textarea
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
            />
          </div>

          {errMsg && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{errMsg}</div>
          )}

          {sentUrl && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
              <span>WhatsApp reminder ready!</span>
              <a href={sentUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                Open WhatsApp Chat
              </a>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              disabled={sendMut.isPending}
              onClick={() => sendMut.mutate()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <MessageCircle className="w-4 h-4" />
              {sendMut.isPending ? 'Opening...' : 'Send via WhatsApp'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
