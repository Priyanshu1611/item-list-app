import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getPref, setPref } from './prefs';

const en = {
  app_name: 'MyDukanBook',
  plan_title: 'Plans', plan_free: 'Free plan', plan_dukan: 'Dukan plan', plan_dukan_plus: 'Dukan Plus',
  plan_used: '{n} of {limit} free bills used this month', plan_full: 'Free bills for this month are used up',
  plan_warn_body: 'You are close to the free limit. Paid plans have unlimited bills.', plan_full_body: 'New bills can be made again from the 1st of next month, or with a paid plan.',
  plan_see: 'See plans', plan_renews: 'valid till {date}', plan_resets: 'Free bills start again on the 1st of every month.',
  plan_current: 'Current plan', plan_per_year: '/ year', plan_free_note: 'Up to 50 bills a month', plan_dukan_note: '₹499 for the first year for the first 50 shops',
  plan_soon: 'Coming soon, for bigger shops', plan_pt_50: '50 bills every month', plan_pt_all: 'Khata, rate list, staff, print and WhatsApp',
  plan_pt_unlimited: 'Unlimited bills', plan_free_open: 'Free during launch, with no bill limit', plan_pt_open: 'Unlimited bills for now', plan_pt_setup: 'Help setting up your shop',
  plan_pay_soon: 'Online payment is coming soon', plan_pay_soon_body: 'Keep using MyDukanBook free until then. We will tell you in the app at least 30 days before paid plans start.',
  dl_app: 'Download app', dl_short: 'App', dl_title: 'Add MyDukanBook to your phone', dl_ok: 'OK',
  dl_ios1: 'Tap Share (the square with an arrow) in Safari\'s bar below', dl_ios2: 'Tap "Add to Home Screen", then "Add"',
  dl_iosx1: 'Open this page in Safari: tap the ⋯ or Share button and choose "Open in Safari"', dl_iosx2: 'Tap "Download app" again there',
  dl_and1: 'Tap the ⋮ menu at the top right of Chrome', dl_and2: 'Choose "Install app" or "Add to Home screen"', dl_and3: 'Tap "Install"',
  dl_pc1: 'In Chrome or Edge, click the install icon at the right of the address bar', dl_pc2: 'Or open the browser menu and choose "Install MyDukanBook"',
  limit_reached: 'This month\'s 50 free bills are used up. See plans to keep billing.',
  back: 'Back', close: 'Close', cancel: 'Cancel', save: 'Save', saving: 'Saving…', retry: 'Try again',
  loading: 'Loading…', delete: 'Delete', edit: 'Edit', add: 'Add', search: 'Search', optional: 'optional',
  saved: 'Saved', see_all: 'See all', change: 'Change', copy: 'Copy', copied: 'Copied',

  tab_home: 'Today', tab_bills: 'Bills', tab_khata: 'Khata', tab_items: 'Items', tab_shop: 'Shop',

  login_title: 'Bills, khata and price list for your shop',
  login_body: 'Make GST and non-GST bills, keep udhaar in the khata, and share prices on WhatsApp. Works on phone and computer.',
  login_google: 'Continue with Google', login_wait: 'Opening Google…', login_terms: 'Your shop data stays private to your shop.',
  login_or: 'or',
  login_email_label: 'Email', login_email_ph: 'you@example.com',
  login_email_btn: 'Email me a sign-in link',
  login_email_invalid: 'Enter a valid email address',
  login_email_sent_title: 'Check your email',
  login_email_sent: 'We sent a sign-in link to {email}. Open it on this phone to sign in — it works even inside Instagram or WhatsApp.',
  inapp_title: 'Open in Chrome or Safari for Google',
  inapp_body: 'Google sign-in does not work inside Instagram, WhatsApp or other apps. Open this page in your phone\u2019s browser, or just use email sign-in below — it works right here.',
  copy_link: 'Copy link', link_copied: 'Link copied',
  trust_free: 'Free to use', trust_nocard: 'No card needed', trust_private: 'Private to your shop', trust_delete: 'Delete on request',

  try_demo: 'Try a demo shop — no sign-up', demo_title: 'Demo shop',
  demo_banner: 'This is a demo shop. Bills here aren\'t saved.', demo_save_cta: 'Save your shop — free',
  demo_tap_items: 'Tap an item to add it', demo_your_bill: 'Your bill', demo_empty: 'No items yet. Tap one above.',
  demo_gst_incl: 'Total, including GST {amount}', demo_print: 'Print bill', demo_print_failed: 'Could not print. Try again in Chrome or Safari.',
  demo_add_item: 'Add {name}, {price}', demo_remove_item: 'Remove one {name}',

  setup_title: 'Set up your shop', setup_create: 'Start a new shop', setup_create_body: 'You become the owner. You can add staff later.',
  setup_join: 'Join a shop as staff', setup_join_body: 'Use the 8-letter code from the shop owner.',
  shop_name: 'Shop name', shop_name_ph: 'e.g. Sharma General Store', create_shop: 'Create shop',
  join_code: 'Join code', join_code_ph: 'e.g. H7LL-DUL4', join_shop: 'Join shop',
  need_name: 'Enter the shop name.', need_code: 'Enter the code from the shop owner.', sign_out: 'Sign out',

  home_sales_today: 'Sales today', home_bills_n: '{n} bills', home_got_today: 'Received today',
  home_to_collect: 'Udhaar to collect', home_from_n: 'from {n} customers', home_from_1: 'from 1 customer', home_bills_1: '1 bill', new_bill: 'New bill',
  got_payment: 'Got payment', recent_bills: 'Recent bills', no_bills_today: 'No bills yet today.',
  home_setup_gst: 'Add your GSTIN and address so they print on bills.', home_setup_gst_btn: 'Add shop details',

  est_save: 'Save as estimate', est_saved: 'Estimate {no} saved', est_title: 'Estimate', est_list: 'Estimates', est_tab_bills: 'Bills',
  est_none: 'No estimates yet', est_none_body: 'Make a bill, then tap Save as estimate. Send it to the customer, and turn it into a bill when they buy.',
  est_note: 'Estimate only. Not a sale, not in khata, not a tax invoice.', est_open: 'Open', est_billed: 'Billed {no}',
  est_make_bill: 'Make bill from this', est_view_bill: 'Open bill {no}', est_from: 'From estimate {no}', est_search: 'Estimate number or customer',
  challan_save: 'Save as delivery challan', challan_saved: 'Delivery challan {no} saved', challan_title: 'Delivery challan', challan_list: 'Challans',
  challan_none: 'No delivery challans yet', challan_none_body: 'Make a bill, then tap Save as delivery challan to send the goods now and bill later.',
  challan_note: 'Delivery challan only. Not a sale, not in khata, not a tax invoice.', challan_open: 'Open', challan_billed: 'Billed {no}',
  challan_make_bill: 'Make bill from this', challan_view_bill: 'Open bill {no}', challan_from: 'From delivery challan {no}', challan_search: 'Challan number or customer',
  bills_title: 'Bills', search_bills: 'Bill number or customer', f_today: 'Today', f_month: 'This month', f_all: 'All',
  no_bills: 'No bills here', no_bills_body: 'Bills you make show up here. Each bill gets its own number.',
  cancelled: 'Cancelled', gst_bill: 'GST bill', non_gst_bill: 'Non-GST bill', paid: 'Paid', due_amount: '{amount} due',
  walk_in: 'Walk-in customer', gst_report: 'GST summary', suggest_feature: 'Suggest a feature', services_title: 'Get help setting up',

  bill_type: 'Bill type', customer: 'Customer', choose_customer: 'Choose customer', add_customer: 'Add customer',
  vb_open: 'Speak the bill', vb_title: 'Speak the bill', vb_hint: 'Say items like "do bag cement teen sau assi, ek PVC pipe". Check the list, then add.',
  vb_speak: 'Tap and speak', vb_more: 'Speak more', vb_listening: 'Listening… tap to stop', vb_no_mic: 'Tap the box below and use your keyboard\'s mic (the 🎤 on the keyboard), or type the items.',
  vb_heard: 'Heard', vb_ph: 'do bag cement teen sau assi, ek PVC pipe', vb_add: 'Add {n} to bill', vb_no_rate: 'rate not heard', vb_new_item: 'new item', vb_mic_denied: 'Allow the microphone to speak the bill.', vb_failed: 'Could not hear that. Try again, or type it.',
  new_purchase: 'New purchase', pur_subtitle: 'Record a supplier\'s bill', pur_choose_supplier: 'Choose supplier', pur_choose_supplier_hint: 'Which supplier is this bill from?',
  pur_bill_no: 'Supplier bill no.', pur_bill_no_ph: 'their bill number', pur_date: 'Date', pur_amount: 'Bill amount', pur_gst_amount: 'GST in the bill', pur_gst_hint: 'For your input credit. Leave blank if unsure.',
  pur_payment: 'Payment to supplier', pur_unpaid: 'Unpaid', pur_paid_full: 'Paid', pur_paid_now: 'Paid now',
  pur_to_khata: 'You will owe {name} {amount}', pur_save: 'Save purchase', pur_saved: 'Purchase saved',
  pur_need_supplier: 'Choose the supplier.', pur_need_amount: 'Enter the bill amount.', pur_gst_too_high: 'GST cannot be more than the bill amount.', pur_paid_too_high: 'Paid cannot be more than the bill amount.',
  choose_supplier: 'Choose supplier', add_supplier: 'Add supplier', purchases_title: 'Purchases', new_purchase_btn: 'New purchase',
  pur_from: 'Purchase {no}', pur_paid_on: 'Paid on purchase {no}', pur_cancelled_entry: 'Purchase {no} cancelled',
  search_items: 'Search item, or type a name to add', add_one_time: 'Add "{name}" for this bill only',
  qty: 'Qty', rate: 'Rate', discount: 'Disc %', gst_pct: 'GST %', amount: 'Amount', remove: 'Remove',
  empty_bill: 'Search an item above to start the bill.', subtotal: 'Subtotal', discount_total: 'Discount',
  taxable: 'Taxable value', cgst: 'CGST', sgst: 'SGST', igst: 'IGST', round_off: 'Round off', total: 'Total',
  items_n: '{n} items', paid_now: 'Paid now', full: 'Full', udhaar: 'Udhaar', part: 'Part', payment: 'Payment',
  more: 'More', less: 'Less', add_by_enter: 'Press Enter to add the first match',
  mode_cash: 'Cash', mode_upi: 'UPI', mode_card: 'Card', mode_bank: 'Bank', mode_cheque: 'Cheque', mode_other: 'Other',
  to_khata: '{amount} goes to {name}\'s khata', need_customer_udhaar: 'Choose a customer to give udhaar.',
  save_bill: 'Save bill', bill_date: 'Bill date', notes: 'Note on bill', price_incl: 'Price includes GST',
  need_gstin: 'Add your GSTIN in Shop settings to make GST bills.', open_settings: 'Open Shop settings',
  buyer_details: 'Customer details on bill', buyer_name: 'Name', buyer_phone: 'Phone', buyer_gstin: 'Customer GSTIN',
  buyer_address: 'Address', buyer_state: 'State (place of supply)', inter_state: 'Other state: IGST applies',
  big_b2c: 'For GST bills of ₹50,000 or more, add the customer\'s name, address and state.',
  unit: 'Unit', bill_saved: 'Bill {no} saved', discard_bill: 'Clear this bill?', discard_body: 'The items you added will be removed.',
  clear: 'Clear', review_bill: 'Review bill', edit_items: 'Edit items', paid_must: 'Paid amount must be between 0 and the total.',

  bill_no: 'Bill no.', print_a4: 'Print (A4)', print_receipt: 'Receipt', share_whatsapp: 'Send on WhatsApp',
  share_pdf: 'Share PDF', send_text: 'Send as text + pay link', cancel_bill: 'Cancel bill', cancel_reason: 'Reason for cancelling',
  cancel_title: 'Cancel bill {no}?', cancel_body: 'The bill stays in your records marked cancelled. Its amount is reversed in the khata.',
  keep_bill: 'Keep bill', bill_cancelled: 'Bill cancelled', open_khata: 'Open khata', paid_by: 'Paid by {mode}',
  balance_due: 'Balance due', place_of_supply: 'Place of supply', hsn: 'HSN', bill_whatsapp: 'Bill {no} from {shop}\nAmount: {amount}\nDate: {date}',
  thank_you: 'Thank you, visit again',

  month: 'Month', taxable_value: 'Taxable value', total_tax: 'Total tax', no_sales_month: 'No bills in this month.',
  gst_report_note: 'Totals from bills made in MyDukanBook, excluding cancelled bills. Check with your accountant before filing.',
  rep_sales: 'Sales', rep_received: 'Received', rep_on_credit: 'On credit', rep_received_by: 'Received by',
  rep_mode_none: 'Not recorded', rep_purchases: 'Purchases', rep_pur_due: 'Yet to pay suppliers', rep_outstanding: 'Outstanding right now',
  rep_to_collect: 'To collect', rep_to_pay: 'To pay', rep_from_parties_n: 'from {n} parties', rep_to_parties_n: 'to {n} parties', rep_from_parties_1: 'from 1 party', rep_to_parties_1: 'to 1 party',
  rep_no_data: 'No sales or purchases this month', rep_net: 'Net (sales − purchases)',
  non_gst_sales: 'Non-GST sales', download_csv: 'Download CSV',

  khata_title: 'Khata', you_get: 'You\'ll get', you_give: 'You\'ll give', settled: 'Settled',
  add_party: 'Add customer', search_party: 'Search name or phone', customers: 'Customers', suppliers: 'Suppliers',
  khata_empty: 'No khata yet', khata_empty_body: 'Add a customer to write down udhaar and payments. Bills with a customer are added here automatically.',
  total_get: 'Total to get', total_give: 'Total to give',

  gave: 'You gave', got: 'You got', gave_hint: 'Goods or money given', got_hint: 'Payment received',
  balance: 'Balance', remind: 'Remind on WhatsApp', call: 'Call', entries: 'Entries', from_bill: 'Bill {no}', paid_on_bill: 'Paid on bill {no}', bill_cancelled_entry: 'Bill {no} cancelled', cancelled_tag: 'Cancelled',
  delete_entry: 'Delete entry?', delete_entry_body: 'Only use this for a mistake. The owner can see deleted entries in records.',
  opening_balance: 'Opening balance', opening_hint: 'Money they owed you before you started this khata. Use a minus sign if you owed them.',
  voice_btn: 'Voice reminder', voice_title: 'Voice reminder on WhatsApp', voice_file: 'reminder',
  voice_intro: 'Record a short voice note in your own voice. Customers listen to a voice they know. Read this, or say it your way:',
  voice_script: 'Namaste {name} ji, {shop} se yaad dila rahe hain. Aapke {amount} baaki hain.', voice_script_upi: 'Payment ka UPI link message mein hai. Dhanyavaad.', voice_script_end: 'Dhanyavaad.',
  voice_record: 'Record', voice_stop: 'Stop', voice_again: 'Record again', voice_send: 'Send voice note',
  voice_step2_upi: 'Then send the message with the UPI pay link:', voice_step2: 'Then send the written reminder:',
  voice_mic_denied: 'Allow the microphone to record a voice note.', voice_too_short: 'That was too short. Tap Record and speak.', voice_downloaded: 'Voice note saved. Attach it in WhatsApp.',
  reminder_upi: 'Pay {amount} by UPI (GPay, PhonePe, Paytm):\n{link}',
  reminder_text: 'Namaste {name}, your balance at {shop} is {amount}. Please pay when you can. Thank you.',
  no_entries: 'No entries yet', no_entries_body: 'Tap "You gave" for udhaar or "You got" when they pay.',
  edit_party: 'Edit details', entry_saved: 'Entry saved', amount_needed: 'Enter an amount more than 0.',
  date: 'Date', mode: 'Paid by', note: 'Note', note_ph: 'e.g. 2 bags cement',

  party_name: 'Name', phone: 'Mobile number', party_type: 'Type', customer_one: 'Customer', supplier_one: 'Supplier',
  gstin: 'GSTIN', state: 'State', address: 'Address', name_needed: 'Enter a name.', phone_bad: 'Enter a 10-digit mobile number.',
  gstin_bad: 'This GSTIN does not look right. Check the 15 characters.',

  items_title: 'Items', add_item: 'Add item', search_item_list: 'Search items', all: 'All',
  import_excel: 'Import from Excel', export_excel: 'Export to Excel', items_none_export: 'No items to export yet.',
  import_web_only: 'Importing works in the web app — open mydukanbook.pages.dev on a computer.',
  import_ready: '{n} items ready to add.', import_none: 'No items found. The file needs a Name and a Selling price column.',
  import_add: 'Add {n} items', import_done: 'Added {n} items', import_more: '+{n} more',
  import_more_errors: '+{n} more rows had problems', import_template: 'Download a sample file',
  inv_title: 'Inventory', inv_empty: 'No stock tracked yet', inv_empty_body: 'Track stock for your items to manage quantities here.',
  inv_track_all: 'Track stock for all items', inv_no_items: 'No items yet', inv_no_items_body: 'Add items first, then come back to manage stock.',
  inv_setup_title: 'Set opening stock', inv_setup_body: 'Type how much you have of each. Leave blank to start at 0 — you can update any time.', inv_setup_save: 'Start tracking stock',
  home_stock_sub: '{low} low · {out} out of stock', home_stock_ok: 'All items in stock',
  inv_value: 'Stock value', inv_items: 'Tracked items', inv_low: 'Low stock', inv_out: 'Out of stock',
  show: 'Show', inv_f_all: 'All', inv_f_low: 'Low', inv_f_out: 'Out', inv_none_here: 'Nothing here', inv_none_here_body: 'No items match this filter.',
  inv_value_each: 'Value {amount}', inv_in_stock_n: '{n} {unit} in stock',
  stk_in_stock: 'In stock', stk_out: 'Out of stock', stk_low: 'Low stock', stk_change: 'Change stock', stk_add: 'Add', stk_reduce: 'Reduce',
  quantity: 'Quantity', stk_reason: 'Reason', stk_reason_ph: 'e.g. New lot, damaged, count fix', stk_amount_needed: 'Enter a quantity.', stk_saved: 'Stock updated',
  stk_history: 'History', stk_no_history: 'No stock movements yet.',
  stk_opening: 'Opening stock', stk_received: 'Stock received', stk_sold: 'Sold', stk_adjusted: 'Adjusted', stk_returned: 'Returned', stk_bill_cancelled: 'Bill cancelled',
  track_stock: 'Track stock', track_stock_hint: 'Count this item up and down as you buy and sell.', reorder_level: 'Low-stock alert at', reorder_hint: 'Flag the item as low when it drops to this.', no: 'No', yes: 'Yes',
  item_name: 'Item name', item_name_ph: 'e.g. Basmati Rice 5kg', category: 'Category', selling_price: 'Selling price',
  buying_price: 'Buying price', buying_hint: 'Only you can see this. Staff never can.', discount_pct: 'Discount %',
  gst_rate: 'GST rate', price_incl_hint: 'Most shops keep this on: the price on the shelf already has GST.',
  photo: 'Photo', add_photo: 'Add photo', no_items: 'No items yet', no_items_body: 'Add the things you sell with their price. They appear when you make a bill.',
  delete_item: 'Delete {name}?', delete_item_body: 'Old bills keep their copy of this item.', share_item: 'Share price',
  cost: 'Cost {amount}', margin: 'Margin {pct}%', new_category: 'New category', price_needed: 'Enter the selling price.',
  item_saved: 'Item saved', tax: 'Tax', more_options: 'GST and more', price_share: '{name}\nPrice: {price}',
  edit_item: 'Edit item', image_failed: 'Item saved, but the photo did not upload. Try adding it again.',

  shop_title: 'Shop', shop_details: 'Shop details', shop_details_body: 'These print on every bill.',
  legal_name: 'Business name on bills', legal_name_hint: 'Leave empty to use the shop name.', state_label: 'Your state',
  upi_id: 'UPI ID', upi_hint: 'Printed on bills so customers can pay you.', prefix_gst: 'GST bill prefix', prefix_bill: 'Non-GST bill prefix',
  prefix_hint: 'Up to 4 capital letters or numbers. Bill numbers look like {example}.', footer: 'Note at the bottom of bills', footer_ph: 'e.g. Goods once sold will not be taken back',
  staff_title: 'Staff', staff_body: 'Staff can make bills and add khata entries. They never see buying prices.',
  join_code_title: 'Staff join code', join_code_body: 'Staff sign in, tap "Join a shop as staff" and type this code.',
  share_code: 'Share code', new_code: 'Make new code', new_code_body: 'The old code will stop working. People already in your shop stay.',
  owner: 'Owner', staff: 'Staff', remove_member: 'Remove {email}?', remove_member_body: 'They will lose access to this shop right away.',
  language: 'Language', english: 'English', hindi: 'हिन्दी', account: 'Account', signed_in_as: 'Signed in as {email}',
  join_invite: 'Join {shop} on MyDukanBook.\n\n1. Open {url}\n2. Sign in with Google\n3. Tap "Join a shop as staff"\n4. Enter code {code}',
  reports: 'Reports', only_owner: 'Only the shop owner can change these.',
};

