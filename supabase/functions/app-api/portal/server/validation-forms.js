// Ported from the Apps Script web app (Code.gs): the "RCA & Validation" and "Briefing / Debriefing" hub forms.
// Section builders are kept as in the original so field ids and collection names stay compatible.

export function contactValidationSections(sites, lobs) {
  sites = (sites && sites.length) ? sites : ['Octopus'];
  lobs = (lobs && lobs.length) ? lobs : ['—'];
  var CONTACT_DRIVERS = [
    'Check order status', 'Complain about late order - tMP & tGO', 'ETA is stuck or increasing (TGO)',
    'Order marked as delivered but didn\'t receive (TGO)', 'Restaurant hasn\'t started preparing the food (TGO)',
    'Didn\'t receive order confirmation', 'Order tracking issue TMP & TGO', 'Order will not be processed',
    'Cancellation reason inquiry', 'Order not assigned to rider', 'Need help locating partner for pickup',
    'Item unavailable for pickup', 'Complaint about short delay', 'Complaint about moderate delay',
    'Complaint about severe delay', 'Complaint about extreme delay', 'Address', 'Food items',
    'Delivery instructions', 'Delivery time/date', 'Cooking instructions', 'Payment method', 'Voucher',
    'Contact Details', 'Change expedition type', 'Change pick-up time', 'Change pick-up outlet',
    'Request: order will take longer than expected', 'Request: voucher not applied',
    'Request: order modification not possible', 'Request: order is late, does not want to wait',
    'Request: changed mind', 'Request: accidental order', 'Request: duplicated order',
    'Complaint: Partner cancellation', 'Complaint: logistics cancellation', 'Request: Partner closed for pickup',
    'Request: Unable to locate pickup partner', 'Complaint: Rider refused service', 'Request: out of stock item(s)',
    'Other live order inquiry', 'Missing item', 'Wrong item', 'Issue with item replacement process',
    'Wrong order', 'Order never arrived', 'Spilled food', 'Food quality', 'Cooking instructions were not followed',
    'Food portion', 'Food temperature', 'Food poisoning', 'Food allergens - complain', 'Foreign Object',
    'Bad flavor', 'Bad odour', 'Delayed delivery', 'Inappropriate behavior', 'Missing equipment/uniform',
    'Order not delivered to doorstep', 'Money collection issue', 'Delivery instructions not followed',
    'Invoice missing', 'Incorrect invoice', 'Incorrect invoice details', 'Refund query', 'Refund request',
    'Fraud', 'Wallet refund query', 'Double Charge', 'Rider Tips refund issue', 'Expired item', 'Damaged item',
    'Near expiry date', 'Product Quantity', 'Other issues related to Contactless delivery', 'Website issue',
    'App issue', 'Online payment issue', 'Offline payment issue', 'Wallet issue', 'Voucher validity',
    'Voucher conditions', 'Voucher already used', 'Cannot apply', 'Not satisfied with value', 'Voucher request',
    'Voucher not received', 'Other voucher inquiry', 'Promotion/discount not applied', 'Newsletter un-subscription',
    'Account deletion', 'Data protection inquiry', 'Change account details', 'SMS Verification issue',
    'Subscription / Premium service issue', 'Loyalty program issue', 'Dine-in deals issue', 'Reward program issue',
    'Information request', 'Follow up on existing case', 'Contactless delivery feature inquiry',
    'Payment method inquiry', 'Partner related inquiry', 'Rider related inquiry', 'Delivery area/fee inquiry',
    'Promotions and deals inquiry', 'Non-live order inquiry', 'Loyalty program inquiry', 'Work with us',
    'Positive', 'Negative', 'Menu price discrepancy', 'Spam', 'Other'
  ];
  var BATCHES = [];
  for (var b = 144; b <= 164; b++) BATCHES.push('CS-' + b);

  // Rider Support contact drivers — shown instead of the CS list when LOB is RS.
  var RS_CONTACT_DRIVERS = [
    'Checking status', 'Large order', 'Missing item', 'Spilled/Damaged', 'Stacked order, ask for dropoff',
    'Change order details', 'Feedback', 'ID check', 'Issue accessing the premises', 'Unable to contact',
    'Unable to find location', 'Wrong address/pinpoint', 'Refuse to accept the order', 'Closed', 'Device issue',
    'Does not have order', 'Late preparation', 'Order modification', 'Order taken by other rider',
    'Product unavailable', 'Refuse to prepare the order', 'Unable to locate the address', 'Accident',
    'Asks for order assignment', 'App issue', 'Asks for phone number', 'Break status', 'Break request',
    'Call back request', 'Chat reason unknown', 'COD issue', 'Clicked through', 'End break', 'Equipment issue',
    'Shift adjustment', 'Not willing to do the order', 'Translations needed', 'Updating status',
    'Administrative matter or not work related', 'Chat acknowledgment'
  ];
  var RS_LOBS = ['Rider Support', 'Universal Agent (RS & PS)'];
  var CS_LOBS = ['Live Chat', 'Live Chat t-pro'];   // use the CS master contact-driver list
  var PS_LOBS = ['PS Chat', 'PS Calls'];

  // Partner Support contact drivers (CCR level 3).
  var PS_CONTACT_DRIVERS = [
    'Tablet lost or stolen', 'Tablet damaged', 'Frozen', 'Device Connection issues', 'SIM card connection issue',
    'Hardware issues', 'Hardware chase up', 'Partner channel transmission device change', 'SIM card return',
    'Partner can not see the order or can not accept', 'App does not receive orders', 'App shows blank screen',
    'Partner App Functionality question', 'Transmission method change', 'Other App issues', 'Partner App Unable to login',
    'Printer stolen or lost', 'Printer damaged', 'Not printing due to technical issue', 'Partner Portal Unable to log in',
    'Invoice missing on portal', 'Partner Portal Functionality question', 'Partner Portal Technical problem',
    'Partner page is missing', 'Information incorrect', 'Delivery area incorrect', 'Restaurant shown as closed',
    'POS Integration Technical problem', 'Partner name change', 'Partner contact details change',
    'Partner bank account details change', 'Partner details changes', 'Address change', 'Change of business registration',
    'Update operating hours', 'Update schedule temporarily', 'Reactivate restaurant after temporary closure',
    'Check backend status', 'Changes in minimum order value', 'Changes in delivery fee', 'Delivery area change',
    'Change delivery time', 'Change of payment method offered', 'Change preparation Time', 'Enable / Disable pick-up function',
    'Description', 'Layout change', 'Prices change', 'Remove or hide dish/menu category', 'Shops catalog minor changes',
    'Add items/ toppings', 'Add menu category', 'Full menu', 'Update menu settings', 'Shops catalog major changes',
    'Shops catalog SKU update', 'Change/upload product photo', 'Change/upload listing image', 'Change or upload logo',
    'Customer information missing', 'Customer cancellation', 'Order information missing', 'Restaurant too busy',
    'Delivery staff too busy', 'Customer outside of delivery area', 'Order placed outside of opening hours', 'Fake order',
    'Duplicate order', 'Product unavailable', 'Customer did not pick up', 'Customer left pick up due to delay',
    'Voucher issue', 'Modify item', 'Modify customer address', 'Redelivery required', 'Order picked by wrong rider',
    'Unable to follow customer instruction', 'Pre-order inquiry', 'Order cancellation inquiry', 'Post delivery inquiry',
    'Vendor clicked through for pick-up', 'Return request for canceled orders', 'Order not delivered',
    'Customer not at delivery address', 'Customer address problem', 'Customer unreachable', 'Delivery late',
    'Rider left without paying the order to the restaurant', 'Rider left some items', 'Request rider ETA to pickup',
    'Request - additional rider', 'Rider arrived too early', 'Return trip inquiry', 'Invoice request by partner',
    'Invoice calculation explanation request', 'Vendor dues to delivery hero', 'Double cooking inquiry',
    'Mistake in invoice', 'VAT inquiry', 'Incorrect payment received by partner', 'Payment not received by partner',
    'Payment cycle inquiry', 'Payment reconciliation', 'Onboarding status inquiries', 'New partner sign up request',
    'Training request', 'Termination notice given by partner', 'Termination due to partner closure',
    'Termination due to change of owner / business name', 'Termination by delivery hero', 'General renegotiation',
    'General terms inquiry', 'Account management meeting request', 'Account management feedback on existing issue required',
    'Meal photography interest', 'Interest in a deal', 'Termination of a deal', 'Branded material request',
    'Dine-in deal issue', 'Dine-in interest', 'Dine-in termination', 'Logistics as a service inquiry', 'On demand rider',
    'Pickup inquiry', 'Positive Rider related', 'Positive Process related', 'Positive System related',
    'Negative Rider related', 'Negative Process related', 'Negative System related', 'Payment Discrepancy',
    'Collection Discrepancy', 'Partner requested to remove customer evaluation',
    'General inquiries related to customer evaluations', 'Spam/Irrelevant', 'Paper Bag Request', 'Paper Roll Request',
    'Paper Bag & Paper Roll Request', 'Door Sticker Request', 'Follow up on existing case', 'Callback requested'
  ];

  function k(kpi) { return { field: 'kpi', in: [kpi] }; }   // show only for this KPI

  return {
    // ── Page 1: shared details (scope branches to trainee email OR batch) ──
    details: [
      { id: 'site', label: 'Site', type: 'select', required: true, options: sites },
      { id: 'lob', label: 'LOB', type: 'select', required: true, options: lobs },
      { id: 'contactDriver', label: 'Contact Driver', type: 'select', required: true, options: CONTACT_DRIVERS, showIf: { field: 'lob', in: CS_LOBS } },
      { id: 'contactDriverRS', label: 'Contact Driver (Rider Support)', type: 'select', required: true, options: RS_CONTACT_DRIVERS, showIf: { field: 'lob', in: RS_LOBS } },
      { id: 'contactDriverPS', label: 'Contact Driver (Partner Support)', type: 'select', required: true, options: PS_CONTACT_DRIVERS, showIf: { field: 'lob', in: PS_LOBS } },
      { id: 'scopeType', label: 'Scope', type: 'select', required: true, options: ['Agent', 'Batch'] },
      { id: 'traineeEmail', label: 'Trainee Email', type: 'text', required: true, lookup: 'roster', showIf: { field: 'scopeType', in: ['Agent'] } },
      { id: 'managerName', label: 'Manager (auto)', sub: 'Auto-filled from the trainee email', type: 'text', showIf: { field: 'scopeType', in: ['Agent'] } },
      { id: 'batchNumber', label: 'Batch Number', type: 'text', required: true, showIf: { field: 'scopeType', in: ['Batch'] } },
      { id: 'kpi', label: 'KPI dropped', type: 'select', required: true, options: ['AHT', 'SAT', 'Quality'] },
      { id: 'target', label: 'Target', type: 'number' },
      { id: 'achieved', label: 'Achieved value', sub: 'Drop = Target − Achieved', type: 'number' },
      { id: 'phase', label: 'Phase', type: 'select', required: true, options: ['Live Task', 'Nesting'] }
    ],
    // ── Page 2a: AHT (from the AHT Validation form) ──
    aht: [
      { id: 'aht_opportunity', label: 'Opportunity', type: 'select', required: true, options: ['Agent', 'Process', 'Vendor'], showIf: k('AHT') },
      { id: 'aht_processAttr', label: 'Process opportunity', sub: 'If Opportunity = Process', type: 'select', options: ['Process limitation (Modification / Cancellation)', 'Americana Special Agreement', 'KFG process', 'Long Dispatching'], showIf: { field: 'aht_opportunity', in: ['Process'] } },
      { id: 'aht_processLimit', label: 'Process limitation detail', type: 'select', options: ['Food Portion & Packaging', 'Food Temperatures', 'Refund Query / Follow-Up', 'Fraud', 'Shield Process', 'Cancellations', 'Modifications'], showIf: { field: 'aht_processAttr', in: ['Process limitation (Modification / Cancellation)'] } },
      { id: 'aht_agentAttr', label: 'Agent opportunity', sub: 'If Opportunity = Agent', type: 'select', options: ['Excessive silence', 'Excessive hold', 'Unnecessary hold', 'Not using scripts', 'Wrong action', 'Handling skills', 'Lack of explanation', 'Challenge in getting CST inquiry'], showIf: { field: 'aht_opportunity', in: ['Agent'] } },
      { id: 'aht_handling', label: 'Handling skills detail', type: 'select', options: ['Language barrier', 'Repetitive sound'], showIf: { field: 'aht_agentAttr', in: ['Handling skills'] } },
      { id: 'aht_vendor', label: 'Vendor opportunity', sub: 'If Opportunity = Vendor', type: 'select', options: ['Reachability', 'Ven-Hold procedures', 'Long IVR'], showIf: { field: 'aht_opportunity', in: ['Vendor'] } },
      { id: 'aht_extraMile', label: 'Extra mile', type: 'select', options: ['None', 'Extra mile call for Rider', 'Extra mile call for RST', 'Suggested resolution to CST'], showIf: k('AHT') }
    ],
    // ── Page 2b: SAT / DSAT (from the DSAT Validation form) ──
    sat: [
      { id: 'sat_rca', label: 'RCA', type: 'select', required: true, options: ['Knowledge', 'Skill', 'Behavior', 'Process limitation'], showIf: k('SAT') },
      { id: 'sat_processLimit', label: 'Process limitation detail', sub: 'If RCA = Process limitation', type: 'select', options: ['Food Temperature', 'Food Portion & Packaging', 'Vendor Special', 'Outage (DH/HC/Hurrier)', 'No Cancellation Policy', 'Modification', 'Shield Process', 'Dispatched'], showIf: { field: 'sat_rca', in: ['Process limitation'] } },
      { id: 'sat_skillArea', label: 'Skill area', sub: 'If RCA = Skill', type: 'select', options: ['Communication skills', 'Problem solving', 'Expectations & handling', 'System navigation'], showIf: { field: 'sat_rca', in: ['Skill'] } },
      { id: 'sat_communication', label: 'Communication detail', type: 'select', options: ['Empathy', 'Active listening', 'Clear explanation', 'Closing', 'Interruption', 'Assurance'], showIf: { field: 'sat_skillArea', in: ['Communication skills'] } },
      { id: 'sat_problem', label: 'Problem-solving detail', type: 'select', options: ['Extra mile', 'Correct solution provided', 'Ownership & willingness to support'], showIf: { field: 'sat_skillArea', in: ['Problem solving'] } },
      { id: 'sat_expectations', label: 'Expectations & handling detail', type: 'select', options: ['Hold explanation', 'Handling CST emotions', 'Set expectations'], showIf: { field: 'sat_skillArea', in: ['Expectations & handling'] } },
      { id: 'sat_systemNav', label: 'System navigation detail', type: 'select', options: ['Repeated contact', 'System usage (refresher)'], showIf: { field: 'sat_skillArea', in: ['System navigation'] } },
      { id: 'sat_extraMile', label: 'Extra mile', type: 'select', options: ['None', 'Extra mile call to Rider', 'Extra mile call to RST'], showIf: { field: 'sat_problem', in: ['Extra mile'] } }
    ],
    // ── Page 2c: Quality (from the PR - RCA form) ──
    quality: [
      { id: 'q_monitorType', label: 'Monitor Type', type: 'select', options: ['Workload', 'Trainer Monitoring'], showIf: k('Quality') },
      { id: 'q_rcaLevel', label: 'RCA Level', type: 'select', required: true, options: ['Knowledge', 'Skill', 'Behavior'], showIf: k('Quality') },
      { id: 'q_knowledge', label: 'Knowledge breakdown', sub: 'If RCA Level = Knowledge', type: 'select', options: ['Process not clear in KB', 'Not aware of the SOP', 'Wrong information / support', 'New update'], showIf: { field: 'q_rcaLevel', in: ['Knowledge'] } },
      { id: 'q_knowledgeDetail', label: 'Knowledge detail', type: 'select', options: ['Wording', 'Not in correct place', 'Rare cases', 'Not in training', 'Update', 'Coaching', 'Asked for support', 'Not highlighted', 'Didn\'t read'], showIf: { field: 'q_knowledge', in: ['Process not clear in KB', 'Not aware of the SOP', 'Wrong information / support', 'New update'] } },
      { id: 'q_skill', label: 'Skill breakdown', sub: 'If RCA Level = Skill', type: 'select', options: ['Concentration', 'System navigation'], showIf: { field: 'q_rcaLevel', in: ['Skill'] } },
      { id: 'q_skillDetail', label: 'Skill detail', type: 'select', options: ['Noise on the floor', 'Shift challenges', 'Sick', 'Shift rotation', 'Cancel off', 'Login overtime', 'Didn\'t check Hurrier', 'Didn\'t check 1VU', 'Didn\'t check Fraud signs tool'], showIf: { field: 'q_skill', in: ['Concentration', 'System navigation'] } },
      { id: 'q_behavior', label: 'Behavior breakdown', sub: 'If RCA Level = Behavior', type: 'select', options: ['Discipline', 'Other'], showIf: { field: 'q_rcaLevel', in: ['Behavior'] } },
      { id: 'q_behaviorDetail', label: 'Behavior detail', type: 'select', options: ['Last working days', 'Relied on own info (didn\'t use KB)', 'Careless', 'Last ticket in shift'], showIf: { field: 'q_behavior', in: ['Discipline'] } }
    ],
    // ── Page 3: closing ──
    closing: [
      { id: 'comment', label: 'Comment', type: 'textarea', required: true }
    ]
  };
}

