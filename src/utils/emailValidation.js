export const invalidEmailMessage = 'Invalid email address. Enter a valid username and domain.';

const localPartPattern = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const domainLabelPattern = /^[A-Za-z0-9-]+$/;

export const validateEmailAddress = (email) => {
  if (typeof email !== 'string') {
    return false;
  }

  const normalizedEmail = email.trim();

  if (!normalizedEmail || normalizedEmail.length > 254) {
    return false;
  }

  const emailParts = normalizedEmail.split('@');

  if (emailParts.length !== 2) {
    return false;
  }

  const [localPart, domain] = emailParts;

  if (!localPart || !domain || localPart.length > 64) {
    return false;
  }

  if (
    !localPartPattern.test(localPart) ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..')
  ) {
    return false;
  }

  const domainLabels = domain.split('.');

  if (domainLabels.length < 2) {
    return false;
  }

  if (domainLabels.some((label) => (
    !label ||
    label.length > 63 ||
    label.startsWith('-') ||
    label.endsWith('-') ||
    !domainLabelPattern.test(label)
  ))) {
    return false;
  }

  const topLevelDomain = domainLabels[domainLabels.length - 1];

  return topLevelDomain.length >= 2 && /[A-Za-z]/.test(topLevelDomain);
};
