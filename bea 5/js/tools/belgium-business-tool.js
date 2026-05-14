import { Logger } from '../utils/logger.js';

/**
 * Belgium-focused business utilities that do not require OAuth, private documents,
 * or private document uploads. VAT/company and Peppol checks use public endpoints through the app backend when available.
 */
export class BelgiumBusinessTool {
    getDeclaration() {
        return [
            {
                name: 'belgium_signature_advisor',
                description: 'Advise which Belgian/EU e-signature level is appropriate for a contract or business document, with practical next steps. Does not upload or inspect documents.',
                parameters: {
                    type: 'object',
                    properties: {
                        documentType: {
                            type: 'string',
                            description: 'The document or agreement type, for example NDA, sales contract, employment contract, board resolution, lease, loan agreement, or supplier contract.'
                        },
                        riskLevel: {
                            type: 'string',
                            enum: ['low', 'medium', 'high', 'not_sure'],
                            description: 'Business or legal risk level if known.'
                        },
                        parties: {
                            type: 'string',
                            description: 'Short description of the signing parties, for example Belgian BV to EU supplier, employee, director, or customer.'
                        }
                    },
                    required: ['documentType']
                }
            },
            {
                name: 'belgium_company_lookup',
                description: 'Prepare a Belgian CBE/KBO/BCE public company lookup from a company name, enterprise number, VAT number, or establishment details. No API key required.',
                parameters: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Belgian company name, enterprise number, VAT number, or search phrase.'
                        },
                        language: {
                            type: 'string',
                            enum: ['en', 'nl', 'fr'],
                            description: 'Preferred language for the public lookup link.'
                        }
                    },
                    required: ['query']
                }
            },
            {
                name: 'belgium_vat_check',
                description: 'Validate Belgian/EU VAT number formatting and prepare the official VIES check path. No private data, OAuth, or paid API key required.',
                parameters: {
                    type: 'object',
                    properties: {
                        vatNumber: {
                            type: 'string',
                            description: 'VAT number such as BE0123456789, NL123456789B01, or FRXX999999999.'
                        },
                        countryCode: {
                            type: 'string',
                            description: 'Optional EU country code if the VAT number was provided without a prefix.'
                        }
                    },
                    required: ['vatNumber']
                }
            },
            {
                name: 'belgium_peppol_readiness',
                description: 'Give a quick Belgian B2B e-invoicing and Peppol readiness checklist for a business. No API key required.',
                parameters: {
                    type: 'object',
                    properties: {
                        businessType: {
                            type: 'string',
                            description: 'Type of business, for example BV/SRL, freelancer, accountant, agency, wholesaler, or SaaS company.'
                        },
                        sendsB2BInvoices: {
                            type: 'boolean',
                            description: 'Whether the business sends invoices to other VAT-liable businesses.'
                        },
                        currentInvoicingTool: {
                            type: 'string',
                            description: 'Current invoicing/accounting tool if known.'
                        }
                    },
                    required: []
                }
            }
        ];
    }

    async execute(args = {}, functionName = '') {
        Logger.info('Executing Belgium Business Tool', { functionName, args });
        switch (functionName) {
            case 'belgium_signature_advisor':
                return this.signatureAdvisor(args);
            case 'belgium_company_lookup':
                return this.companyLookup(args);
            case 'belgium_vat_check':
                return this.vatCheck(args);
            case 'belgium_peppol_readiness':
                return this.peppolReadiness(args);
            default:
                throw new Error(`Unknown Belgium business action: ${functionName}`);
        }
    }

    async callBelgiumBackend(action, params = {}) {
        const query = new URLSearchParams({ action });
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
        });

        const candidates = [
            `/api/belgium?${query.toString()}`,
            `/backend/api/belgium?${query.toString()}`,
        ];

        let lastError = null;
        for (const url of candidates) {
            try {
                const response = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
                if (!response.ok) throw new Error(`Backend returned ${response.status}`);
                return await response.json();
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError || new Error('Belgium backend lookup unavailable');
    }

    signatureAdvisor({ documentType = '', riskLevel = 'not_sure', parties = '' }) {
        const lower = documentType.toLowerCase();
        const highCertaintyTypes = ['employment', 'employee', 'labour', 'labor', 'loan', 'credit', 'real estate', 'notary', 'board', 'director', 'shareholder', 'power of attorney', 'lease'];
        const mediumTypes = ['nda', 'supplier', 'sales', 'service', 'msa', 'sow', 'purchase', 'commercial', 'consulting'];
        const needsQes = riskLevel === 'high' || highCertaintyTypes.some((term) => lower.includes(term));
        const mediumRisk = riskLevel === 'medium' || mediumTypes.some((term) => lower.includes(term));

        const recommendedLevel = needsQes ? 'QES - Qualified Electronic Signature' : mediumRisk ? 'AES or QES' : 'SES, AES, or QES depending on risk';
        const plainAdvice = needsQes
            ? 'Use a Qualified Electronic Signature for maximum Belgian/EU enforceability. itsme or Belgian eID based signing is the clean positioning for high-certainty documents.'
            : mediumRisk
                ? 'Use at least an Advanced Electronic Signature, and use QES when the deal value, identity proof, or dispute risk is meaningful.'
                : 'A simple e-signature can often be acceptable, but AES or QES gives stronger evidence if there is a dispute.';

        return {
            recommendedLevel,
            advice: plainAdvice,
            documentType,
            parties,
            suggestedVendorsOrPaths: [
                'itsme QES through a Belgian/eIDAS signing provider',
                'Belgian eID based qualified signing',
                'A qualified trust service provider listed under the EU trusted list'
            ],
            checklist: [
                'Confirm the signer identity level needed before sending the document.',
                'Keep a signed PDF plus audit trail/evidence report with timestamp, signer identity, and certificate details.',
                'For employment, finance, high-value, or regulated documents, prefer QES rather than a simple checkbox signature.',
                'Do not upload confidential contracts into this demo tool; it only advises on the signature path.'
            ],
            disclaimer: 'Business guidance only, not legal advice.'
        };
    }

    async companyLookup({ query = '', language = 'en' }) {
        const cleanQuery = String(query).trim();
        const normalizedNumber = cleanQuery.replace(/[^0-9]/g, '');
        const lang = ['en', 'nl', 'fr'].includes(language) ? language : 'en';
        const urls = {
            en: 'https://kbopub.economie.fgov.be/kbopub/zoeknaamfonetischform.html?lang=en',
            nl: 'https://kbopub.economie.fgov.be/kbopub/zoeknaamfonetischform.html?lang=nl',
            fr: 'https://kbopub.economie.fgov.be/kbopub/recherchedenominationform.html?lang=fr'
        };

        const base = {
            query: cleanQuery,
            inputType: normalizedNumber.length >= 9 ? 'enterprise_or_vat_number' : 'company_name',
            officialSource: 'Belgian CBE/KBO/BCE Public Search and EU VIES public validation',
            lookupUrl: urls[lang],
        };

        if (!cleanQuery) {
            return { ...base, success: false, message: 'No company query was provided.' };
        }

        try {
            const live = await this.callBelgiumBackend('company', { query: cleanQuery, language: lang });
            return {
                ...base,
                ...live,
                success: live.success !== false,
                spokenSummary: live.company?.name
                    ? `I found a live public record for ${live.company.name}.`
                    : `I checked the available public company sources for ${cleanQuery}.`,
            };
        } catch (error) {
            return {
                ...base,
                success: false,
                liveLookup: 'unavailable',
                error: error.message || String(error),
                message: normalizedNumber.length >= 9
                    ? 'The live public lookup could not be reached from this browser session. The app backend should be deployed for live company results.'
                    : 'Name-only Belgian CBE lookup needs the official CBE search page because no open no-key public JSON endpoint is available from the browser.',
                expectedInput: 'For instant live results, use a Belgian enterprise/VAT number such as BE0400378485.',
            };
        }
    }

    async vatCheck({ vatNumber = '', countryCode = '' }) {
        const raw = String(vatNumber).trim().toUpperCase().replace(/[\s.\-]/g, '');
        const prefix = raw.match(/^[A-Z]{2}/)?.[0] || String(countryCode || '').trim().toUpperCase();
        const numberPart = raw.replace(/^[A-Z]{2}/, '');
        const normalized = prefix ? `${prefix}${numberPart}` : numberPart;
        const belgianFormatOk = prefix === 'BE' && /^0?[0-9]{9}$/.test(numberPart);
        const hasEuShape = /^[A-Z]{2}[A-Z0-9]{2,12}$/.test(normalized);
        const localFormatCheck = prefix === 'BE' ? belgianFormatOk : hasEuShape;

        const base = {
            input: vatNumber,
            normalized,
            countryCode: prefix || null,
            localFormatCheck,
            officialSource: 'European Commission VIES public VAT validation service',
        };

        try {
            const live = await this.callBelgiumBackend('vat', { vatNumber: normalized, countryCode: prefix });
            return {
                ...base,
                ...live,
                success: live.success !== false,
                spokenSummary: live.valid === true
                    ? `${normalized} is valid according to the live VIES check.`
                    : `${normalized} was checked live, and VIES did not return it as valid.`,
            };
        } catch (error) {
            return {
                ...base,
                success: false,
                liveLookup: 'unavailable',
                error: error.message || String(error),
                message: 'The local VAT format check ran, but the live VIES backend was not reachable from this deployment.',
            };
        }
    }

    async peppolReadiness({ businessType = 'Belgian business', sendsB2BInvoices = true, currentInvoicingTool = '', enterpriseNumber = '' }) {
        const applies = sendsB2BInvoices !== false;
        const cleanEnterpriseNumber = String(enterpriseNumber || '').replace(/[^0-9]/g, '');
        const base = {
            businessType,
            likelyApplies: applies,
            currentInvoicingTool: currentInvoicingTool || null,
            headline: applies
                ? 'Belgian B2B structured e-invoicing / Peppol readiness is relevant.'
                : 'Peppol may still be useful, but the Belgian B2B obligation is mainly about B2B invoices between VAT-liable businesses.',
            readinessScore: applies ? 62 : 36,
            checklist: [
                { item: 'Confirm the company is VAT-liable in Belgium and sends B2B invoices.', status: applies ? 'relevant' : 'check' },
                { item: 'Confirm the accounting/invoicing tool can send and receive Peppol BIS Billing 3.0 invoices.', status: currentInvoicingTool ? 'check_tool' : 'missing_tool' },
                { item: 'Register or confirm the Peppol participant identifier, usually scheme 0208 plus the Belgian enterprise number.', status: cleanEnterpriseNumber.length === 10 ? 'can_check_live' : 'needs_enterprise_number' },
                { item: 'Run one outgoing and one incoming structured invoice test before operational use.', status: 'recommended' },
                { item: 'Create a fallback process for customers or suppliers that are not ready yet.', status: 'recommended' },
            ],
        };

        if (cleanEnterpriseNumber.length === 10) {
            try {
                const live = await this.callBelgiumBackend('peppol', { enterpriseNumber: cleanEnterpriseNumber });
                return {
                    ...base,
                    ...live,
                    success: live.success !== false,
                    spokenSummary: live.peppolRegistered
                        ? 'I found this enterprise number in the public Peppol directory.'
                        : 'I checked the public Peppol directory and did not find a participant record for this enterprise number.',
                };
            } catch (error) {
                return {
                    ...base,
                    success: false,
                    liveLookup: 'unavailable',
                    error: error.message || String(error),
                    message: 'The readiness checklist was generated, but the live Peppol directory check could not be reached from this deployment.',
                };
            }
        }

        return {
            ...base,
            success: true,
            liveLookup: 'not_requested',
            message: 'Readiness checklist created. Add a 10-digit Belgian enterprise number to run the live Peppol directory check.',
            example: 'enterpriseNumber: 0400378485',
        };
    }

}
