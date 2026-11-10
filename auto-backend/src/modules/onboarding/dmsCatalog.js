// Identification choices, not a list of implemented inventory connectors.
// Stable keys are persisted; labels can change without altering dealer records.
export const DMS_OPTIONS = Object.freeze([
  { key: 'autoflex', label: 'Autoflex' },
  { key: 'keyloop_autoline', label: 'Keyloop Autoline' },
  { key: 'keyloop_drive', label: 'Keyloop Drive' },
  { key: 'pinewood', label: 'Pinewood.AI' },
  { key: 'incadea', label: 'incadea.dms' },
  { key: 'other', label: 'Other DMS', requiresName: true },
  { key: 'in_house', label: 'Our own software', requiresName: true },
  { key: 'none', label: 'We do not use a DMS' },
  { key: 'unknown', label: 'I am not sure' }
].map(option => Object.freeze({ ...option, connectorAvailable: false })));

export function validateDmsSelection(input) {
  const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid('Provide a DMS selection');
  if (Object.keys(input).some(key => !['providerKey', 'otherName'].includes(key))) invalid('Only providerKey and otherName can be saved');
  const option = DMS_OPTIONS.find(item => item.key === input.providerKey);
  if (!option) invalid('Choose a listed DMS option');
  if (input.otherName != null && typeof input.otherName !== 'string') invalid('DMS name must be text');
  const name = input.otherName?.trim() || '';
  if (name.length > 120 || /[\u0000-\u001f\u007f]/.test(name)) invalid('DMS name must be at most 120 characters with no control characters');
  if (option.requiresName && !name) invalid('Enter the name of your DMS or software');
  if (!option.requiresName && name) invalid('A custom name is only accepted for Other DMS or Our own software');
  return { providerKey: option.key, otherName: option.requiresName ? name : null };
}

export function describeDms(selection) {
  if (!selection) return { selected: false, providerKey: null, label: null, connectionStatus: 'not_configured', inventoryConnected: false };
  const option = DMS_OPTIONS.find(item => item.key === selection.providerKey);
  return { selected: Boolean(option), providerKey: selection.providerKey, otherName: selection.otherName,
    label: option?.requiresName ? selection.otherName : option?.label || selection.providerKey,
    identificationStatus: selection.providerKey === 'unknown' ? 'unknown' : selection.providerKey === 'none' ? 'none' : 'identified',
    connectionStatus: 'not_configured', inventoryConnected: false, updatedAt: selection.updatedAt };
}
