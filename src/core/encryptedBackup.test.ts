import { expect, test } from 'vitest';
import { seal, unseal } from '../platform/encryptedBackup';

test('encrypted backups round trip Dari text and reject wrong keys and modified content', async () => {
  const text = JSON.stringify({ title: 'مطالعه' });
  const password = 'a test passphrase';
  const file = await seal(text, password);
  expect(file).not.toContain('مطالعه');
  expect(await unseal(file, password)).toBe(text);
  expect(await seal(text, password)).not.toBe(file);
  await expect(unseal(file, 'wrong')).rejects.toThrow();
  const changed = JSON.parse(file);
  changed.data = (changed.data[0] === 'A' ? 'B' : 'A') + changed.data.slice(1);
  await expect(unseal(JSON.stringify(changed), password)).rejects.toThrow();
});
