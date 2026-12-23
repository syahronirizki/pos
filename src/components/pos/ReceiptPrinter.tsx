'use client';

import * as React from 'react';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Printer, Check, Download, Copy, Loader2 } from 'lucide-react';

interface Transaction {
  id: string;
  transactionNumber: string;
  createdAt: Date;
  completedAt: Date | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  serviceCharge: number;
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  items: {
    product: { name: string };
    variant?: { name: string } | null;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    discountAmount: number;
  }[];
  payments: {
    method: string;
    amount: number;
  }[];
  customer?: {
    firstName: string;
    lastName?: string;
    customerCode: string;
  } | null;
  branch: {
    name: string;
    code: string;
    address?: string | null;
    phone?: string | null;
  };
  employee: {
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
}

interface ReceiptPrinterProps {
  transaction: Transaction;
  onClose: () => void;
}

export function ReceiptPrinter({ transaction, onClose }: ReceiptPrinterProps) {
  const [printing, setPrinting] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const handlePrint = () => {
    setPrinting(true);
    // Print only the receipt: render it into a hidden frame and print that
    // frame, instead of window.print() which would print the whole POS page.
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    document.body.appendChild(frame);

    const cleanup = () => {
      frame.remove();
      setPrinting(false);
    };

    frame.onload = () => {
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (!doc || !win) {
        cleanup();
        return;
      }
      doc.open();
      doc.write(generateReceiptHtml());
      doc.close();
      win.focus();
      win.onafterprint = cleanup;
      win.print();
      window.setTimeout(cleanup, 1000);
    };
  };

  const handleDownload = () => {
    // In real app, generate PDF using pdf-lib or similar
    const receiptHtml = generateReceiptHtml();
    const blob = new Blob([receiptHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt-${transaction.transactionNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    const text = generateReceiptText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const generateReceiptText = () => {
    const lines: string[] = [];
    lines.push(transaction.branch.name);
    if (transaction.branch.address) lines.push(transaction.branch.address);
    if (transaction.branch.phone) lines.push(`Tel: ${transaction.branch.phone}`);
    lines.push(formatDate(transaction.completedAt || transaction.createdAt, { dateStyle: 'medium', timeStyle: 'short' }));
    lines.push(`Cashier: ${transaction.employee.firstName} ${transaction.employee.lastName} (${transaction.employee.employeeCode})`);
    lines.push(`Transaction: ${transaction.transactionNumber}`);
    lines.push('--------------------------------');
    if (transaction.customer) {
      lines.push(`Customer: ${transaction.customer.firstName} ${transaction.customer.lastName || ''} (${transaction.customer.customerCode})`);
    }
    transaction.items.forEach((item) => {
      lines.push(`${item.product.name}${item.variant ? ` - ${item.variant.name}` : ''}`);
      lines.push(`${item.quantity} x ${formatCurrency(item.unitPrice)}  ${formatCurrency(item.totalAmount)}`);
      if (item.discountAmount > 0) lines.push(`Discount  -${formatCurrency(item.discountAmount)}`);
    });
    lines.push('--------------------------------');
    lines.push(`Subtotal  ${formatCurrency(transaction.subtotal)}`);
    if (transaction.discountAmount > 0) lines.push(`Discount  -${formatCurrency(transaction.discountAmount)}`);
    lines.push(`Tax (11%)  ${formatCurrency(transaction.taxAmount)}`);
    if (transaction.serviceCharge > 0) lines.push(`Service Charge  ${formatCurrency(transaction.serviceCharge)}`);
    lines.push('--------------------------------');
    lines.push(`TOTAL  ${formatCurrency(transaction.totalAmount)}`);
    transaction.payments.forEach((payment) => {
      lines.push(`${payment.method}  ${formatCurrency(payment.amount)}`);
    });
    if (transaction.changeAmount > 0) lines.push(`Change  ${formatCurrency(transaction.changeAmount)}`);
    lines.push('--------------------------------');
    lines.push('Thank you for shopping with us!');
    return lines.join('\n');
  };

  const generateReceiptHtml = () => {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt - ${transaction.transactionNumber}</title>
        <style>
          body { font-family: 'Courier New', monospace; font-size: 12px; max-width: 300px; margin: 0 auto; padding: 20px; }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .flex { display: flex; justify-content: space-between; }
          .border-top { border-top: 1px dashed #000; padding-top: 8px; margin-top: 8px; }
          .border-bottom { border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px; }
          .bold { font-weight: bold; }
          .large { font-size: 14px; }
        </style>
      </head>
      <body>
        ${generateReceiptContent()}
      </body>
      </html>
    `;
  };

  const generateReceiptContent = () => {
    let html = `
      <div class="text-center border-bottom mb-4">
        <h2 class="bold large">${transaction.branch.name}</h2>
        ${transaction.branch.address ? `<p>${transaction.branch.address}</p>` : ''}
        ${transaction.branch.phone ? `<p>Tel: ${transaction.branch.phone}</p>` : ''}
        <p class="text-xs">${formatDate(transaction.completedAt || transaction.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</p>
        <p class="text-xs">Cashier: ${transaction.employee.firstName} ${transaction.employee.lastName} (${transaction.employee.employeeCode})</p>
        <p class="text-xs">Transaction: ${transaction.transactionNumber}</p>
      </div>
    `;

    if (transaction.customer) {
      html += `
        <div class="mb-4">
          <p class="bold">Customer: ${transaction.customer.firstName} ${transaction.customer.lastName || ''}</p>
          <p class="text-xs">${transaction.customer.customerCode}</p>
        </div>
      `;
    }

    html += `<div class="border-bottom mb-2"></div>`;

    transaction.items.forEach((item) => {
      html += `
        <div class="mb-2">
          <div class="flex">
            <span>${item.product.name}${item.variant ? ` - ${item.variant.name}` : ''}</span>
          </div>
          <div class="flex">
            <span>${item.quantity} × ${formatCurrency(item.unitPrice)}</span>
            <span class="text-right">${formatCurrency(item.totalAmount)}</span>
          </div>
          ${item.discountAmount > 0 ? `
            <div class="flex text-red-600">
              <span>Discount</span>
              <span class="text-right">-${formatCurrency(item.discountAmount)}</span>
            </div>
          ` : ''}
        </div>
      `;
    });

    html += `<div class="border-top border-bottom my-2"></div>`;

    html += `
      <div class="flex mb-1"><span>Subtotal</span><span class="text-right">${formatCurrency(transaction.subtotal)}</span></div>
      ${transaction.discountAmount > 0 ? `<div class="flex mb-1 text-green-600"><span>Discount</span><span class="text-right">-${formatCurrency(transaction.discountAmount)}</span></div>` : ''}
      <div class="flex mb-1"><span>Tax (11%)</span><span class="text-right">${formatCurrency(transaction.taxAmount)}</span></div>
      ${transaction.serviceCharge > 0 ? `<div class="flex mb-1"><span>Service Charge</span><span class="text-right">${formatCurrency(transaction.serviceCharge)}</span></div>` : ''}
    `;

    html += `<div class="border-top mt-2 mb-2"></div>`;
    html += `<div class="flex bold large mb-2"><span>TOTAL</span><span class="text-right">${formatCurrency(transaction.totalAmount)}</span></div>`;

    transaction.payments.forEach((payment) => {
      html += `<div class="flex mb-1"><span>${payment.method}</span><span class="text-right">${formatCurrency(payment.amount)}</span></div>`;
    });

    if (transaction.changeAmount > 0) {
      html += `<div class="flex mb-1 text-green-600"><span>Change</span><span class="text-right">${formatCurrency(transaction.changeAmount)}</span></div>`;
    }

    html += `
      <div class="border-top mt-4 text-center text-xs">
        <p>Thank you for shopping with us!</p>
        <p>Please keep this receipt for warranty/returns</p>
      </div>
    `;

    return html;
  };

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent className="max-w-md">
        <SheetHeader className="text-left">
          <SheetTitle>Receipt</SheetTitle>
          <p className="text-sm text-muted-foreground">{transaction.transactionNumber}</p>
        </SheetHeader>

        <div className="pos-receipt-print" style={{ fontFamily: 'monospace', fontSize: '12px', lineHeight: '1.5' }}>
          <div className="text-center border-b border-black pb-4 mb-4">
            <h2 className="text-lg font-bold mb-1">{transaction.branch.name}</h2>
            {transaction.branch.address && <p className="text-xs">{transaction.branch.address}</p>}
            {transaction.branch.phone && <p className="text-xs">Tel: {transaction.branch.phone}</p>}
            <p className="text-xs mt-2">{formatDate(transaction.completedAt || transaction.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</p>
            <p className="text-xs">Cashier: {transaction.employee.firstName} {transaction.employee.lastName} ({transaction.employee.employeeCode})</p>
            <p className="text-xs">Transaction: {transaction.transactionNumber}</p>
          </div>

          {transaction.customer && (
            <div className="mb-4 text-xs">
              <p className="font-bold">Customer: {transaction.customer.firstName} {transaction.customer.lastName || ''}</p>
              <p>{transaction.customer.customerCode}</p>
            </div>
          )}

          <div className="border-b border-black mb-2"></div>

          {transaction.items.map((item, index) => (
            <div key={index} className="mb-2">
              <div className="flex justify-between">
                <span>{item.product.name}{item.variant && ` - ${item.variant.name}`}</span>
              </div>
              <div className="flex justify-between">
                <span>{item.quantity} × {formatCurrency(item.unitPrice)}</span>
                <span>{formatCurrency(item.totalAmount)}</span>
              </div>
              {item.discountAmount > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Discount</span>
                  <span>-{formatCurrency(item.discountAmount)}</span>
                </div>
              )}
            </div>
          ))}

          <div className="border-t border-black mt-2 mb-2"></div>

          <div className="flex justify-between mb-1"><span>Subtotal</span><span>{formatCurrency(transaction.subtotal)}</span></div>
          {transaction.discountAmount > 0 && (
            <div className="flex justify-between mb-1 text-green-600"><span>Discount</span><span>-{formatCurrency(transaction.discountAmount)}</span></div>
          )}
          <div className="flex justify-between mb-1"><span>Tax (11%)</span><span>{formatCurrency(transaction.taxAmount)}</span></div>
          {transaction.serviceCharge > 0 && (
            <div className="flex justify-between mb-1"><span>Service Charge</span><span>{formatCurrency(transaction.serviceCharge)}</span></div>
          )}

          <div className="border-t border-black mt-2 mb-2"></div>
          <div className="flex justify-between text-lg font-bold mb-2"><span>TOTAL</span><span>{formatCurrency(transaction.totalAmount)}</span></div>

          {transaction.payments.map((payment, index) => (
            <div key={index} className="flex justify-between mb-1">
              <span>{payment.method}</span>
              <span>{formatCurrency(payment.amount)}</span>
            </div>
          ))}

          {transaction.changeAmount > 0 && (
            <div className="flex justify-between mb-1 text-green-600"><span>Change</span><span>{formatCurrency(transaction.changeAmount)}</span></div>
          )}

          <div className="border-t border-black mt-4 text-center text-xs">
            <p>Thank you for shopping with us!</p>
            <p>Please keep this receipt for warranty/returns</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
          <Button variant="outline" className="flex-1" onClick={handleDownload}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            Download
          </Button>
          <Button variant="outline" className="flex-1" onClick={handleCopy} aria-live="polite">
            {copied ? <Check className="mr-2 h-4 w-4 text-green-600" aria-hidden="true" /> : <Copy className="mr-2 h-4 w-4" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy text'}
          </Button>
          <Button variant="default" className="flex-1" onClick={handlePrint} disabled={printing}>
            {printing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Printer className="mr-2 h-4 w-4" aria-hidden="true" />}
            {printing ? 'Printing…' : 'Print receipt'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}