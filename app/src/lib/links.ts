/** Which app a shared link belongs to, for labels like "YouTube" or "TikTok". */
export function appOf(url: string): string {
  const h = (() => {
    try {
      return new URL(url).hostname.replace(/^www\.|^m\./, '');
    } catch {
      return '';
    }
  })();
  if (/youtu\.?be/.test(h)) return 'YouTube';
  if (h.includes('tiktok')) return 'TikTok';
  if (h.includes('instagram')) return 'Instagram';
  if (h.includes('facebook') || h === 'fb.watch') return 'Facebook';
  if (h === 'x.com' || h.includes('twitter')) return 'X';
  if (h.includes('linkedin')) return 'LinkedIn';
  if (h.includes('snapchat')) return 'Snapchat';
  return h || 'Web';
}