export type Key = keyof typeof en;

const hi: Record<Key, string> = {
  app_name: 'MyDukanBook',
  plan_title: 'प्लान', plan_free: 'फ़्री प्लान', plan_dukan: 'दुकान प्लान', plan_dukan_plus: 'दुकान प्लस',
  plan_used: 'इस महीने {limit} में से {n} फ़्री बिल बने', plan_full: 'इस महीने के फ़्री बिल पूरे हो गए',
  plan_warn_body: 'फ़्री सीमा पास है। पेड प्लान में बिल असीमित हैं।', plan_full_body: 'अगले महीने की 1 तारीख से फिर बिल बनेंगे, या पेड प्लान लें।',
  plan_see: 'प्लान देखें', plan_renews: '{date} तक मान्य', plan_resets: 'फ़्री बिल हर महीने की 1 तारीख को फिर शुरू होते हैं।',
  plan_current: 'अभी का प्लान', plan_per_year: '/ साल', plan_free_note: 'हर महीने 50 बिल तक', plan_dukan_note: 'पहली 50 दुकानों के लिए पहला साल ₹499',
  plan_soon: 'जल्द आ रहा है, बड़ी दुकानों के लिए', plan_pt_50: 'हर महीने 50 बिल', plan_pt_all: 'खाता, रेट लिस्ट, स्टाफ़, प्रिंट और WhatsApp',
  plan_pt_unlimited: 'असीमित बिल', plan_free_open: 'लॉन्च के दौरान फ़्री, बिल की कोई सीमा नहीं', plan_pt_open: 'अभी असीमित बिल', plan_pt_setup: 'दुकान सेट करने में मदद',
  plan_pay_soon: 'ऑनलाइन भुगतान जल्द शुरू होगा', plan_pay_soon_body: 'तब तक MyDukanBook फ़्री चलाते रहें। पेड प्लान शुरू होने से कम से कम 30 दिन पहले हम ऐप में बताएँगे।',
  dl_app: 'ऐप डाउनलोड करें', dl_short: 'ऐप', dl_title: 'MyDukanBook को फ़ोन में जोड़ें', dl_ok: 'ठीक है',
  dl_ios1: 'Safari की नीचे वाली पट्टी में शेयर (तीर वाला चौकोर) दबाएँ', dl_ios2: '"Add to Home Screen" दबाएँ, फिर "Add"',
  dl_iosx1: 'यह पेज Safari में खोलें: ⋯ या शेयर बटन दबाकर "Open in Safari" चुनें', dl_iosx2: 'वहाँ फिर से "ऐप डाउनलोड करें" दबाएँ',
  dl_and1: 'Chrome में ऊपर दाईं ओर ⋮ मेन्यू दबाएँ', dl_and2: '"Install app" या "Add to Home screen" चुनें', dl_and3: '"Install" दबाएँ',
  dl_pc1: 'Chrome या Edge में पता बार के दाईं ओर इंस्टॉल आइकन दबाएँ', dl_pc2: 'या ब्राउज़र मेन्यू में "Install MyDukanBook" चुनें',
  limit_reached: 'इस महीने के 50 फ़्री बिल पूरे हो गए। बिल जारी रखने के लिए प्लान देखें।',
  back: 'वापस', close: 'बंद करें', cancel: 'रद्द करें', save: 'सेव करें', saving: 'सेव हो रहा है…', retry: 'फिर से कोशिश करें',
  loading: 'लोड हो रहा है…', delete: 'हटाएँ', edit: 'बदलें', add: 'जोड़ें', search: 'खोजें', optional: 'ज़रूरी नहीं',
  saved: 'सेव हो गया', see_all: 'सब देखें', change: 'बदलें', copy: 'कॉपी करें', copied: 'कॉपी हो गया',

  tab_home: 'आज', tab_bills: 'बिल', tab_khata: 'खाता', tab_items: 'सामान', tab_shop: 'दुकान',

  login_title: 'आपकी दुकान के लिए बिल, खाता और रेट लिस्ट',
  login_body: 'GST और बिना GST के बिल बनाइए, उधार खाते में लिखिए, और रेट WhatsApp पर भेजिए। फ़ोन और कंप्यूटर दोनों पर चलता है।',
  login_google: 'Google से आगे बढ़ें', login_wait: 'Google खुल रहा है…', login_terms: 'आपकी दुकान का डेटा सिर्फ़ आपकी दुकान तक रहता है।',
  login_or: 'या',
  login_email_label: 'ईमेल', login_email_ph: 'you@example.com',
  login_email_btn: 'मुझे साइन-इन लिंक ईमेल करें',
  login_email_invalid: 'सही ईमेल पता डालिए',
  login_email_sent_title: 'अपना ईमेल देखिए',
  login_email_sent: 'हमने {email} पर साइन-इन लिंक भेजा है। इसी फ़ोन में खोलिए — यह Instagram या WhatsApp के अंदर भी चलता है।',
  inapp_title: 'Google के लिए Chrome या Safari में खोलिए',
  inapp_body: 'Instagram, WhatsApp या दूसरे ऐप के अंदर Google साइन-इन नहीं चलता। इस पेज को अपने फ़ोन के ब्राउज़र में खोलिए, या नीचे ईमेल से साइन-इन कीजिए — यह यहीं चल जाता है।',
  copy_link: 'लिंक कॉपी करें', link_copied: 'लिंक कॉपी हुआ',
  trust_free: 'मुफ़्त', trust_nocard: 'कार्ड की ज़रूरत नहीं', trust_private: 'सिर्फ़ आपकी दुकान तक', trust_delete: 'कहने पर डिलीट',

  try_demo: 'डेमो दुकान आज़माएँ — साइन-अप के बिना', demo_title: 'डेमो दुकान',
  demo_banner: 'यह डेमो दुकान है। यहाँ बने बिल सेव नहीं होते।', demo_save_cta: 'अपनी दुकान सेव करें — फ़्री',
  demo_tap_items: 'जोड़ने के लिए सामान दबाएँ', demo_your_bill: 'आपका बिल', demo_empty: 'अभी कोई सामान नहीं। ऊपर से कोई दबाएँ।',
  demo_gst_incl: 'कुल, जिसमें GST {amount}', demo_print: 'बिल प्रिंट करें', demo_print_failed: 'प्रिंट नहीं हो पाया। Chrome या Safari में फिर कोशिश करें।',
  demo_add_item: '{name} जोड़ें, {price}', demo_remove_item: 'एक {name} हटाएँ',

  setup_title: 'अपनी दुकान सेट करें', setup_create: 'नई दुकान शुरू करें', setup_create_body: 'आप मालिक बनेंगे। स्टाफ़ बाद में जोड़ सकते हैं।',
  setup_join: 'स्टाफ़ के रूप में दुकान से जुड़ें', setup_join_body: 'दुकान मालिक से मिला 8 अक्षर का कोड डालें।',
  shop_name: 'दुकान का नाम', shop_name_ph: 'जैसे शर्मा जनरल स्टोर', create_shop: 'दुकान बनाएँ',
  join_code: 'जुड़ने का कोड', join_code_ph: 'जैसे H7LL-DUL4', join_shop: 'दुकान से जुड़ें',
  need_name: 'दुकान का नाम लिखें।', need_code: 'दुकान मालिक से मिला कोड लिखें।', sign_out: 'साइन आउट',

  home_sales_today: 'आज की बिक्री', home_bills_n: '{n} बिल', home_got_today: 'आज मिले',
  home_to_collect: 'वसूलना बाकी उधार', home_from_n: '{n} ग्राहकों से', home_from_1: '1 ग्राहक से', home_bills_1: '1 बिल', new_bill: 'नया बिल',
  got_payment: 'पैसे मिले', recent_bills: 'हाल के बिल', no_bills_today: 'आज अभी तक कोई बिल नहीं।',
  home_setup_gst: 'अपना GSTIN और पता जोड़ें ताकि वे बिल पर छपें।', home_setup_gst_btn: 'दुकान की जानकारी जोड़ें',

  est_save: 'एस्टिमेट सेव करें', est_saved: 'एस्टिमेट {no} सेव हो गया', est_title: 'एस्टिमेट', est_list: 'एस्टिमेट', est_tab_bills: 'बिल',
  est_none: 'अभी कोई एस्टिमेट नहीं', est_none_body: 'बिल बनाएँ, फिर "एस्टिमेट सेव करें" दबाएँ। ग्राहक को भेजें, और खरीदने पर उसे बिल बना दें।',
  est_note: 'सिर्फ़ एस्टिमेट। यह बिक्री नहीं है, खाते में नहीं जुड़ता, टैक्स इनवॉइस नहीं है।', est_open: 'खुला', est_billed: 'बिल बना {no}',
  est_make_bill: 'इससे बिल बनाएँ', est_view_bill: 'बिल {no} खोलें', est_from: 'एस्टिमेट {no} से', est_search: 'एस्टिमेट नंबर या ग्राहक',
  challan_save: 'डिलीवरी चालान सेव करें', challan_saved: 'डिलीवरी चालान {no} सेव हो गया', challan_title: 'डिलीवरी चालान', challan_list: 'चालान',
  challan_none: 'अभी कोई डिलीवरी चालान नहीं', challan_none_body: 'बिल बनाएँ, फिर "डिलीवरी चालान सेव करें" दबाएँ — माल अभी भेजें और बिल बाद में बनाएँ।',
  challan_note: 'सिर्फ़ डिलीवरी चालान। यह बिक्री नहीं है, खाते में नहीं जुड़ता, टैक्स इनवॉइस नहीं है।', challan_open: 'खुला', challan_billed: 'बिल बना {no}',
  challan_make_bill: 'इससे बिल बनाएँ', challan_view_bill: 'बिल {no} खोलें', challan_from: 'डिलीवरी चालान {no} से', challan_search: 'चालान नंबर या ग्राहक',
  bills_title: 'बिल', search_bills: 'बिल नंबर या ग्राहक', f_today: 'आज', f_month: 'इस महीने', f_all: 'सभी',
  no_bills: 'यहाँ कोई बिल नहीं', no_bills_body: 'आपके बनाए बिल यहाँ दिखेंगे। हर बिल का अपना नंबर होता है।',
  cancelled: 'रद्द', gst_bill: 'GST बिल', non_gst_bill: 'बिना GST बिल', paid: 'भुगतान हुआ', due_amount: '{amount} बाकी',
  walk_in: 'नकद ग्राहक', gst_report: 'GST सारांश', suggest_feature: 'नया फ़ीचर सुझाइए', services_title: 'सेटअप में मदद लें',

  bill_type: 'बिल का प्रकार', customer: 'ग्राहक', choose_customer: 'ग्राहक चुनें', add_customer: 'ग्राहक जोड़ें',
  vb_open: 'बोलकर बिल बनाएँ', vb_title: 'बोलकर बिल बनाएँ', vb_hint: 'ऐसे बोलें: "दो बैग सीमेंट तीन सौ अस्सी, एक पीवीसी पाइप"। सूची जाँचें, फिर जोड़ें।',
  vb_speak: 'दबाकर बोलें', vb_more: 'और बोलें', vb_listening: 'सुन रहे हैं… रोकने के लिए दबाएँ', vb_no_mic: 'नीचे बॉक्स दबाकर कीबोर्ड का माइक (🎤) इस्तेमाल करें, या सामान लिखें।',
  vb_heard: 'सुना', vb_ph: 'दो बैग सीमेंट तीन सौ अस्सी, एक पीवीसी पाइप', vb_add: '{n} सामान जोड़ें', vb_no_rate: 'रेट नहीं सुना', vb_new_item: 'नया सामान', vb_mic_denied: 'बोलकर बिल बनाने के लिए माइक की अनुमति दें।', vb_failed: 'सुनाई नहीं दिया। फिर बोलें, या लिखें।',
  new_purchase: 'नई खरीद', pur_subtitle: 'सप्लायर का बिल दर्ज करें', pur_choose_supplier: 'सप्लायर चुनें', pur_choose_supplier_hint: 'यह बिल किस सप्लायर का है?',
  pur_bill_no: 'सप्लायर बिल नं.', pur_bill_no_ph: 'उनका बिल नंबर', pur_date: 'तारीख', pur_amount: 'बिल राशि', pur_gst_amount: 'बिल में GST', pur_gst_hint: 'इनपुट क्रेडिट के लिए। पता न हो तो खाली छोड़ें।',
  pur_payment: 'सप्लायर को भुगतान', pur_unpaid: 'बाकी', pur_paid_full: 'चुकाया', pur_paid_now: 'अभी चुकाया',
  pur_to_khata: 'आप {name} को {amount} देंगे', pur_save: 'खरीद सेव करें', pur_saved: 'खरीद सेव हो गई',
  pur_need_supplier: 'सप्लायर चुनें।', pur_need_amount: 'बिल राशि डालें।', pur_gst_too_high: 'GST बिल राशि से ज़्यादा नहीं हो सकता।', pur_paid_too_high: 'भुगतान बिल राशि से ज़्यादा नहीं हो सकता।',
  choose_supplier: 'सप्लायर चुनें', add_supplier: 'सप्लायर जोड़ें', purchases_title: 'खरीद', new_purchase_btn: 'नई खरीद',
  pur_from: 'खरीद {no}', pur_paid_on: 'खरीद {no} पर भुगतान', pur_cancelled_entry: 'खरीद {no} रद्द',
  search_items: 'सामान खोजें, या नया नाम लिखें', add_one_time: '"{name}" सिर्फ़ इस बिल में जोड़ें',
  qty: 'मात्रा', rate: 'रेट', discount: 'छूट %', gst_pct: 'GST %', amount: 'रकम', remove: 'हटाएँ',
  empty_bill: 'बिल शुरू करने के लिए ऊपर सामान खोजें।', subtotal: 'कुल', discount_total: 'छूट',
  taxable: 'कर योग्य मूल्य', cgst: 'CGST', sgst: 'SGST', igst: 'IGST', round_off: 'राउंड ऑफ़', total: 'कुल रकम',
  items_n: '{n} सामान', paid_now: 'अभी दिए', full: 'पूरे', udhaar: 'उधार', part: 'थोड़े', payment: 'भुगतान',
  more: 'और', less: 'कम', add_by_enter: 'पहला सामान जोड़ने के लिए Enter दबाएँ',
  mode_cash: 'नकद', mode_upi: 'UPI', mode_card: 'कार्ड', mode_bank: 'बैंक', mode_cheque: 'चेक', mode_other: 'अन्य',
  to_khata: '{amount} {name} के खाते में जाएगा', need_customer_udhaar: 'उधार देने के लिए ग्राहक चुनें।',
  save_bill: 'बिल सेव करें', bill_date: 'बिल की तारीख', notes: 'बिल पर नोट', price_incl: 'रेट में GST शामिल है',
  need_gstin: 'GST बिल बनाने के लिए दुकान की सेटिंग में अपना GSTIN जोड़ें।', open_settings: 'दुकान की सेटिंग खोलें',
  buyer_details: 'बिल पर ग्राहक की जानकारी', buyer_name: 'नाम', buyer_phone: 'फ़ोन', buyer_gstin: 'ग्राहक का GSTIN',
  buyer_address: 'पता', buyer_state: 'राज्य (आपूर्ति का स्थान)', inter_state: 'दूसरा राज्य: IGST लगेगा',
  big_b2c: '₹50,000 या उससे ज़्यादा के GST बिल पर ग्राहक का नाम, पता और राज्य लिखें।',
  unit: 'इकाई', bill_saved: 'बिल {no} सेव हो गया', discard_bill: 'यह बिल साफ़ करें?', discard_body: 'जोड़ा गया सारा सामान हट जाएगा।',
  clear: 'साफ़ करें', review_bill: 'बिल देखें', edit_items: 'सामान बदलें', paid_must: 'दी गई रकम 0 और कुल रकम के बीच होनी चाहिए।',

  bill_no: 'बिल नं.', print_a4: 'प्रिंट (A4)', print_receipt: 'रसीद', share_whatsapp: 'WhatsApp पर भेजें',
  share_pdf: 'PDF भेजें', send_text: 'टेक्स्ट + पेमेंट लिंक भेजें', cancel_bill: 'बिल रद्द करें', cancel_reason: 'रद्द करने का कारण',
  cancel_title: 'बिल {no} रद्द करें?', cancel_body: 'बिल रिकॉर्ड में "रद्द" लिखा रहेगा। खाते में इसकी रकम वापस हो जाएगी।',
  keep_bill: 'बिल रखें', bill_cancelled: 'बिल रद्द हो गया', open_khata: 'खाता खोलें', paid_by: '{mode} से भुगतान',
  balance_due: 'बाकी रकम', place_of_supply: 'आपूर्ति का स्थान', hsn: 'HSN', bill_whatsapp: '{shop} से बिल {no}\nरकम: {amount}\nतारीख: {date}',
  thank_you: 'धन्यवाद, फिर पधारें',

  month: 'महीना', taxable_value: 'कर योग्य मूल्य', total_tax: 'कुल टैक्स', no_sales_month: 'इस महीने कोई बिल नहीं।',
  gst_report_note: 'MyDukanBook में बने बिलों का जोड़, रद्द बिल छोड़कर। रिटर्न भरने से पहले अपने CA से मिलान करें।',
  rep_sales: 'बिक्री', rep_received: 'मिला', rep_on_credit: 'उधार', rep_received_by: 'कैसे मिला',
  rep_mode_none: 'दर्ज नहीं', rep_purchases: 'खरीद', rep_pur_due: 'सप्लायर को देना बाकी', rep_outstanding: 'अभी का बकाया',
  rep_to_collect: 'वसूलना', rep_to_pay: 'देना', rep_from_parties_n: '{n} पक्षों से', rep_to_parties_n: '{n} पक्षों को', rep_from_parties_1: '1 पक्ष से', rep_to_parties_1: '1 पक्ष को',
  rep_no_data: 'इस महीने कोई बिक्री या खरीद नहीं', rep_net: 'शुद्ध (बिक्री − खरीद)',
  non_gst_sales: 'बिना GST की बिक्री', download_csv: 'CSV डाउनलोड करें',

  khata_title: 'खाता', you_get: 'आपको मिलेंगे', you_give: 'आपको देने हैं', settled: 'हिसाब बराबर',
  add_party: 'ग्राहक जोड़ें', search_party: 'नाम या फ़ोन खोजें', customers: 'ग्राहक', suppliers: 'सप्लायर',
  khata_empty: 'अभी कोई खाता नहीं', khata_empty_body: 'उधार और भुगतान लिखने के लिए ग्राहक जोड़ें। ग्राहक वाले बिल यहाँ अपने-आप जुड़ जाते हैं।',
  total_get: 'कुल मिलने हैं', total_give: 'कुल देने हैं',

  gave: 'आपने दिए', got: 'आपको मिले', gave_hint: 'सामान या पैसे दिए', got_hint: 'भुगतान मिला',
  balance: 'बाकी', remind: 'WhatsApp पर याद दिलाएँ', call: 'फ़ोन करें', entries: 'लेन-देन', from_bill: 'बिल {no}', paid_on_bill: 'बिल {no} पर भुगतान', bill_cancelled_entry: 'बिल {no} रद्द', cancelled_tag: 'रद्द',
  delete_entry: 'यह लेन-देन हटाएँ?', delete_entry_body: 'इसे सिर्फ़ गलती सुधारने के लिए इस्तेमाल करें। हटाई गई एंट्री रिकॉर्ड में रहती है।',
  opening_balance: 'पुराना बकाया', opening_hint: 'खाता शुरू करने से पहले उन पर जितने बाकी थे। अगर आपको देने थे तो माइनस लगाएँ।',
  voice_btn: 'आवाज़ में याद दिलाएँ', voice_title: 'WhatsApp पर आवाज़ में याद दिलाएँ', voice_file: 'yaad',
  voice_intro: 'अपनी आवाज़ में छोटा वॉइस नोट रिकॉर्ड करें। जानी-पहचानी आवाज़ ग्राहक ज़्यादा सुनते हैं। यह पढ़ें, या अपने तरीके से बोलें:',
  voice_script: 'नमस्ते {name} जी, {shop} से याद दिला रहे हैं। आपके {amount} बाकी हैं।', voice_script_upi: 'भुगतान का UPI लिंक मैसेज में है। धन्यवाद।', voice_script_end: 'धन्यवाद।',
  voice_record: 'रिकॉर्ड करें', voice_stop: 'रोकें', voice_again: 'फिर से रिकॉर्ड करें', voice_send: 'वॉइस नोट भेजें',
  voice_step2_upi: 'फिर UPI भुगतान लिंक वाला मैसेज भेजें:', voice_step2: 'फिर लिखा हुआ मैसेज भेजें:',
  voice_mic_denied: 'वॉइस नोट के लिए माइक की अनुमति दें।', voice_too_short: 'बहुत छोटा था। रिकॉर्ड दबाकर बोलें।', voice_downloaded: 'वॉइस नोट सेव हो गया। WhatsApp में जोड़ें।',
  reminder_upi: 'UPI से {amount} भुगतान करें (GPay, PhonePe, Paytm):\n{link}',
  reminder_text: 'नमस्ते {name}, {shop} पर आपका बकाया {amount} है। सुविधा अनुसार भुगतान करें। धन्यवाद।',
  no_entries: 'अभी कोई लेन-देन नहीं', no_entries_body: 'उधार के लिए "आपने दिए" और भुगतान पर "आपको मिले" दबाएँ।',
  edit_party: 'जानकारी बदलें', entry_saved: 'एंट्री सेव हो गई', amount_needed: '0 से ज़्यादा रकम लिखें।',
  date: 'तारीख', mode: 'भुगतान का तरीका', note: 'नोट', note_ph: 'जैसे 2 बोरी सीमेंट',

  party_name: 'नाम', phone: 'मोबाइल नंबर', party_type: 'प्रकार', customer_one: 'ग्राहक', supplier_one: 'सप्लायर',
  gstin: 'GSTIN', state: 'राज्य', address: 'पता', name_needed: 'नाम लिखें।', phone_bad: '10 अंकों का मोबाइल नंबर लिखें।',
  gstin_bad: 'यह GSTIN सही नहीं लग रहा। 15 अक्षर जाँचें।',

  items_title: 'सामान', add_item: 'सामान जोड़ें', search_item_list: 'सामान खोजें', all: 'सभी',
  import_excel: 'Excel से इम्पोर्ट', export_excel: 'Excel में एक्सपोर्ट', items_none_export: 'एक्सपोर्ट करने के लिए अभी कोई सामान नहीं।',
  import_web_only: 'इम्पोर्ट वेब ऐप में होता है — कंप्यूटर पर mydukanbook.pages.dev खोलें।',
  import_ready: '{n} सामान जोड़ने के लिए तैयार।', import_none: 'कोई सामान नहीं मिला। फ़ाइल में Name और Selling price कॉलम ज़रूरी है।',
  import_add: '{n} सामान जोड़ें', import_done: '{n} सामान जुड़ गए', import_more: '+{n} और',
  import_more_errors: '+{n} और पंक्तियों में दिक्कत थी', import_template: 'नमूना फ़ाइल डाउनलोड करें',
  inv_title: 'स्टॉक', inv_empty: 'अभी कोई स्टॉक ट्रैक नहीं', inv_empty_body: 'यहाँ मात्रा संभालने के लिए अपने सामान का स्टॉक ट्रैक करें।',
  inv_track_all: 'सभी सामान का स्टॉक ट्रैक करें', inv_no_items: 'अभी कोई सामान नहीं', inv_no_items_body: 'पहले सामान जोड़ें, फिर स्टॉक संभालें।',
  inv_setup_title: 'शुरुआती स्टॉक डालें', inv_setup_body: 'हर सामान की मात्रा लिखें। खाली छोड़ें तो 0 से शुरू — कभी भी बदल सकते हैं।', inv_setup_save: 'स्टॉक ट्रैक करना शुरू करें',
  home_stock_sub: '{low} कम · {out} खत्म', home_stock_ok: 'सारा सामान स्टॉक में',
  inv_value: 'स्टॉक की कीमत', inv_items: 'ट्रैक किए सामान', inv_low: 'कम स्टॉक', inv_out: 'स्टॉक खत्म',
  show: 'दिखाएँ', inv_f_all: 'सभी', inv_f_low: 'कम', inv_f_out: 'खत्म', inv_none_here: 'यहाँ कुछ नहीं', inv_none_here_body: 'इस फ़िल्टर में कोई सामान नहीं।',
  inv_value_each: 'कीमत {amount}', inv_in_stock_n: '{n} {unit} स्टॉक में',
  stk_in_stock: 'स्टॉक में', stk_out: 'स्टॉक खत्म', stk_low: 'कम स्टॉक', stk_change: 'स्टॉक बदलें', stk_add: 'जोड़ें', stk_reduce: 'घटाएँ',
  quantity: 'मात्रा', stk_reason: 'वजह', stk_reason_ph: 'जैसे नया लॉट, खराब माल, गिनती सुधार', stk_amount_needed: 'मात्रा लिखें।', stk_saved: 'स्टॉक अपडेट हुआ',
  stk_history: 'इतिहास', stk_no_history: 'अभी कोई स्टॉक बदलाव नहीं।',
  stk_opening: 'शुरुआती स्टॉक', stk_received: 'स्टॉक आया', stk_sold: 'बिका', stk_adjusted: 'ठीक किया', stk_returned: 'वापस आया', stk_bill_cancelled: 'बिल रद्द',
  track_stock: 'स्टॉक ट्रैक करें', track_stock_hint: 'खरीद-बिक्री पर इस सामान की गिनती घटती-बढ़ती रहेगी।', reorder_level: 'कम स्टॉक की चेतावनी', reorder_hint: 'इतना रह जाने पर सामान को कम दिखाएँ।', no: 'नहीं', yes: 'हाँ',
  item_name: 'सामान का नाम', item_name_ph: 'जैसे बासमती चावल 5 किलो', category: 'श्रेणी', selling_price: 'बेचने का रेट',
  buying_price: 'खरीद का रेट', buying_hint: 'यह सिर्फ़ आप देख सकते हैं। स्टाफ़ कभी नहीं।', discount_pct: 'छूट %',
  gst_rate: 'GST दर', price_incl_hint: 'ज़्यादातर दुकानें इसे चालू रखती हैं: शेल्फ़ के रेट में GST पहले से शामिल होता है।',
  photo: 'फ़ोटो', add_photo: 'फ़ोटो जोड़ें', no_items: 'अभी कोई सामान नहीं', no_items_body: 'जो सामान आप बेचते हैं उसे रेट के साथ जोड़ें। बिल बनाते समय वह दिखेगा।',
  delete_item: '{name} हटाएँ?', delete_item_body: 'पुराने बिलों में इस सामान की जानकारी बनी रहेगी।', share_item: 'रेट भेजें',
  cost: 'खरीद {amount}', margin: 'मार्जिन {pct}%', new_category: 'नई श्रेणी', price_needed: 'बेचने का रेट लिखें।',
  item_saved: 'सामान सेव हो गया', tax: 'टैक्स', more_options: 'GST और अन्य', price_share: '{name}\nरेट: {price}',
  edit_item: 'सामान बदलें', image_failed: 'सामान सेव हुआ, पर फ़ोटो अपलोड नहीं हुई। फिर से जोड़ें।',

  shop_title: 'दुकान', shop_details: 'दुकान की जानकारी', shop_details_body: 'यह हर बिल पर छपती है।',
  legal_name: 'बिल पर व्यापार का नाम', legal_name_hint: 'खाली छोड़ें तो दुकान का नाम छपेगा।', state_label: 'आपका राज्य',
  upi_id: 'UPI ID', upi_hint: 'बिल पर छपेगी ताकि ग्राहक आपको भुगतान कर सकें।', prefix_gst: 'GST बिल का प्रीफ़िक्स', prefix_bill: 'बिना GST बिल का प्रीफ़िक्स',
  prefix_hint: 'ज़्यादा से ज़्यादा 4 बड़े अक्षर। बिल नंबर ऐसे दिखेंगे: {example}', footer: 'बिल के नीचे नोट', footer_ph: 'जैसे बिका हुआ माल वापस नहीं होगा',
  staff_title: 'स्टाफ़', staff_body: 'स्टाफ़ बिल बना सकता है और खाते में एंट्री कर सकता है। खरीद का रेट कभी नहीं देख सकता।',
  join_code_title: 'स्टाफ़ के जुड़ने का कोड', join_code_body: 'स्टाफ़ साइन इन करके "स्टाफ़ के रूप में दुकान से जुड़ें" दबाए और यह कोड डाले।',
  share_code: 'कोड भेजें', new_code: 'नया कोड बनाएँ', new_code_body: 'पुराना कोड काम करना बंद कर देगा। जो पहले से जुड़े हैं वे बने रहेंगे।',
  owner: 'मालिक', staff: 'स्टाफ़', remove_member: '{email} को हटाएँ?', remove_member_body: 'उनकी इस दुकान तक पहुँच तुरंत बंद हो जाएगी।',
  language: 'भाषा', english: 'English', hindi: 'हिन्दी', account: 'खाता (लॉगिन)', signed_in_as: '{email} से साइन इन',
  join_invite: 'MyDukanBook पर {shop} से जुड़ें।\n\n1. {url} खोलें\n2. Google से साइन इन करें\n3. "स्टाफ़ के रूप में दुकान से जुड़ें" दबाएँ\n4. कोड {code} डालें',
  reports: 'रिपोर्ट', only_owner: 'इन्हें सिर्फ़ दुकान मालिक बदल सकता है।',
};

