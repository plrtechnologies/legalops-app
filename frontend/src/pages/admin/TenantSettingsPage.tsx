import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Collapse,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Progress,
  Result,
  Row,
  Select,
  Slider,
  Space,
  Switch,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  Upload,
  message,
  theme,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import type { RcFile } from 'antd/es/upload';
import {
  LockOutlined,
  UploadOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { tenantApi } from '../../services/api';
import { useTenantBrandingStore } from '../../store/tenant-branding.store';
import { useAuthStore } from '../../store/auth.store';
import { canManageTenantBranding } from '../../lib/tenant-roles';

const { Title, Paragraph, Text, Link } = Typography;

type TabKey = 'organization' | 'branding' | 'ai';

type SettingsForm = {
  name: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
};

type BrandingForm = {
  primaryColor?: string;
  secondaryColor?: string;
  logoUrl?: string;
  faviconUrl?: string;
};

type AiSettingsForm = {
  auto_extract_on_upload: boolean;
  auto_generate_opinion_draft: boolean;
  require_lawyer_review: boolean;
  min_confidence_score: number;
  supported_regional_languages: string[];
};

type TenantDetails = {
  code: string;
  slug: string;
  subscriptionTier: string;
  maxUsers: number;
  currentUserCount?: number;
};

const TAB_LABELS: Record<TabKey, string> = {
  organization: 'Organization',
  branding: 'Branding',
  ai: 'AI Settings',
};

const LANGUAGE_OPTIONS = [
  { value: 'hi', label: 'Hindi' },
  { value: 'ta', label: 'Tamil' },
  { value: 'te', label: 'Telugu' },
  { value: 'kn', label: 'Kannada' },
  { value: 'ml', label: 'Malayalam' },
  { value: 'mr', label: 'Marathi' },
  { value: 'gu', label: 'Gujarati' },
  { value: 'bn', label: 'Bengali' },
  { value: 'or', label: 'Odia' },
  { value: 'pa', label: 'Punjabi' },
  { value: 'as', label: 'Assamese' },
];

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/;

function isHexColor(value: string | undefined): value is string {
  return Boolean(value && HEX_COLOR_PATTERN.test(value));
}

function externalAssetUrl(value: unknown): string | undefined {
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : undefined;
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

export default function TenantSettingsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { token } = theme.useToken();
  const [orgForm] = Form.useForm<SettingsForm>();
  const [brandForm] = Form.useForm<BrandingForm>();
  const [aiForm] = Form.useForm<AiSettingsForm>();
  const [activeTab, setActiveTab] = useState<TabKey>('organization');
  const [dirtyTabs, setDirtyTabs] = useState<Partial<Record<TabKey, boolean>>>({});
  const [errorTabs, setErrorTabs] = useState<Partial<Record<TabKey, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [lastSavedText, setLastSavedText] = useState('Not saved yet');
  const [tenantDetails, setTenantDetails] = useState<TenantDetails>({
    code: '',
    slug: '',
    subscriptionTier: '',
    maxUsers: 100,
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [faviconRemoved, setFaviconRemoved] = useState(false);
  const [logoList, setLogoList] = useState<UploadFile[]>([]);
  const [faviconList, setFaviconList] = useState<UploadFile[]>([]);
  const [savedLogoUrl, setSavedLogoUrl] = useState<string | null>(null);
  const [savedFaviconUrl, setSavedFaviconUrl] = useState<string | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [faviconPreviewUrl, setFaviconPreviewUrl] = useState<string | null>(null);
  const orgBaseline = useRef<SettingsForm>({
    name: '',
    contactEmail: undefined,
    contactPhone: undefined,
    address: undefined,
  });
  const brandBaseline = useRef<BrandingForm>({
    primaryColor: '#1677ff',
    secondaryColor: '#52c41a',
    logoUrl: undefined,
    faviconUrl: undefined,
  });
  const aiBaseline = useRef<AiSettingsForm>({
    auto_extract_on_upload: true,
    auto_generate_opinion_draft: false,
    require_lawyer_review: true,
    min_confidence_score: 0.85,
    supported_regional_languages: [],
  });
  const settingsBaseline = useRef<Record<string, unknown>>({});
  const loadBranding = useTenantBrandingStore((s) => s.loadBranding);
  const branding = useTenantBrandingStore((s) => s.branding);
  const primaryColor = Form.useWatch('primaryColor', brandForm);
  const secondaryColor = Form.useWatch('secondaryColor', brandForm);
  const logoUrl = Form.useWatch('logoUrl', brandForm);
  const faviconUrl = Form.useWatch('faviconUrl', brandForm);
  const firmName = Form.useWatch('name', orgForm);
  const autoExtract = Form.useWatch('auto_extract_on_upload', aiForm);
  const autoGenerate = Form.useWatch('auto_generate_opinion_draft', aiForm);
  const requireLawyerReview = Form.useWatch('require_lawyer_review', aiForm);
  const confidenceScore = Form.useWatch('min_confidence_score', aiForm);

  const hasUnsavedChanges = Object.values(dirtyTabs).some(Boolean);

  const load = useCallback(async () => {
    try {
      const { data } = await tenantApi.getSettings();
      const d = data as Record<string, unknown>;
      const orgValues: SettingsForm = {
        name: d.name as string,
        contactEmail: (d.contactEmail as string) ?? undefined,
        contactPhone: (d.contactPhone as string) ?? undefined,
        address: (d.address as string) ?? undefined,
      };
      const brandValues: BrandingForm = {
        primaryColor: (d.primaryColor as string) ?? '#1677ff',
        secondaryColor: (d.secondaryColor as string) ?? '#52c41a',
        logoUrl: externalAssetUrl(d.logoUrl),
        faviconUrl: externalAssetUrl(d.faviconUrl),
      };
      setSavedLogoUrl((d.logoUrl as string) ?? null);
      setSavedFaviconUrl((d.faviconUrl as string) ?? null);
      const settings = (d.settings ?? {}) as Record<string, unknown>;
      const aiSettings = (settings.ai_settings ?? {}) as Record<string, unknown>;
      const aiValues: AiSettingsForm = {
        auto_extract_on_upload: (aiSettings.auto_extract_on_upload as boolean) ?? true,
        auto_generate_opinion_draft:
          (aiSettings.auto_generate_opinion_draft as boolean) ?? false,
        require_lawyer_review: (aiSettings.require_lawyer_review as boolean) ?? true,
        min_confidence_score: (aiSettings.min_confidence_score as number) ?? 0.85,
        supported_regional_languages:
          (aiSettings.supported_regional_languages as string[]) ?? [],
      };

      orgBaseline.current = orgValues;
      brandBaseline.current = brandValues;
      aiBaseline.current = aiValues;
      settingsBaseline.current = settings;
      orgForm.setFieldsValue(orgValues);
      brandForm.setFieldsValue(brandValues);
      aiForm.setFieldsValue(aiValues);
      setLogoRemoved(false);
      setFaviconRemoved(false);
      setTenantDetails({
        code: (d.code as string) ?? '',
        slug: (d.slug as string) ?? '',
        subscriptionTier: (d.subscriptionTier as string) ?? '',
        maxUsers: (d.maxUsers as number) ?? 100,
        currentUserCount: d.currentUserCount as number | undefined,
      });
      if (d.updatedAt) {
        setLastSavedText(new Date(d.updatedAt as string).toLocaleString());
      }
      setDirtyTabs({});
      setErrorTabs({});
    } catch {
      message.error('Failed to load tenant settings');
    }
  }, [aiForm, brandForm, orgForm]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (!faviconFile) {
      setFaviconPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(faviconFile);
    setFaviconPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [faviconFile]);

  useEffect(() => {
    if (!autoExtract && autoGenerate) {
      aiForm.setFieldValue('auto_generate_opinion_draft', false);
    }
  }, [aiForm, autoExtract, autoGenerate]);

  const markDirty = (tab: TabKey) => {
    setDirtyTabs((current) => ({ ...current, [tab]: true }));
  };

  const markError = (tab: TabKey) => {
    setErrorTabs((current) => ({ ...current, [tab]: true }));
  };

  const resetTab = (tab: TabKey) => {
    if (tab === 'organization') {
      orgForm.setFieldsValue(orgBaseline.current);
    } else if (tab === 'branding') {
      brandForm.setFieldsValue(brandBaseline.current);
      setLogoFile(null);
      setFaviconFile(null);
      setLogoRemoved(false);
      setFaviconRemoved(false);
      setLogoList([]);
      setFaviconList([]);
    } else {
      aiForm.setFieldsValue(aiBaseline.current);
    }
    setDirtyTabs((current) => ({ ...current, [tab]: false }));
    setErrorTabs((current) => ({ ...current, [tab]: false }));
  };

  const discardAll = () => {
    orgForm.setFieldsValue(orgBaseline.current);
    brandForm.setFieldsValue(brandBaseline.current);
    aiForm.setFieldsValue(aiBaseline.current);
    setLogoFile(null);
    setFaviconFile(null);
    setLogoRemoved(false);
    setFaviconRemoved(false);
    setLogoList([]);
    setFaviconList([]);
    setDirtyTabs({});
    setErrorTabs({});
  };

  const saveAll = async () => {
    if (!hasUnsavedChanges) return;
    setSaving(true);
    const validationErrors: TabKey[] = [];
    let orgValues: SettingsForm | undefined;
    let brandValues: BrandingForm | undefined;
    let aiValues: AiSettingsForm | undefined;

    if (dirtyTabs.organization) {
      try {
        orgValues = await orgForm.validateFields();
      } catch {
        markError('organization');
        validationErrors.push('organization');
      }
    }
    if (dirtyTabs.branding) {
      try {
        brandValues = await brandForm.validateFields();
      } catch {
        markError('branding');
        validationErrors.push('branding');
      }
    }
    if (dirtyTabs.ai) {
      try {
        aiValues = await aiForm.validateFields();
      } catch {
        markError('ai');
        validationErrors.push('ai');
      }
    }

    if (validationErrors.length) {
      message.error('Could not save. Fix the highlighted fields and try again.');
      setSaving(false);
      return;
    }

    try {
      if (orgValues || aiValues) {
        const settingsUpdate: Record<string, unknown> = {
          ...(orgValues ?? {}),
        };
        if (aiValues) {
          settingsUpdate.settings = {
            ...settingsBaseline.current,
            ai_settings: aiValues,
          };
        }
        await tenantApi.updateSettings(settingsUpdate);
      }

      if (brandValues) {
        const fd = new FormData();
        if (brandValues.primaryColor) fd.append('primaryColor', brandValues.primaryColor);
        if (brandValues.secondaryColor) fd.append('secondaryColor', brandValues.secondaryColor);
        if (brandValues.logoUrl !== brandBaseline.current.logoUrl) {
          fd.append('logoUrl', brandValues.logoUrl ?? '');
        }
        if (brandValues.faviconUrl !== brandBaseline.current.faviconUrl) {
          fd.append('faviconUrl', brandValues.faviconUrl ?? '');
        }
        if (logoFile) fd.append('logo', logoFile);
        if (faviconFile) fd.append('favicon', faviconFile);
        if (logoRemoved && !logoFile) fd.append('removeLogo', 'true');
        if (faviconRemoved && !faviconFile) fd.append('removeFavicon', 'true');
        await tenantApi.updateBranding(fd);
      }

      message.success('Settings saved');
      setLastSavedText('Just now');
      setLogoFile(null);
      setFaviconFile(null);
      setLogoRemoved(false);
      setFaviconRemoved(false);
      setLogoList([]);
      setFaviconList([]);
      await loadBranding();
      await load();
      setDirtyTabs({});
      setErrorTabs({});
    } catch {
      message.error('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleTabChange = (key: string) => {
    const nextTab = key as TabKey;
    if (nextTab === activeTab) return;
    if (!dirtyTabs[activeTab]) {
      setActiveTab(nextTab);
      return;
    }

    Modal.confirm({
      title: 'Leave without saving?',
      content: `Your changes to ${TAB_LABELS[activeTab]} will be lost.`,
      okText: 'Leave',
      cancelText: 'Keep editing',
      onOk: () => {
        resetTab(activeTab);
        setActiveTab(nextTab);
      },
    });
  };

  const handleLogoUpload = (file: RcFile) => {
    if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
      message.error('Logo must be a PNG, JPG, or SVG file.');
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      message.error('Logo must be smaller than 5 MB.');
      return false;
    }
    setLogoFile(file);
    setLogoRemoved(false);
    setLogoList([{ uid: '-logo', name: file.name, status: 'done', originFileObj: file }]);
    markDirty('branding');
    return false;
  };

  const handleFaviconUpload = (file: RcFile) => {
    if (!['image/png', 'image/jpeg', 'image/svg+xml', 'image/x-icon'].includes(file.type)) {
      message.error('Favicon must be a PNG, JPG, SVG, or ICO file.');
      return false;
    }
    if (file.size > 1024 * 1024) {
      message.error('Favicon must be smaller than 1 MB.');
      return false;
    }
    setFaviconFile(file);
    setFaviconRemoved(false);
    setFaviconList([
      { uid: '-favicon', name: file.name, status: 'done', originFileObj: file },
    ]);
    markDirty('branding');
    return false;
  };

  const tabLabel = (tab: TabKey) => (
    <Space size={4}>
      <span>{TAB_LABELS[tab]}</span>
      {errorTabs[tab] ? (
        <Badge status="error" dot />
      ) : dirtyTabs[tab] ? (
        <Badge status="warning" dot />
      ) : null}
    </Space>
  );

  const primaryPreview = isHexColor(primaryColor) ? primaryColor : '#1677ff';
  const secondaryPreview = isHexColor(secondaryColor) ? secondaryColor : '#52c41a';
  const primaryContrast = contrastRatio(primaryPreview, '#ffffff');
  const logoPreview = logoRemoved
    ? null
    : logoPreviewUrl || logoUrl || savedLogoUrl || branding?.logoUrl;
  const faviconPreview = faviconRemoved
    ? null
    : faviconPreviewUrl || faviconUrl || savedFaviconUrl || branding?.faviconUrl;
  const currentUserCount = tenantDetails.currentUserCount;
  const usagePercent =
    currentUserCount !== undefined && tenantDetails.maxUsers > 0
      ? Math.min(100, (currentUserCount / tenantDetails.maxUsers) * 100)
      : 0;

  if (!canManageTenantBranding(user?.roles)) {
    return (
      <Result
        status="403"
        title="You do not have access to Tenant settings"
        subTitle="Ask a firm admin or branding delegate."
        extra={
          <Button type="primary" onClick={() => navigate('/dashboard')}>
            Back to Dashboard
          </Button>
        }
      />
    );
  }

  const organizationTab = (
    <Form
      form={orgForm}
      layout="vertical"
      validateTrigger="onBlur"
      onValuesChange={() => markDirty('organization')}
      onFinishFailed={() => markError('organization')}
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={14}>
            <Card title="Profile">
              <Form.Item
                name="name"
                label="Firm name"
                rules={[{ required: true, message: 'Firm name is required.' }]}
              >
                <Input placeholder="e.g. Sharma & Associates" />
              </Form.Item>
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card title="Contact">
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="contactEmail"
                    label="Contact email"
                    rules={[{ type: 'email', message: 'Enter a valid email address.' }]}
                  >
                    <Input placeholder="name@yourfirm.com" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="contactPhone"
                    label="Contact phone"
                    rules={[
                      {
                        pattern: PHONE_PATTERN,
                        message: 'Enter a valid phone number.',
                      },
                    ]}
                  >
                    <Input placeholder="+91 00000 00000" />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item
                name="address"
                label="Address"
                extra="Shown on issued opinions and invoices."
              >
                <Input.TextArea rows={3} placeholder="Street, city, region, postal code" />
              </Form.Item>
            </Card>
          </Col>
        </Row>

        <Card title="Identity and plan" extra={<Text type="secondary">Read-only</Text>}>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={8}>
              <Text strong>Firm code</Text>
              <Input
                readOnly
                value={tenantDetails.code}
                suffix={<LockOutlined aria-label="Locked" />}
                style={{ marginTop: 8 }}
              />
            </Col>
            <Col xs={24} md={8}>
              <Text strong>Slug</Text>
              <Input
                readOnly
                value={tenantDetails.slug}
                suffix={<LockOutlined aria-label="Locked" />}
                style={{ marginTop: 8 }}
              />
            </Col>
            <Col xs={24} md={8}>
              <Text strong>Subscription tier</Text>
              <Input
                readOnly
                value={tenantDetails.subscriptionTier}
                suffix={<LockOutlined aria-label="Locked" />}
                style={{ marginTop: 8 }}
              />
            </Col>
          </Row>
          <div style={{ marginTop: 24 }}>
            <Space align="center" size={8}>
              <Text strong>Users</Text>
              <Tag icon={<LockOutlined />} color="default">
                Locked
              </Tag>
            </Space>
            {currentUserCount !== undefined ? (
              <Progress
                percent={usagePercent}
                format={() =>
                  `${currentUserCount} of ${tenantDetails.maxUsers} used`
                }
                status={usagePercent >= 100 ? 'exception' : 'active'}
                style={{ marginTop: 8 }}
              />
            ) : (
              <Text type="secondary">Usage information is unavailable.</Text>
            )}
            <div style={{ marginTop: 8 }}>
              <Text type="secondary">Need changes? </Text>
              <Link href="mailto:support@legalops.com">Contact support</Link>
            </div>
          </div>
        </Card>
      </Space>
    </Form>
  );

  const brandingTab = (
    <Form
      form={brandForm}
      layout="vertical"
      validateTrigger="onBlur"
      onValuesChange={() => markDirty('branding')}
      onFinishFailed={() => markError('branding')}
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card title="Brand assets">
              <Form.Item
                name="primaryColor"
                label="Primary color"
                rules={[
                  {
                    pattern: HEX_COLOR_PATTERN,
                    message: 'Enter a 6-digit hex colour, for example #1677ff.',
                  },
                ]}
              >
                <Input
                  placeholder="#1677ff"
                  prefix={
                    <input
                      type="color"
                      aria-label="Choose primary color"
                      value={primaryPreview}
                      onChange={(event) => {
                        brandForm.setFieldValue('primaryColor', event.target.value);
                        markDirty('branding');
                      }}
                      style={{ width: 28, height: 24, padding: 0, border: 0 }}
                    />
                  }
                  suffix={
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        brandForm.setFieldValue('primaryColor', '#1677ff');
                        markDirty('branding');
                      }}
                    >
                      Reset
                    </Button>
                  }
                />
              </Form.Item>
              <Form.Item
                name="secondaryColor"
                label="Secondary color"
                rules={[
                  {
                    pattern: HEX_COLOR_PATTERN,
                    message: 'Enter a 6-digit hex colour, for example #52c41a.',
                  },
                ]}
              >
                <Input
                  placeholder="#52c41a"
                  prefix={
                    <input
                      type="color"
                      aria-label="Choose secondary color"
                      value={secondaryPreview}
                      onChange={(event) => {
                        brandForm.setFieldValue('secondaryColor', event.target.value);
                        markDirty('branding');
                      }}
                      style={{ width: 28, height: 24, padding: 0, border: 0 }}
                    />
                  }
                  suffix={
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        brandForm.setFieldValue('secondaryColor', '#52c41a');
                        markDirty('branding');
                      }}
                    >
                      Reset
                    </Button>
                  }
                />
              </Form.Item>

              <div style={{ marginBottom: 16 }}>
                <Text strong>Logo</Text>
                <Paragraph type="secondary" style={{ margin: '4px 0 8px' }}>
                  PNG, JPG, or SVG. Maximum size 5 MB.
                </Paragraph>
                <Upload.Dragger
                  accept="image/png,image/jpeg,image/svg+xml"
                  fileList={logoList}
                  beforeUpload={handleLogoUpload}
                  showUploadList={false}
                >
                  {logoPreview ? (
                    <>
                      <Image
                        src={logoPreview}
                        alt="Logo preview"
                        preview={false}
                        style={{ maxHeight: 72, maxWidth: 180, objectFit: 'contain' }}
                      />
                      <p className="ant-upload-text">Click or drop to replace</p>
                    </>
                  ) : (
                    <>
                      <p className="ant-upload-drag-icon">
                        <UploadOutlined />
                      </p>
                      <p className="ant-upload-text">Drag and drop or select a logo</p>
                    </>
                  )}
                </Upload.Dragger>
                {logoRemoved ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setLogoRemoved(false);
                      brandForm.setFieldValue('logoUrl', brandBaseline.current.logoUrl);
                      markDirty('branding');
                    }}
                  >
                    Keep current logo
                  </Button>
                ) : logoPreview ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      if (logoFile) {
                        setLogoFile(null);
                        setLogoList([]);
                      } else {
                        setLogoRemoved(true);
                        brandForm.setFieldValue('logoUrl', undefined);
                      }
                      markDirty('branding');
                    }}
                  >
                    Remove logo
                  </Button>
                ) : null}
              </div>

              <div>
                <Text strong>Favicon</Text>
                <Paragraph type="secondary" style={{ margin: '4px 0 8px' }}>
                  PNG, JPG, SVG, or ICO. Maximum size 1 MB.
                </Paragraph>
                <Upload.Dragger
                  accept="image/png,image/jpeg,image/svg+xml,image/x-icon"
                  fileList={faviconList}
                  beforeUpload={handleFaviconUpload}
                  showUploadList={false}
                >
                  {faviconPreview ? (
                    <>
                      <Image
                        src={faviconPreview}
                        alt="Favicon preview"
                        preview={false}
                        style={{ width: 32, height: 32, objectFit: 'contain' }}
                      />
                      <p className="ant-upload-text">Click or drop to replace</p>
                    </>
                  ) : (
                    <>
                      <p className="ant-upload-drag-icon">
                        <UploadOutlined />
                      </p>
                      <p className="ant-upload-text">Drag and drop or select a favicon</p>
                    </>
                  )}
                </Upload.Dragger>
                {faviconRemoved ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      setFaviconRemoved(false);
                      brandForm.setFieldValue('faviconUrl', brandBaseline.current.faviconUrl);
                      markDirty('branding');
                    }}
                  >
                    Keep current favicon
                  </Button>
                ) : faviconPreview ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => {
                      if (faviconFile) {
                        setFaviconFile(null);
                        setFaviconList([]);
                      } else {
                        setFaviconRemoved(true);
                        brandForm.setFieldValue('faviconUrl', undefined);
                      }
                      markDirty('branding');
                    }}
                  >
                    Remove favicon
                  </Button>
                ) : null}
              </div>

              <Collapse
                ghost
                items={[
                  {
                    key: 'external',
                    label: 'Use an external URL instead',
                    children: (
                      <>
                        <Paragraph type="secondary">
                          Uploaded files take priority over external URLs.
                        </Paragraph>
                        <Form.Item
                          name="logoUrl"
                          label="Logo URL"
                          rules={[{ type: 'url', message: 'Enter a valid URL.' }]}
                        >
                          <Input placeholder="https://example.com/logo.png" />
                        </Form.Item>
                        <Form.Item
                          name="faviconUrl"
                          label="Favicon URL"
                          rules={[{ type: 'url', message: 'Enter a valid URL.' }]}
                        >
                          <Input placeholder="https://example.com/favicon.ico" />
                        </Form.Item>
                      </>
                    ),
                  },
                ]}
              />
            </Card>
          </Space>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="Live preview">
            <div
              style={{
                border: `1px solid ${token.colorBorderSecondary}`,
                borderRadius: token.borderRadius,
                padding: 16,
                background: token.colorBgLayout,
              }}
            >
              <Space align="center" size={12}>
                {logoPreview ? (
                  <Image
                    src={logoPreview}
                    alt=""
                    preview={false}
                    style={{ maxWidth: 120, maxHeight: 48, objectFit: 'contain' }}
                  />
                ) : (
                  <Text type="secondary">logo</Text>
                )}
                <Text strong>{firmName || branding?.name || 'Your organization'}</Text>
              </Space>
              <div
                style={{
                  marginTop: 16,
                  padding: 12,
                  borderRadius: token.borderRadius,
                  background: primaryPreview,
                  color: '#ffffff',
                  fontWeight: 600,
                }}
              >
                Sidebar and primary action
              </div>
              <Button
                style={{
                  marginTop: 12,
                  background: secondaryPreview,
                  borderColor: secondaryPreview,
                  color: '#ffffff',
                }}
              >
                Sample action
              </Button>
            </div>
            <Alert
              showIcon
              type={primaryContrast >= 4.5 ? 'success' : 'warning'}
              message={
                primaryContrast >= 4.5
                  ? `Contrast check passes (${primaryContrast.toFixed(1)}:1)`
                  : `Contrast warning (${primaryContrast.toFixed(1)}:1). Use darker text or a darker primary color.`
              }
              style={{ marginTop: 16 }}
            />
          </Card>
        </Col>
      </Row>
    </Form>
  );

  const aiTab = (
    <Form
      form={aiForm}
      layout="vertical"
      validateTrigger="onBlur"
      onValuesChange={() => markDirty('ai')}
      onFinishFailed={() => markError('ai')}
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card title="Document processing">
          <Space direction="vertical" size={0} style={{ width: '100%' }}>
            {[
              {
                name: 'auto_extract_on_upload',
                title: 'Auto-extract data on document upload',
                description:
                  'Reads uploaded documents and fills in structured fields automatically.',
              },
              {
                name: 'auto_generate_opinion_draft',
                title: 'Auto-generate opinion draft after extraction',
                description:
                  'Creates a first draft once extraction finishes. Needs auto-extract.',
              },
              {
                name: 'require_lawyer_review',
                title: 'Require lawyer review before issuing',
                description:
                  'A lawyer must approve every AI-assisted opinion before it is issued.',
              },
            ].map((setting, index) => {
              const isAutoGenerate = setting.name === 'auto_generate_opinion_draft';
              const disabled = isAutoGenerate && !autoExtract;
              const control = (
                <Form.Item
                  name={setting.name}
                  valuePropName="checked"
                  noStyle
                >
                  <Switch disabled={disabled} />
                </Form.Item>
              );
              return (
                <div
                  key={setting.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '16px 0',
                    borderBottom: index < 2 ? `1px solid ${token.colorBorderSecondary}` : undefined,
                  }}
                >
                  <div>
                    <Text strong>{setting.title}</Text>
                    <div>
                      <Text type="secondary">{setting.description}</Text>
                    </div>
                  </div>
                  {disabled ? (
                    <Tooltip title="Turn on auto-extract to enable draft generation.">
                      {control}
                    </Tooltip>
                  ) : (
                    control
                  )}
                </div>
              );
            })}
          </Space>
          {!requireLawyerReview ? (
            <Alert
              showIcon
              type="warning"
              icon={<WarningOutlined />}
              message="Opinions can be issued without human review."
              description="Consider an admin-only permission or confirmation before turning this off."
              style={{ marginTop: 16 }}
            />
          ) : null}
        </Card>

        <Card title="Extraction preferences">
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <Form.Item
                name="min_confidence_score"
                label="Minimum confidence for auto-extraction"
                extra="Fields below this score are flagged for manual check."
                rules={[{ required: true }]}
              >
                <Slider min={0.5} max={1} step={0.05} />
              </Form.Item>
              <InputNumber
                min={0.5}
                max={1}
                step={0.05}
                precision={2}
                value={confidenceScore ?? 0.85}
                onChange={(value) =>
                  aiForm.setFieldValue('min_confidence_score', value ?? 0.85)
                }
                style={{ width: '100%' }}
              />
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="supported_regional_languages"
                label="Supported regional languages"
                extra="Empty selection means English only."
              >
                <Select
                  mode="multiple"
                  options={LANGUAGE_OPTIONS}
                  placeholder="Select languages"
                  allowClear
                  maxTagCount="responsive"
                />
              </Form.Item>
            </Col>
          </Row>
        </Card>
      </Space>
    </Form>
  );

  return (
    <div style={{ width: '100%', maxWidth: 1200, margin: '0 auto', paddingBottom: hasUnsavedChanges ? 96 : 0 }}>
      <div style={{ marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>
          Tenant settings
        </Title>
        <Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
          Organization profile and branding. Requires firm admin or delegated branding role.
        </Paragraph>
        <Text type="secondary">Last saved: {lastSavedText}</Text>
      </div>

      <Card size="small" style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={8}>
            <Text type="secondary">Plan</Text>
            <div>
              <Text strong>{tenantDetails.subscriptionTier || '—'}</Text>
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <Text type="secondary">Users</Text>
            <div>
              <Text strong>
                {currentUserCount !== undefined
                  ? `${currentUserCount} / ${tenantDetails.maxUsers}`
                  : `— / ${tenantDetails.maxUsers}`}
              </Text>
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <Text type="secondary">Firm code</Text>
            <div>
              <Text strong>{tenantDetails.code || '—'}</Text>
            </div>
          </Col>
        </Row>
      </Card>

      <Tabs
        activeKey={activeTab}
        onChange={handleTabChange}
        tabBarStyle={{ overflowX: 'auto', whiteSpace: 'nowrap' }}
        items={[
          {
            key: 'organization',
            label: tabLabel('organization'),
            children: organizationTab,
          },
          {
            key: 'branding',
            label: tabLabel('branding'),
            children: brandingTab,
          },
          {
            key: 'ai',
            label: tabLabel('ai'),
            children: aiTab,
          },
        ]}
      />

      {hasUnsavedChanges ? (
        <div
          style={{
            position: 'fixed',
            left: 220,
            right: 0,
            bottom: 0,
            zIndex: 100,
            borderTop: `1px solid ${token.colorBorderSecondary}`,
            background: token.colorBgContainer,
            boxShadow: '0 -4px 12px rgba(0,0,0,0.08)',
          }}
        >
          <div
            style={{
              maxWidth: 1200,
              margin: '0 auto',
              padding: '12px 24px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <Text strong>You have unsaved changes</Text>
            <Space>
              <Button onClick={discardAll}>Discard</Button>
              <Button type="primary" loading={saving} onClick={saveAll}>
                Save changes
              </Button>
            </Space>
          </div>
        </div>
      ) : null}
    </div>
  );
}
