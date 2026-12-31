import { sendWhatsApp } from '../../lib/share';
import { rupees } from '../../lib/format';
import { madeWithText } from '../../lib/madeWith';
import type { T } from '../../lib/i18n';
import type { Item } from './api';

/** Shares an item on WhatsApp with its selling price, never the discounted price or the buying price. */
export function shareItemPrice(t: T, item: Pick<Item, 'name' | 'selling_price' | 'image_path'>) {
  return sendWhatsApp(t('price_share', { name: item.name, price: rupees(item.selling_price) }) + (item.image_path ? `\n${item.image_path}` : '') + madeWithText('ratelist'));
}
