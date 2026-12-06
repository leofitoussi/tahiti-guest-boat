function normalizeConfirmationFirstName(firstName: string) {
  const trimmed = firstName.trim();
  // Tally references typed as plain text can survive the redirect unchanged.
  return /^@|\{\{|\}\}/.test(trimmed) ? '' : trimmed;
}

export function getConfirmationFirstName(search: string) {
  const params = new URLSearchParams(search);
  return [params.get('firstName'), params.get('prenom')]
    .map((value) => normalizeConfirmationFirstName(value ?? ''))
    .find(Boolean) ?? '';
}

export function formatConfirmationFirstName(firstName: string) {
  const trimmed = normalizeConfirmationFirstName(firstName);
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : '';
}