export function briefingDebriefSections(sites) {
  sites = (sites && sites.length) ? sites : ['Octopus'];
  return {
    session: [
      { id: 'sessionType', label: 'Type', type: 'select', required: true, options: ['Briefing', 'Debriefing'] },
      { id: 'trainerEmail', label: 'Trainer / Trainee Email', type: 'text', required: true, lookup: 'roster' },
      { id: 'site', label: 'Site', type: 'select', required: true, options: sites },
      { id: 'managerName', label: 'Manager (auto)', sub: 'Auto-filled from the email above', type: 'text' },
      { id: 'batchNumber', label: 'Batch Number', type: 'text', required: true },
      { id: 'briefingTime', label: 'Briefing time', type: 'time' },
      { id: 'kpis', label: 'KPIs', sub: 'Select all that apply', type: 'multiselect', options: ['AHT', 'QA', 'SAT', 'Co-Pilot', 'NBA'] },
      { id: 'discussedTopics', label: 'Discussed topics', type: 'textarea', required: true },
      { id: 'failedPoints', label: 'Failed points', type: 'textarea' },
      { id: 'attachment', label: 'Attachment (optional)', sub: 'Upload a file — max 25 MB', type: 'url', upload: true }
    ]
  };
}

export const BRIEFING_ROLES = ['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer', 'trainer'];

