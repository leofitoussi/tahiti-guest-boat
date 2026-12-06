import { describe, expect, it } from 'vitest';
import { formatConfirmationFirstName, getConfirmationFirstName } from '../src/lib/confirmation';

describe('confirmation personalization', () => {
  it('uses the English first-name parameter and formats it for the greeting', () => {
    const firstName = getConfirmationFirstName('?firstName=alice');

    expect(formatConfirmationFirstName(firstName)).toBe('Alice');
  });

  it('keeps the existing French form parameter working for the shared confirmation renderer', () => {
    const firstName = getConfirmationFirstName('?prenom=marie');

    expect(formatConfirmationFirstName(firstName)).toBe('Marie');
  });

  it.each(['?prenom=%40Pr%C3%A9nom', '?firstName=%40First+name', '?firstName=%7B%7BFirst+name%7D%7D'])('uses the generic heading for an unresolved form mention: %s', (search) => {
    expect(formatConfirmationFirstName(getConfirmationFirstName(search))).toBe('');
  });

  it('uses a valid French name when the English parameter contains an unresolved mention', () => {
    expect(formatConfirmationFirstName(getConfirmationFirstName('?firstName=%40First+name&prenom=marie'))).toBe('Marie');
  });

  it.each(['Élodie', 'Anne-Marie', 'O’Connor', '李'])('preserves real names: %s', (name) => {
    expect(formatConfirmationFirstName(getConfirmationFirstName(`?firstName=${encodeURIComponent(name)}`))).toBe(name);
  });

  it('keeps a generic heading when no name is available', () => {
    expect(formatConfirmationFirstName(getConfirmationFirstName(''))).toBe('');
  });
});