export type Lang = 'en' | 'hi';
const dict: Record<Lang, Record<Key, string>> = { en, hi };

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s = dict[lang][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export type T = (key: Key, vars?: Record<string, string | number>) => string;
const Ctx = createContext<{ lang: Lang; t: T; setLang: (l: Lang) => void }>({ lang: 'en', t: (k, v) => translate('en', k, v), setLang: () => {} });

/** First guess when no language has been picked yet: Hindi for Hindi phones and WhatsApp/Instagram links. */
function resolveInitialLang(): Lang {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'en';
  try {
    const q = new URLSearchParams(window.location.search);
    const explicit = q.get('lang');
    if (explicit === 'hi' || explicit === 'en') return explicit;
    const utm = (q.get('utm_source') || '').toLowerCase();
    if (['whatsapp', 'wa', 'ig', 'instagram'].includes(utm)) return 'hi';
    const nav = (navigator.language || (navigator.languages && navigator.languages[0]) || '').toLowerCase();
    if (nav.startsWith('hi')) return 'hi';
  } catch {}
  return 'en';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(resolveInitialLang);
  useEffect(() => { getPref('lang').then((l) => { if (l === 'hi' || l === 'en') setLangState(l); }); }, []);
  const setLang = useCallback((l: Lang) => { setLangState(l); setPref('lang', l); }, []);
  const t = useCallback<T>((key, vars) => translate(lang, key, vars), [lang]);
  return <Ctx.Provider value={{ lang, t, setLang }}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
