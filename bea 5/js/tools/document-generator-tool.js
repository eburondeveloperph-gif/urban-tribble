import { Logger } from '../utils/logger.js';

const STORAGE_KEY_PREFIX = 'beatrice_document_artifact_';

function escapeHTML(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function safeSlug(value) {
    return String(value || 'document')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'document';
}

function money(value) {
    const n = Number(value || 0);
    return new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format(Number.isFinite(n) ? n : 0);
}

function buildDocumentModel(args = {}) {
    const type = args.documentType || 'contract';
    const companyName = args.companyName || 'Eburon Business Services BV';
    const counterpartyName = args.counterpartyName || args.clientName || 'Colruyt Group NV';
    const title = args.title || (
        type === 'invoice' ? `Invoice - ${companyName}` :
        type === 'nda' ? `Mutual Non-Disclosure Agreement` :
        type === 'legal_notice' ? `Formal Business Notice` :
        type === 'proposal' ? `Business Proposal` :
        `Supplier Services Agreement`
    );
    const today = new Date().toISOString().slice(0, 10);
    const amount = args.amount || 1250;
    const vatRate = args.vatRate ?? 21;
    const vatAmount = Number(amount) * Number(vatRate) / 100;
    const total = Number(amount) + vatAmount;
    const items = Array.isArray(args.items) && args.items.length ? args.items : [
        { description: 'Business advisory and implementation services', quantity: 1, unitPrice: amount }
    ];

    return {
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        artifactType: 'document_artifact',
        documentType: type,
        title,
        filenameBase: safeSlug(`${type}-${companyName}-${today}`),
        createdAt: new Date().toISOString(),
        companyName,
        counterpartyName,
        jurisdiction: args.jurisdiction || 'Belgium / European Union',
        language: args.language || 'English',
        signatoryName: args.signatoryName || 'Managing Director',
        contractPurpose: args.contractPurpose || 'professional services, implementation support, and business operations assistance',
        effectiveDate: args.effectiveDate || today,
        dueDate: args.dueDate || today,
        invoiceNumber: args.invoiceNumber || `BE-${today.replaceAll('-', '')}-001`,
        vatNumber: args.vatNumber || 'BE0400378485',
        amount: Number(amount),
        vatRate: Number(vatRate),
        vatAmount,
        total,
        items,
        notes: args.notes || 'Prepared as a business-ready draft. Review before official signing or submission.',
    };
}

function renderContract(model) {
    return `
        <section class="doc-section">
            <h2>1. Parties</h2>
            <p>This agreement is made between <strong>${escapeHTML(model.companyName)}</strong> and <strong>${escapeHTML(model.counterpartyName)}</strong>.</p>
        </section>
        <section class="doc-section">
            <h2>2. Scope of Services</h2>
            <p>The supplier shall provide ${escapeHTML(model.contractPurpose)} in a professional and commercially reasonable manner.</p>
        </section>
        <section class="doc-section grid-two">
            <div><h2>3. Effective Date</h2><p>${escapeHTML(model.effectiveDate)}</p></div>
            <div><h2>4. Jurisdiction</h2><p>${escapeHTML(model.jurisdiction)}</p></div>
        </section>
        <section class="doc-section">
            <h2>5. Commercial Terms</h2>
            <p>Fees, milestones, confidentiality, data protection, intellectual property, and termination terms shall be handled according to the schedule agreed by both parties.</p>
        </section>
        <section class="doc-section">
            <h2>6. Belgian / EU Signature Readiness</h2>
            <p>For higher-risk business contracts, the signing workflow may use an advanced or qualified electronic signature depending on legal and counterparty requirements.</p>
        </section>
        <section class="signature-grid">
            <div><span>For ${escapeHTML(model.companyName)}</span><strong>${escapeHTML(model.signatoryName)}</strong><em>Date: ____________</em></div>
            <div><span>For ${escapeHTML(model.counterpartyName)}</span><strong>Authorized Signatory</strong><em>Date: ____________</em></div>
        </section>`;
}

function renderInvoice(model) {
    const rows = model.items.map((item) => {
        const qty = Number(item.quantity || 1);
        const unit = Number(item.unitPrice || 0);
        return `<tr><td>${escapeHTML(item.description)}</td><td>${qty}</td><td>${money(unit)}</td><td>${money(qty * unit)}</td></tr>`;
    }).join('');
    return `
        <section class="invoice-meta">
            <div><span>Invoice No.</span><strong>${escapeHTML(model.invoiceNumber)}</strong></div>
            <div><span>Issue Date</span><strong>${escapeHTML(model.effectiveDate)}</strong></div>
            <div><span>Due Date</span><strong>${escapeHTML(model.dueDate)}</strong></div>
            <div><span>VAT No.</span><strong>${escapeHTML(model.vatNumber)}</strong></div>
        </section>
        <section class="doc-section grid-two">
            <div><h2>From</h2><p>${escapeHTML(model.companyName)}<br>Belgium</p></div>
            <div><h2>Bill To</h2><p>${escapeHTML(model.counterpartyName)}<br>Belgium / EU</p></div>
        </section>
        <table class="doc-table"><thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
        <section class="totals"><div><span>Subtotal</span><strong>${money(model.amount)}</strong></div><div><span>VAT ${model.vatRate}%</span><strong>${money(model.vatAmount)}</strong></div><div class="grand"><span>Total Due</span><strong>${money(model.total)}</strong></div></section>
        <section class="doc-section"><h2>Payment Note</h2><p>${escapeHTML(model.notes)}</p></section>`;
}

function renderNda(model) {
    return `
        <section class="doc-section"><h2>Confidential Information</h2><p>Each party may receive commercial, technical, financial, operational, or strategic information that is confidential by nature or marked confidential.</p></section>
        <section class="doc-section"><h2>Obligations</h2><p>Each party shall protect confidential information with reasonable care, use it only for the business purpose, and limit disclosure to representatives who need access.</p></section>
        <section class="doc-section"><h2>Term</h2><p>This NDA begins on ${escapeHTML(model.effectiveDate)} and remains effective for three years unless a different period is agreed in writing.</p></section>
        <section class="doc-section"><h2>Jurisdiction</h2><p>${escapeHTML(model.jurisdiction)}</p></section>
        <section class="signature-grid"><div><span>${escapeHTML(model.companyName)}</span><strong>${escapeHTML(model.signatoryName)}</strong><em>Date: ____________</em></div><div><span>${escapeHTML(model.counterpartyName)}</span><strong>Authorized Signatory</strong><em>Date: ____________</em></div></section>`;
}

function renderGeneric(model) {
    return `
        <section class="doc-section"><h2>Business Context</h2><p>${escapeHTML(model.companyName)} prepared this document for ${escapeHTML(model.counterpartyName)}.</p></section>
        <section class="doc-section"><h2>Purpose</h2><p>${escapeHTML(model.contractPurpose)}</p></section>
        <section class="doc-section"><h2>Required Action</h2><p>Review the document, confirm the commercial facts, and approve the final version before use.</p></section>
        <section class="doc-section"><h2>Notes</h2><p>${escapeHTML(model.notes)}</p></section>`;
}

function renderBody(model) {
    if (model.documentType === 'invoice') return renderInvoice(model);
    if (model.documentType === 'nda') return renderNda(model);
    if (model.documentType === 'contract') return renderContract(model);
    return renderGeneric(model);
}

function renderFullHtml(model) {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHTML(model.title)}</title>
<style>
:root { --ink:#111827; --muted:#6b7280; --line:#e5e7eb; --brand:#111827; --accent:#2563eb; --paper:#ffffff; --soft:#f8fafc; }
* { box-sizing:border-box; }
body { margin:0; background:#eef2f7; color:var(--ink); font-family: Inter, Arial, Helvetica, sans-serif; line-height:1.55; }
.document-page { width:min(920px, 100%); margin:0 auto; background:var(--paper); min-height:100vh; padding:56px; box-shadow:0 30px 80px rgba(15,23,42,.18); }
.doc-hero { border-bottom:3px solid var(--brand); padding-bottom:28px; margin-bottom:30px; display:flex; justify-content:space-between; gap:24px; align-items:flex-start; }
.doc-kicker { color:var(--accent); text-transform:uppercase; letter-spacing:.16em; font-size:12px; font-weight:800; }
h1 { margin:6px 0 10px; font-size:38px; line-height:1.06; letter-spacing:-.04em; }
.doc-meta { color:var(--muted); font-size:14px; }
.doc-badge { border:1px solid var(--line); border-radius:18px; padding:14px 16px; min-width:180px; background:var(--soft); text-align:right; }
.doc-badge strong { display:block; font-size:15px; }
.doc-section { margin:22px 0; padding:20px; border:1px solid var(--line); border-radius:20px; background:#fff; }
.doc-section h2 { margin:0 0 8px; font-size:16px; letter-spacing:-.01em; }
.doc-section p { margin:0; }
.grid-two { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
.invoice-meta { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin:24px 0; }
.invoice-meta div, .totals div { border:1px solid var(--line); border-radius:16px; padding:14px; background:var(--soft); }
.invoice-meta span, .totals span { display:block; color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.08em; }
.invoice-meta strong, .totals strong { display:block; margin-top:4px; }
.doc-table { width:100%; border-collapse:separate; border-spacing:0; overflow:hidden; border:1px solid var(--line); border-radius:18px; margin:24px 0; }
.doc-table th, .doc-table td { padding:14px 16px; border-bottom:1px solid var(--line); text-align:left; }
.doc-table th { background:#111827; color:#fff; font-size:13px; text-transform:uppercase; letter-spacing:.08em; }
.doc-table tr:last-child td { border-bottom:0; }
.totals { width:min(360px, 100%); margin-left:auto; display:grid; gap:10px; }
.totals .grand { background:#111827; color:#fff; }
.signature-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px; margin-top:34px; }
.signature-grid div { border:1px dashed #9ca3af; border-radius:18px; padding:20px; min-height:150px; display:flex; flex-direction:column; justify-content:flex-end; gap:8px; }
.signature-grid span { color:var(--muted); }
.signature-grid strong { border-top:1px solid #111827; padding-top:10px; }
.signature-grid em { color:var(--muted); font-style:normal; font-size:13px; }
.doc-footer { margin-top:34px; color:var(--muted); font-size:12px; border-top:1px solid var(--line); padding-top:18px; }
@media print { body { background:#fff; } .document-page { box-shadow:none; padding:36px; } }
@media (max-width:720px) { .document-page{padding:28px;} .doc-hero,.grid-two,.signature-grid{grid-template-columns:1fr; display:grid;} .invoice-meta{grid-template-columns:1fr 1fr;} h1{font-size:30px;} }
</style>
</head>
<body>
<main class="document-page">
<header class="doc-hero"><div><div class="doc-kicker">${escapeHTML(model.documentType.replace(/_/g, ' '))}</div><h1>${escapeHTML(model.title)}</h1><div class="doc-meta">Prepared for ${escapeHTML(model.counterpartyName)} · ${escapeHTML(model.createdAt.slice(0,10))}</div></div><aside class="doc-badge"><span>Prepared by</span><strong>${escapeHTML(model.companyName)}</strong><small>${escapeHTML(model.jurisdiction)}</small></aside></header>
${renderBody(model)}
<footer class="doc-footer">${escapeHTML(model.notes)} This is a generated business draft and should be reviewed before formal use.</footer>
</main>
</body>
</html>`;
}

function renderCsv(model) {
    if (model.documentType === 'invoice') {
        const lines = ['Description,Quantity,Unit Price,Line Total'];
        model.items.forEach(item => {
            const qty = Number(item.quantity || 1);
            const unit = Number(item.unitPrice || 0);
            const desc = String(item.description || '').replace(/"/g, '""');
            lines.push(`"${desc}",${qty},${unit},${qty * unit}`);
        });
        lines.push(`Subtotal,,,${model.amount}`);
        lines.push(`VAT ${model.vatRate}%,,,${model.vatAmount}`);
        lines.push(`Total,,,${model.total}`);
        return lines.join('\n');
    }
    return `Field,Value\nTitle,"${model.title}"\nCompany,"${model.companyName}"\nCounterparty,"${model.counterpartyName}"\nJurisdiction,"${model.jurisdiction}"\nEffective Date,"${model.effectiveDate}"`;
}

function saveArtifact(artifact) {
    try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}${artifact.id}`, JSON.stringify(artifact));
        localStorage.setItem('beatrice_last_document_artifact_id', artifact.id);
    } catch (error) {
        Logger.warn('Document artifact could not be cached locally', error);
    }
}

export class DocumentGeneratorTool {
    getDeclaration() {
        return {
            name: 'create_document_artifact',
            description: 'Create a polished business document artifact such as a contract, invoice, NDA, legal notice, proposal, or one-page business paper. Produces a live full-screen preview and downloadable formats without requiring external APIs.',
            parameters: {
                type: 'object',
                properties: {
                    documentType: { type: 'string', enum: ['contract', 'invoice', 'nda', 'legal_notice', 'proposal', 'brief'], description: 'Type of document to create' },
                    title: { type: 'string', description: 'Document title' },
                    companyName: { type: 'string', description: 'Sender or owner company name' },
                    counterpartyName: { type: 'string', description: 'Client, supplier, or other party name' },
                    clientName: { type: 'string', description: 'Alternative client name' },
                    jurisdiction: { type: 'string', description: 'Jurisdiction or legal context, for example Belgium / European Union' },
                    language: { type: 'string', description: 'Language of the document' },
                    contractPurpose: { type: 'string', description: 'Business purpose, scope, or subject matter' },
                    amount: { type: 'number', description: 'Base invoice amount or commercial amount in EUR' },
                    vatRate: { type: 'number', description: 'VAT percentage' },
                    vatNumber: { type: 'string', description: 'VAT number for invoices' },
                    invoiceNumber: { type: 'string', description: 'Invoice number' },
                    dueDate: { type: 'string', description: 'Due date in YYYY-MM-DD' },
                    effectiveDate: { type: 'string', description: 'Effective or issue date in YYYY-MM-DD' },
                    signatoryName: { type: 'string', description: 'Named signatory or role' },
                    notes: { type: 'string', description: 'Extra business notes' },
                    items: { type: 'array', description: 'Invoice line items', items: { type: 'object', properties: { description: { type: 'string' }, quantity: { type: 'number' }, unitPrice: { type: 'number' } } } }
                },
                required: ['documentType']
            }
        };
    }

    async execute(args = {}) {
        const model = buildDocumentModel(args);
        const html = renderFullHtml(model);
        const csv = renderCsv(model);
        const artifact = {
            ...model,
            html,
            wordHtml: html,
            pptHtml: html.replace('<main class="document-page">', '<main class="document-page" style="width:100%;min-height:540px;">'),
            csv,
            plainText: `${model.title}\n${model.companyName} → ${model.counterpartyName}\n${model.notes}`,
            downloads: ['pdf_print', 'html', 'word', 'csv', 'ppt'],
            message: `Document ready: ${model.title}`,
            nextActions: ['Preview full screen', 'Download or print as PDF', 'Copy content', 'Share by email', 'Send through Gmail if connected']
        };
        saveArtifact(artifact);
        return artifact;
    }
}