/** Adds the two validation forms to a structure when they are missing (existing definitions are kept as saved). */
export function ensureValidationForms(structure) {
  const forms = Array.isArray(structure.forms) ? structure.forms : [];
  const has = (id) => forms.some((form) => form.id === id);
  const add = [];
  if (!has('contactValidation')) {
    add.push({
      id: 'contactValidation', label: 'RCA & Validation', collection: 'cf_contactValidation',
      card: true, scored: false, icon: 'fact_check', badge: 'Validation', order: 50,
      description: 'Record why AHT, SAT or Quality dropped and what caused it.',
      sectionOrder: ['details', 'aht', 'sat', 'quality', 'closing'],
      sections: contactValidationSections(structure.sites, structure.lobs),
    });
  }
  if (!has('briefingDebrief')) {
    add.push({
      id: 'briefingDebrief', label: 'Briefing / Debriefing', collection: 'cf_briefingDebrief',
      card: true, scored: false, icon: 'forum', badge: 'Briefing', order: 55, roles: BRIEFING_ROLES,
      description: 'Log a team briefing or debriefing: topics discussed and failed points.',
      sectionOrder: ['session'],
      sections: briefingDebriefSections(structure.sites),
    });
  }
  return add.length ? { ...structure, forms: [...forms, ...add] } : structure;
}
