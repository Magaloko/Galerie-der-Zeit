import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect,it } from 'vitest';
import { LeadPhotoAttachments } from '@/components/leads/lead-photo-attachments';
it('shows only protected reference photo URLs, never arbitrary client URLs',()=>{
  const url='/api/lead-photos/11111111-1111-4111-8111-111111111111';
  const html=renderToStaticMarkup(<LeadPhotoAttachments attachments={[{url,mime:'image/webp'},{url:'https://attacker.invalid/pixel',mime:'image/webp'},{url:'javascript:alert(1)',mime:'image/webp'}]}/>);
  expect(html).toContain(url);expect(html).toContain('Фото клиента 1');expect(html).not.toContain('attacker');expect(html).not.toContain('javascript:');
  expect(renderToStaticMarkup(<LeadPhotoAttachments/>)).toBe('');
});
