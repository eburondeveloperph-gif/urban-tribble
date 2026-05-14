import { sendJson, setCors } from '../lib/http.js';

function normalizeVat(input = '', fallbackCountry = '') {
  const raw = String(input || '').trim().toUpperCase().replace(/[\s.\-]/g, '');
  const countryCode = raw.match(/^[A-Z]{2}/)?.[0] || String(fallbackCountry || '').trim().toUpperCase() || 'BE';
  let number = raw.replace(/^[A-Z]{2}/, '').replace(/[^A-Z0-9]/g, '');
  if (countryCode === 'BE' && /^\d{9}$/.test(number)) number = `0${number}`;
  return { countryCode, number, normalized: `${countryCode}${number}` };
}

function xmlValue(xml, tag) {
  const match = String(xml || '').match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? match[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : '';
}

async function checkVies(vatNumber, countryCode) {
  const vat = normalizeVat(vatNumber, countryCode);
  if (!/^[A-Z]{2}$/.test(vat.countryCode) || !vat.number) {
    return { success: false, error: 'Invalid VAT input.' };
  }

  const envelope = `<?xml version="1.0" encoding="UTF-8"?>
  <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:urn="urn:ec.europa.eu:taxud:vies:services:checkVat:types">
    <soapenv:Header/>
    <soapenv:Body>
      <urn:checkVat>
        <urn:countryCode>${vat.countryCode}</urn:countryCode>
        <urn:vatNumber>${vat.number}</urn:vatNumber>
      </urn:checkVat>
    </soapenv:Body>
  </soapenv:Envelope>`;

  const response = await fetch('https://ec.europa.eu/taxation_customs/vies/services/checkVatService', {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml;charset=UTF-8', SOAPAction: '' },
    body: envelope,
  });
  const xml = await response.text();
  if (!response.ok || /Fault/i.test(xml)) {
    return { success: false, valid: false, normalized: vat.normalized, error: xmlValue(xml, 'faultstring') || `VIES returned ${response.status}` };
  }

  const valid = xmlValue(xml, 'valid').toLowerCase() === 'true';
  const name = xmlValue(xml, 'name');
  const address = xmlValue(xml, 'address');
  const requestDate = xmlValue(xml, 'requestDate');
  return {
    success: true,
    valid,
    normalized: vat.normalized,
    countryCode: vat.countryCode,
    vatNumber: vat.number,
    requestDate,
    company: valid ? { name, address } : null,
    evidence: valid ? `VIES live check confirms ${vat.normalized}${name ? ` for ${name}` : ''}.` : `VIES live check did not validate ${vat.normalized}.`,
  };
}

async function companyLookup(query, language = 'en') {
  const clean = String(query || '').trim();
  const digits = clean.replace(/[^0-9]/g, '');
  const looksLikeNumber = /^[A-Z]{2}/i.test(clean) || digits.length >= 9;
  const lang = ['en', 'nl', 'fr'].includes(language) ? language : 'en';
  const cbeUrl = lang === 'fr'
    ? 'https://kbopub.economie.fgov.be/kbopub/recherchedenominationform.html?lang=fr'
    : `https://kbopub.economie.fgov.be/kbopub/zoeknaamfonetischform.html?lang=${lang}`;

  if (!looksLikeNumber) {
    return {
      success: false,
      query: clean,
      lookupMode: 'name_requires_official_cbe_search',
      message: 'No no-key JSON endpoint is available for Belgian CBE name search. Enter an enterprise/VAT number for an instant live lookup.',
      officialCbeSearchUrl: cbeUrl,
      requiredInputExample: 'BE0400378485',
    };
  }

  const live = await checkVies(clean, 'BE');
  return {
    ...live,
    query: clean,
    lookupMode: 'enterprise_or_vat_number_live_vies',
    officialCbeSearchUrl: cbeUrl,
    verificationChecklist: [
      'Confirm the legal name matches the contract or invoice.',
      'Confirm the VAT number is valid and active for the counterparty.',
      'Cross-check registered address and enterprise status in the CBE/KBO/BCE public search when the deal matters.',
      'Save the result timestamp or screenshot for the supplier/customer file.',
    ],
  };
}

async function peppolCheck(enterpriseNumber) {
  const clean = String(enterpriseNumber || '').replace(/[^0-9]/g, '');
  if (clean.length !== 10) {
    return { success: false, error: 'Provide a 10-digit Belgian enterprise number.' };
  }
  const participant = `0208:${clean}`;
  const url = `https://directory.peppol.eu/search/1.0/json?q=${encodeURIComponent(participant)}`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = await response.json().catch(() => ([]));
  const records = Array.isArray(data) ? data : (Array.isArray(data?.matches) ? data.matches : []);
  return {
    success: response.ok,
    enterpriseNumber: clean,
    peppolParticipantId: participant,
    peppolRegistered: records.length > 0,
    recordCount: records.length,
    records: records.slice(0, 5),
    directoryUrl: `https://directory.peppol.eu/public/locale-en_US/menuitem-search?q=${encodeURIComponent(participant)}`,
  };
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.end();
  if (req.method !== 'GET') return sendJson(res, 405, { success: false, error: 'Use GET.' });

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const action = url.searchParams.get('action');

  try {
    if (action === 'vat') {
      return sendJson(res, 200, await checkVies(url.searchParams.get('vatNumber'), url.searchParams.get('countryCode')));
    }
    if (action === 'company') {
      return sendJson(res, 200, await companyLookup(url.searchParams.get('query'), url.searchParams.get('language') || 'en'));
    }
    if (action === 'peppol') {
      return sendJson(res, 200, await peppolCheck(url.searchParams.get('enterpriseNumber')));
    }
    return sendJson(res, 400, { success: false, error: 'Unknown Belgium action.' });
  } catch (error) {
    return sendJson(res, 500, { success: false, error: error.message || String(error) });
  }
}
