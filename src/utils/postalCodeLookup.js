export const normalizeUsPostalCode = (value) => String(value || '').replace(/\D/g, '').slice(0, 5);

export const isUnitedStatesCountry = (value) => {
  const normalizedValue = String(value || '').trim().toLowerCase();

  return normalizedValue === 'united states'
    || normalizedValue === 'united states of america'
    || normalizedValue === 'us'
    || normalizedValue === 'usa';
};

export const canLookupUsPostalCode = (country, postalCode) => (
  isUnitedStatesCountry(country) && normalizeUsPostalCode(postalCode).length === 5
);

export const lookupUsPostalCode = async (postalCode, signal) => {
  const normalizedPostalCode = normalizeUsPostalCode(postalCode);

  if (normalizedPostalCode.length !== 5) {
    throw new Error('Enter a valid 5-digit U.S. ZIP code.');
  }

  const response = await fetch(`/api/postal-lookup/${normalizedPostalCode}`, {
    signal
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Unable to look up that ZIP code right now.');
  }

  return data;
};
