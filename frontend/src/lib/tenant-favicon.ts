export function setTenantFavicon(url: string | null | undefined): void {
  const existing = document.querySelector<HTMLLinkElement>('link[data-tenant-favicon]');
  const faviconUrl = url?.trim();

  if (!faviconUrl) {
    existing?.remove();
    return;
  }

  const link = existing ?? document.createElement('link');
  link.rel = 'icon';
  link.href = faviconUrl;
  link.dataset.tenantFavicon = 'true';

  if (!existing) {
    document.head.appendChild(link);
  }
}
