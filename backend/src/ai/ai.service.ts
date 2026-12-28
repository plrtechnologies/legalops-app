import { Injectable, Logger, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Opinion, OpinionStatus } from '../opinions/entities/opinion.entity';
import { OpinionRequest, OpinionRequestStatus } from '../opinion-requests/entities/opinion-request.entity';
import { OpinionRequestsService } from '../opinion-requests/opinion-requests.service';
import { Document, DocumentStatus } from '../documents/entities/document.entity';
import { OpinionTemplate } from '../opinion-templates/entities/opinion-template.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuditContext } from '../audit-logs/audit-context';
import { LlmProvider } from './llm/llm-provider.interface';
import { createLlmProvider } from './llm/llm-provider.factory';
import { OPINION_SYSTEM_PROMPT, buildUserPrompt } from './prompts/opinion-generation.prompt';
import { STORAGE_DRIVER } from '../storage/storage.module';
import { StorageDriver } from '../storage/interfaces/storage-driver.interface';
import {
  excerptText,
  extractWordHtml,
  extractWordText,
  isWordDocument,
  parseWordStructure,
  type WordSection,
} from '../common/extract-word-text';
import { fillTemplateHtml } from '../common/fill-word-template';

type DocText = { label: string; text: string };

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly llm: LlmProvider;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Opinion) private readonly opinionRepo: Repository<Opinion>,
    @InjectRepository(OpinionRequest) private readonly requestRepo: Repository<OpinionRequest>,
    @InjectRepository(Document) private readonly documentRepo: Repository<Document>,
    @InjectRepository(OpinionTemplate) private readonly templateRepo: Repository<OpinionTemplate>,
    @InjectRepository(Tenant) private readonly tenantRepo: Repository<Tenant>,
    private readonly auditLogs: AuditLogsService,
    private readonly opinionRequests: OpinionRequestsService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {
    const llmConfig = this.config.get('llm');
    this.llm = createLlmProvider(llmConfig);
  }

  async generateDraftOpinion(
    tenantId: string,
    opinionId: string,
    audit: AuditContext,
  ): Promise<Opinion> {
    // Read tenant AI settings
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    const aiSettings = (tenant?.settings as Record<string, any>)?.ai_settings ?? {};
    const requireReview = aiSettings.require_lawyer_review ?? true;

    const opinion = await this.opinionRepo.findOne({ where: { id: opinionId, tenantId } });
    if (!opinion) throw new NotFoundException('Opinion not found');
    if (opinion.status !== OpinionStatus.DRAFT) {
      throw new BadRequestException('Can only generate draft for opinions in DRAFT status');
    }
    const submitted = await this.opinionRepo.findOne({
      where: {
        tenantId,
        opinionRequestId: opinion.opinionRequestId,
        status: OpinionStatus.SUBMITTED_FOR_REVIEW,
      },
    });
    if (submitted) {
      throw new BadRequestException('A draft is already submitted for review');
    }

    const request = await this.requestRepo.findOne({
      where: { id: opinion.opinionRequestId, tenantId },
      relations: ['bankClient', 'endCustomer'],
    });
    if (!request) throw new NotFoundException('Opinion request not found');

    const documents = await this.documentRepo.find({
      where: { tenantId, opinionRequestId: request.id },
    });
    const docTexts = await this.extractDocumentTexts(documents);
    const processedDocs = documents.filter(
      (d) => d.status === DocumentStatus.PROCESSED || d.rawOcrText,
    );

    let template: OpinionTemplate | null = null;
    if (request.templateId) {
      template = await this.templateRepo.findOne({
        where: { id: request.templateId, tenantId },
      });
    }
    const templateDoc = await this.extractTemplate(template);

    const apiKey = String(this.config.get('llm.apiKey') ?? '').trim();
    let parsed: Record<string, any>;

    if (!apiKey) {
      this.logger.warn(
        `LLM_API_KEY is empty; generating a draft from the Word template and uploaded documents`,
      );
      parsed = this.buildLocalDraft(request, documents, template, templateDoc, docTexts);
    } else {
      const userPrompt = buildUserPrompt({
        loanType: request.loanType,
        loanAmount: request.loanAmount ? Number(request.loanAmount) : undefined,
        propertyLocation: request.propertyLocation ?? undefined,
        bankClientName: request.bankClient?.name ?? 'Unknown',
        endCustomerName: request.endCustomer?.name,
        templateContent: {
          ...(template?.templateContent ?? {}),
          headings: templateDoc.sections.map((s) => s.title),
          templateSections: templateDoc.sections,
        },
        documents: (processedDocs.length ? processedDocs : documents).map((d) => ({
          documentType: d.documentLabel || d.documentType,
          extractedData: d.extractedData,
          rawOcrText:
            d.translatedText ||
            d.rawOcrText ||
            docTexts.find((t) => t.label === (d.documentLabel || d.originalFilename))?.text,
        })),
      });

      this.logger.log(`Generating draft opinion for opinion ${opinionId} via LLM...`);
      try {
        const rawResponse = await this.llm.generateCompletion(OPINION_SYSTEM_PROMPT, userPrompt);
        try {
          parsed = JSON.parse(rawResponse);
        } catch {
          this.logger.warn('LLM response was not valid JSON, storing as raw text');
          parsed = { finalOpinion: rawResponse };
        }
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        this.logger.warn(
          `LLM call failed (${status ?? 'no status'}); generating a local draft for opinion ${opinionId}`,
        );
        parsed = this.buildLocalDraft(request, documents, template, templateDoc, docTexts);
      }
    }

    if (!parsed.content?.html) {
      const local = this.buildLocalDraft(request, documents, template, templateDoc, docTexts);
      parsed.content = { ...local.content, ...(parsed.content || {}) };
    }

    opinion.summaryFindings = parsed.summaryFindings ?? opinion.summaryFindings;
    opinion.titleChainAnalysis = parsed.titleChainAnalysis ?? opinion.titleChainAnalysis;
    opinion.encumbranceAnalysis = parsed.encumbranceAnalysis ?? opinion.encumbranceAnalysis;
    opinion.riskObservations = parsed.riskObservations ?? opinion.riskObservations;
    opinion.finalOpinion = parsed.finalOpinion ?? opinion.finalOpinion;
    opinion.recommendation = parsed.recommendation ?? null;
    opinion.conditions = parsed.conditions ?? null;
    opinion.aiGenerated = true;
    opinion.aiDraftContent = parsed;
    if (parsed.content && typeof parsed.content === 'object') {
      opinion.content = parsed.content as Record<string, unknown>;
    }

    const saved = await this.opinionRepo.save(opinion);

    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: opinionId,
      action: 'AI_DRAFT_GENERATED',
      newValues: { recommendation: saved.recommendation, aiGenerated: true },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    this.logger.log(`AI draft generated for opinion ${opinionId}`);
    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      request.id,
      OpinionRequestStatus.OPINION_DRAFTED,
      audit,
    );
    return saved;
  }

  private async extractDocumentTexts(documents: Document[]): Promise<DocText[]> {
    const result: DocText[] = [];
    for (const doc of documents) {
      const label = doc.documentLabel?.trim() || doc.originalFilename || doc.documentType;
      let text = (doc.translatedText || doc.rawOcrText || '').trim();
      if (!text && doc.storagePath && isWordDocument(doc.originalFilename, doc.mimeType)) {
        try {
          const buffer = await this.storage.download(doc.storagePath);
          text = await extractWordText(buffer, doc.originalFilename);
          if (text) {
            doc.rawOcrText = text;
            doc.status = DocumentStatus.PROCESSED;
            await this.documentRepo.save(doc);
          }
        } catch (err) {
          this.logger.warn(`Could not read ${doc.originalFilename}: ${(err as Error).message}`);
        }
      }
      result.push({ label, text });
    }
    return result;
  }

  private async extractTemplate(template: OpinionTemplate | null): Promise<{
    html: string;
    text: string;
    sections: WordSection[];
  }> {
    if (!template?.templateStoragePath) return { html: '', text: '', sections: [] };
    try {
      const buffer = await this.storage.download(template.templateStoragePath);
      const html = await extractWordHtml(buffer);
      const text = await extractWordText(buffer, template.templateFileName);
      const sections = parseWordStructure(html, text);
      this.logger.log(
        `Read ${sections.length} headings from template ${template.templateFileName ?? template.name}`,
      );
      return { html, text, sections };
    } catch (err) {
      this.logger.warn(`Could not read Word template: ${(err as Error).message}`);
      return { html: '', text: '', sections: [] };
    }
  }

  private buildLocalDraft(
    request: OpinionRequest,
    documents: Document[],
    template: OpinionTemplate | null,
    templateDoc: { html: string; text: string; sections: WordSection[] },
    docTexts: DocText[],
  ): Record<string, any> {
    const facts = this.draftFacts(request, documents, docTexts);
    const docFields = this.extractDocFields(facts.allText);
    const values = this.templateFieldValues(facts, docFields);
    const filledHtml = templateDoc.html
      ? fillTemplateHtml(templateDoc.html, values, {
          documents: docTexts.map((d) => ({
            name: d.label,
            date: this.dateForUploadedDoc(d, docFields),
            originalOrCopy: 'Uploaded',
          })),
          titleHtml: this.titleSectionHtml(facts, docFields),
          encumbranceHtml: this.encumbranceSectionHtml(facts, docFields),
          opinionHtml: this.opinionSectionHtml(facts),
        })
      : '';
    const filledSections = filledHtml ? parseWordStructure(filledHtml, '') : [];
    const sections = (filledSections.length ? filledSections : templateDoc.sections).length
      ? (filledSections.length ? filledSections : templateDoc.sections).map((section, index) => ({
          key: `template-${index}`,
          title: /^\d+/.test(section.title) ? section.title : `${index + 1}.  ${section.title}`,
          body: filledSections.length
            ? section.body
            : this.fillTemplateSection(section, facts, docTexts),
        }))
      : this.sectionsFromDocuments(facts, docTexts, template);

    const byTitle = (re: RegExp) => sections.find((s) => re.test(s.title))?.body ?? '';
    return {
      summaryFindings: byTitle(/applicant|document|propert/i) || facts.examined,
      titleChainAnalysis: byTitle(/title/i) || facts.saleText,
      encumbranceAnalysis: byTitle(/encumbrance|ec/i) || facts.ecText,
      riskObservations: byTitle(/observation|legal/i),
      finalOpinion: byTitle(/opinion|final/i) || facts.opinion,
      recommendation: 'CONDITIONAL',
      conditions: ['Lawyer review required before issue'],
      content: {
        format: filledHtml ? 'template-html' : 'sections',
        html: filledHtml,
        sections,
      },
    };
  }

  private titleSectionHtml(
    facts: ReturnType<AiService['draftFacts']>,
    docFields: Record<string, string>,
  ): string {
    const bits = [
      `The title of the property at ${facts.property} is examined on the documents uploaded for applicant ${facts.borrower}.`,
      docFields.deedDate ? `Sale deed dated ${docFields.deedDate}.` : '',
      docFields.seller && docFields.buyer
        ? `The deed records transfer from ${docFields.seller} to ${docFields.buyer}.`
        : '',
      docFields.survey || docFields.plot || docFields.extent
        ? `Property identification as per documents: ${[
            docFields.survey ? `Survey No. ${docFields.survey}` : '',
            docFields.plot ? `Plot No. ${docFields.plot}` : '',
            docFields.extent ? `Extent ${docFields.extent}` : '',
          ]
            .filter(Boolean)
            .join(', ')}.`
        : '',
      `Present applicant / borrower on this request: ${facts.borrower}.`,
    ].filter(Boolean);
    return bits.map((p) => `<p>${this.escapeHtmlText(p)}</p>`).join('');
  }

  private encumbranceSectionHtml(
    facts: ReturnType<AiService['draftFacts']>,
    docFields: Record<string, string>,
  ): string {
    const bits = [
      docFields.ecPeriod ? `EC period examined: ${docFields.ecPeriod}.` : '',
      `Encumbrance is examined for the property at ${facts.property} in the name of applicant ${facts.borrower}.`,
      docFields.mortgage ? `Mortgage / charge as per EC: ${docFields.mortgage}.` : '',
      excerptText(facts.ecText, 700),
    ].filter(Boolean);
    return bits.map((p) => `<p>${this.escapeHtmlText(p)}</p>`).join('');
  }

  private opinionSectionHtml(facts: ReturnType<AiService['draftFacts']>): string {
    return [
      `<p><strong>Opinion:</strong> Clear subject to conditions</p>`,
      `<p>${this.escapeHtmlText(facts.opinion)}</p>`,
    ].join('');
  }

  private escapeHtmlText(value: string): string {
    return (value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private draftFacts(request: OpinionRequest, documents: Document[], docTexts: DocText[]) {
    const bank = request.bankClient?.name ?? 'the bank';
    const borrower = request.endCustomer?.name ?? 'the borrower';
    const loanType = request.loanType || 'loan';
    const amount = request.loanAmount ? Number(request.loanAmount).toLocaleString('en-IN') : '';
    const property = request.propertyLocation || request.endCustomer?.address || '';
    const address = request.endCustomer?.address || request.propertyLocation || '';
    const branch = request.branchCode || request.bankClient?.branch || '';
    const examined = documents.length
      ? documents.map((d) => d.documentLabel?.trim() || d.originalFilename || d.documentType).join(', ')
      : 'the documents uploaded on this request';
    const sale = this.pickDoc(docTexts, ['sale', 'title', 'deed']);
    const ec = this.pickDoc(docTexts, ['encumbrance', 'ec']);
    const allText = docTexts.map((d) => d.text).filter(Boolean).join('\n\n');
    return {
      bank,
      borrower,
      loanType,
      amount,
      property: property || 'the property described in the documents',
      address,
      branch,
      examined,
      saleLabel: sale?.label ?? 'Sale deed',
      saleText: excerptText(sale?.text || '', 2200),
      ecLabel: ec?.label ?? 'EC',
      ecText: excerptText(ec?.text || '', 2200),
      allText,
      opinion: `On a reading of the ${examined} uploaded for ${borrower} and the bank template for ${bank}, a draft scrutiny is prepared for the ${loanType}${amount ? ` of ${amount}` : ''} over ${property || 'the property'}. This is subject to lawyer review.`,
    };
  }

  private fillTemplateSection(
    section: WordSection,
    facts: ReturnType<AiService['draftFacts']>,
    docTexts: DocText[],
  ): string {
    const title = section.title.toLowerCase();
    const docFields = this.extractDocFields(facts.allText);
    const values = this.templateFieldValues(facts, docFields);

    if (/document/.test(title) && !/title|encumbrance/.test(title)) {
      return docTexts.map((d, i) => `${i + 1}. ${d.label}`).join('\n');
    }

    let filled = this.overwriteLabeledLines(section.body || '', values);

    if (/applicant|borrower|customer|addressee/.test(title)) {
      filled = this.ensureLabeledLines(filled, [
        ['Name', facts.borrower],
        ['Applicant Name', facts.borrower],
        ['Loan Type', facts.loanType],
        ['Loan Amount', facts.amount ? `₹${facts.amount}` : ''],
        ['Bank', facts.bank],
        ['Branch', facts.branch],
        ['Property Location', facts.property],
        ['Address', facts.address || facts.property],
      ]);
    }

    if (/property/.test(title) && !/tax/.test(title)) {
      filled = this.ensureLabeledLines(filled, [
        ['Property Location', facts.property],
        ['Address', facts.address || facts.property],
        ['Village', facts.property],
        ['District', facts.property],
        ['Survey No.', docFields.survey],
        ['Plot No.', docFields.plot],
        ['Extent', docFields.extent],
        ['Property Type', docFields.propertyType],
      ]);
    }

    if (/title/.test(title)) {
      filled = [
        filled,
        `Applicant / borrower: ${facts.borrower}`,
        `Property: ${facts.property}`,
        excerptText(facts.saleText, 900),
      ]
        .filter(Boolean)
        .join('\n');
    }

    if (/encumbrance|\bec\b/.test(title)) {
      filled = [
        filled,
        `Applicant / borrower: ${facts.borrower}`,
        `Property: ${facts.property}`,
        excerptText(facts.ecText, 900),
      ]
        .filter(Boolean)
        .join('\n');
    }

    if (/opinion|final/.test(title) && !/declaration/.test(title)) {
      filled = [filled, facts.opinion].filter(Boolean).join('\n\n');
    }

    return filled.trim();
  }

  private templateFieldValues(
    facts: ReturnType<AiService['draftFacts']>,
    docFields: Record<string, string>,
  ): Record<string, string> {
    const amount = facts.amount ? `₹${facts.amount}` : '';
    const address = facts.address || facts.property;
    return {
      name: facts.borrower,
      'applicant name': facts.borrower,
      applicant: facts.borrower,
      borrower: facts.borrower,
      customer: facts.borrower,
      'loan type': facts.loanType,
      facility: facts.loanType,
      'loan amount': amount,
      amount,
      bank: facts.bank,
      branch: facts.branch || facts.bank,
      'property location': facts.property,
      location: facts.property,
      address,
      village: facts.property,
      district: docFields.district || facts.property,
      place: facts.property,
      'ownership verification': `Applicant ${facts.borrower}. Documents examined: ${facts.examined}.`,
      'title continuity':
        docFields.seller && docFields.buyer
          ? `${docFields.seller} to ${docFields.buyer}`
          : facts.borrower,
      'pending litigation': 'Not disclosed in the uploaded documents.',
      'existing mortgage': docFields.mortgage || 'As per the uploaded EC.',
      'property identification': [facts.property, docFields.survey && `Survey ${docFields.survey}`, docFields.plot && `Plot ${docFields.plot}`]
        .filter(Boolean)
        .join(', '),
      'other remarks': 'Subject to lawyer review.',
      opinion: 'Clear subject to conditions',
      'survey no.': docFields.survey,
      'survey no': docFields.survey,
      'survey number': docFields.survey,
      'plot no.': docFields.plot,
      'plot no': docFields.plot,
      'plot number': docFields.plot,
      extent: docFields.extent,
      'property type': docFields.propertyType,
      date: new Date().toLocaleDateString('en-IN'),
    };
  }

  private overwriteLabeledLines(body: string, values: Record<string, string>): string {
    if (!body.trim()) return '';
    return body
      .split('\n')
      .map((line) => {
        const match = line.match(/^([\s*•\d.-]*)([^:]{1,80}):\s*(.*)$/);
        if (!match) return line;
        const prefix = match[1];
        const label = match[2].trim();
        const replacement = this.valueForLabel(label, values);
        if (!replacement) return line;
        return `${prefix}${label}: ${replacement}`;
      })
      .join('\n');
  }

  private ensureLabeledLines(body: string, rows: Array<[string, string]>): string {
    const lines = body ? [body] : [];
    for (const [label, value] of rows) {
      if (!value) continue;
      const already = new RegExp(`^[^\\n]*${this.escapeRegExp(label)}\\s*:`, 'im').test(body);
      if (!already) lines.push(`${label}: ${value}`);
    }
    return lines.filter(Boolean).join('\n');
  }

  private valueForLabel(label: string, values: Record<string, string>): string {
    const key = label.toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
    if (values[key]) return values[key];
    if (/^(applicant\s*)?(name)$|^borrower$|^customer$|^purchaser$/.test(key)) return values.name || '';
    if (/loan type|facility/.test(key)) return values['loan type'] || '';
    if (/loan amount|^amount$/.test(key)) return values['loan amount'] || '';
    if (/property location|^location$|^address$|^village$|^district$|^place$/.test(key)) {
      return values['property location'] || values.address || '';
    }
    if (/^bank$/.test(key)) return values.bank || '';
    if (/^branch$/.test(key)) return values.branch || '';
    if (/survey/.test(key)) return values['survey no'] || '';
    if (/plot/.test(key)) return values['plot no'] || '';
    if (/extent|area/.test(key)) return values.extent || '';
    if (/property type/.test(key)) return values['property type'] || '';
    return '';
  }

  private dateForUploadedDoc(doc: DocText, docFields: Record<string, string>): string {
    const label = doc.label.toLowerCase();
    if (/sale|deed|title/.test(label) && !/encumbrance|\bec\b/.test(label)) {
      return docFields.deedDate || this.grabDate(doc.text);
    }
    if (/encumbrance|\bec\b/.test(label)) {
      return docFields.ecPeriod || this.grabDate(doc.text);
    }
    return this.grabDate(doc.text);
  }

  private grabDate(text: string): string {
    return (
      text.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/)?.[1] ||
      text.match(/(\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+\d{4})/)?.[1] ||
      ''
    );
  }

  private extractDocFields(text: string): Record<string, string> {
    const t = text || '';
    const grab = (re: RegExp) => t.match(re)?.[1]?.trim().replace(/[.,;]+$/, '') || '';
    return {
      survey: grab(/survey\s*(?:number|no\.?)\s*[:.]?\s*([0-9]+(?:\/[0-9]+)?)/i),
      plot: grab(/plot\s*(?:number|no\.?)\s*[:.]?\s*([0-9A-Za-z/-]+)/i),
      extent: grab(/extent\s*[:.]?\s*([0-9.]+\s*(?:sq\.?\s*yards?|sq\.?\s*m(?:etres?)?|sq\.?\s*ft)?)/i),
      propertyType: /residential\s+plot/i.test(t)
        ? 'Residential Plot'
        : /residential/i.test(t)
          ? 'Residential'
          : grab(/property\s+type\s*[:.]?\s*([^\n]+)/i),
      district: grab(/district\s*[:.]?\s*([A-Za-z .]+?)(?=\s+(?:state|village|survey|plot)\b|$)/i),
      seller: grab(/seller:\s*(?:mr\.?\s*)?([^\n.]+)/i),
      buyer: grab(/(?:buyer|purchaser):\s*(?:mr\.?\s*)?([^\n.]+)/i),
      deedDate: grab(/made on\s+(\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+\d{4})/i),
      mortgage: grab(/registered\s+mortgage:\s*([^\n]+)/i),
      ecPeriod: grab(/(?:search period|ec period examined)\s*[:.]?\s*([^\n]+)/i),
    };
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private pickDoc(docs: DocText[], keys: string[]): DocText | undefined {
    const found = docs.find((d) => keys.some((k) => d.label.toLowerCase().includes(k)));
    if (found?.text) return found;
    return docs.find((d) =>
      keys.some((k) => d.text.slice(0, 400).toLowerCase().includes(k)),
    );
  }

  private docsForHeading(title: string, docs: DocText[]): DocText[] {
    const rules: Array<{ keys: string[]; match: RegExp }> = [
      { match: /encumbrance|\bec\b|charge|mortgage/, keys: ['encumbrance', 'ec'] },
      { match: /sale|title|deed|ownership|flow/, keys: ['sale', 'title', 'deed'] },
      { match: /tax/, keys: ['tax'] },
      { match: /gift/, keys: ['gift'] },
    ];
    for (const rule of rules) {
      if (!rule.match.test(title)) continue;
      const hits = docs.filter(
        (d) =>
          d.text &&
          rule.keys.some((k) => d.label.toLowerCase().includes(k) || d.text.slice(0, 300).toLowerCase().includes(k)),
      );
      if (hits.length) return hits;
    }
    return [];
  }

  private sectionsFromDocuments(
    facts: ReturnType<AiService['draftFacts']>,
    docTexts: DocText[],
    template: OpinionTemplate | null,
  ) {
    const sections = [
      {
        key: 'request',
        title: template?.name || 'Opinion request',
        body: `Bank: ${facts.bank}\nApplicant / borrower: ${facts.borrower}\nLoan type: ${facts.loanType}${facts.amount ? `\nLoan amount: ${facts.amount}` : ''}\nProperty: ${facts.property}`,
      },
    ];
    docTexts.forEach((doc, index) => {
      sections.push({
        key: `doc-${index}`,
        title: `${index + 1}.  ${doc.label}`,
        body: excerptText(doc.text, 4000) || 'No text could be read from this file.',
      });
    });
    return sections;
  }
}
