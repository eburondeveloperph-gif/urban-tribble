import { Logger } from '../utils/logger.js';

/**
 * Represents a tool for Gmail operations.
 * Allows the agent to read and send emails through Gmail API.
 */
export class GmailTool {
    constructor() {
        this.accessToken = null;
    }

    /**
     * Sets the OAuth access token for Gmail API calls.
     * @param {string} token - The OAuth access token.
     */
    setAccessToken(token) {
        this.accessToken = token;
    }

    /**
     * Returns the tool declaration for the Gemini API.
     */
    getDeclaration() {
        return {
            name: 'gmail',
            description: 'Perform Gmail operations like reading emails, sending emails, and searching emails',
            parameters: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        description: 'The action to perform: read, send, send_document, search, list',
                        enum: ['read', 'send', 'send_document', 'search', 'list']
                    },
                    query: {
                        type: 'string',
                        description: 'Search query for emails (for search action) or email ID (for read action)'
                    },
                    to: {
                        type: 'string',
                        description: 'Recipient email address (for send action)'
                    },
                    subject: {
                        type: 'string',
                        description: 'Email subject (for send action)'
                    },
                    body: {
                        type: 'string',
                        description: 'Email body content (for send action)'
                    },
                    documentArtifactId: {
                        type: 'string',
                        description: 'Local Beatrice document artifact ID for send_document. Use latest if omitted.'
                    },
                    attachmentFormat: {
                        type: 'string',
                        description: 'Attachment format for send_document',
                        enum: ['html', 'word', 'csv', 'ppt']
                    }
                },
                required: ['action']
            }
        };
    }

    /**
     * Executes the Gmail operation.
     */
    async execute(args) {
        try {
            const { action, query, to, subject, body, documentArtifactId, attachmentFormat } = args;
            
            if (!this.accessToken) {
                throw new Error('Gmail access token not set. Please authenticate with Google.');
            }

            switch (action) {
                case 'read':
                    return await this.readEmail(query);
                case 'send':
                    return await this.sendEmail(to, subject, body);
                case 'send_document':
                    return await this.sendDocumentEmail(to, subject, body, documentArtifactId, attachmentFormat || 'word');
                case 'search':
                    return await this.searchEmails(query);
                case 'list':
                    return await this.listEmails();
                default:
                    throw new Error(`Unknown Gmail action: ${action}`);
            }
        } catch (error) {
            Logger.error('Gmail tool execution failed', error);
            throw error;
        }
    }

    /**
     * Reads a specific email by ID.
     */
    async readEmail(emailId) {
        const response = await fetch(`https://www.googleapis.com/gmail/v1/users/me/messages/${emailId}`, {
            headers: {
                'Authorization': `Bearer ${this.accessToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`Failed to read email: ${response.statusText}`);
        }
        
        const data = await response.json();
        return {
            id: data.id,
            snippet: data.snippet,
            payload: this.parseEmailPayload(data.payload)
        };
    }

    /**
     * Sends an email.
     */
    async sendEmail(to, subject, body) {
        const emailContent = [
            `To: ${to}`,
            `Subject: ${subject}`,
            '',
            body
        ].join('\r\n');

        const encodedEmail = btoa(unescape(encodeURIComponent(emailContent)));
        
        const response = await fetch('https://www.googleapis.com/gmail/v1/users/me/messages/send', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.accessToken}`,
                'Content-Type': 'message/rfc822'
            },
            body: encodedEmail
        });
        
        if (!response.ok) {
            throw new Error(`Failed to send email: ${response.statusText}`);
        }
        
        const data = await response.json();
        return { success: true, id: data.id };
    }



    /**
     * Sends the latest locally generated Beatrice document as a Gmail attachment.
     */
    async sendDocumentEmail(to, subject, body, documentArtifactId, attachmentFormat = 'word') {
        if (!to) throw new Error('Recipient email is required for send_document.');
        const id = documentArtifactId || localStorage.getItem('beatrice_last_document_artifact_id');
        if (!id) throw new Error('No generated document artifact was found. Create a document first.');
        const raw = localStorage.getItem(`beatrice_document_artifact_${id}`);
        if (!raw) throw new Error('The generated document artifact is no longer available locally.');
        const artifact = JSON.parse(raw);
        const formatMap = {
            html: { ext: 'html', mime: 'text/html', content: artifact.html },
            word: { ext: 'doc', mime: 'application/msword', content: artifact.wordHtml || artifact.html },
            csv: { ext: 'csv', mime: 'text/csv', content: artifact.csv || artifact.plainText || '' },
            ppt: { ext: 'ppt', mime: 'application/vnd.ms-powerpoint', content: artifact.pptHtml || artifact.html },
        };
        const selected = formatMap[attachmentFormat] || formatMap.word;
        const filename = `${artifact.filenameBase || 'document'}.${selected.ext}`;
        const boundary = `beatrice_${Date.now()}`;
        const messageBody = body || `Hi,\n\nPlease find the document attached.\n\nRegards,`;
        const mime = [
            `To: ${to}`,
            `Subject: ${subject || artifact.title || 'Generated document'}`,
            'MIME-Version: 1.0',
            `Content-Type: multipart/mixed; boundary="${boundary}"`,
            '',
            `--${boundary}`,
            'Content-Type: text/plain; charset="UTF-8"',
            '',
            messageBody,
            '',
            `--${boundary}`,
            `Content-Type: ${selected.mime}; name="${filename}"`,
            'Content-Transfer-Encoding: base64',
            `Content-Disposition: attachment; filename="${filename}"`,
            '',
            btoa(unescape(encodeURIComponent(selected.content))).replace(/(.{76})/g, '$1\r\n'),
            '',
            `--${boundary}--`,
        ].join('\r\n');

        const encodedEmail = btoa(unescape(encodeURIComponent(mime))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const response = await fetch('https://www.googleapis.com/gmail/v1/users/me/messages/send', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ raw: encodedEmail })
        });
        if (!response.ok) {
            throw new Error(`Failed to send document email: ${response.statusText}`);
        }
        const data = await response.json();
        return { success: true, id: data.id, artifactId: artifact.id, filename, format: attachmentFormat };
    }

    /**
     * Searches for emails matching a query.
     */
    async searchEmails(query) {
        const response = await fetch(`https://www.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}`, {
            headers: {
                'Authorization': `Bearer ${this.accessToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`Failed to search emails: ${response.statusText}`);
        }
        
        const data = await response.json();
        return {
            resultSizeEstimate: data.resultSizeEstimate,
            messages: data.messages || []
        };
    }

    /**
     * Lists recent emails.
     */
    async listEmails() {
        const response = await fetch('https://www.googleapis.com/gmail/v1/users/me/messages?maxResults=10', {
            headers: {
                'Authorization': `Bearer ${this.accessToken}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`Failed to list emails: ${response.statusText}`);
        }
        
        const data = await response.json();
        return {
            resultSizeEstimate: data.resultSizeEstimate,
            messages: data.messages || []
        };
    }

    /**
     * Parses email payload to extract content.
     */
    parseEmailPayload(payload) {
        if (!payload) return '';
        
        if (payload.body && payload.body.data) {
            return this.decodeBase64(payload.body.data);
        }
        
        if (payload.parts) {
            return payload.parts.map(part => this.parseEmailPayload(part)).join('\n');
        }
        
        return '';
    }

    /**
     * Decodes base64 URL encoded string.
     */
    decodeBase64(data) {
        return decodeURIComponent(escape(atob(data.replace(/-/g, '+').replace(/_/g, '/'))));
    }
}
